import { computeIntrinsicValueCents, detectReportRedFlags } from "./companies";
import {
  evaluateQuarterlyCorporateActions,
  MAX_CORPORATE_ACTIONS_HISTORY,
} from "./corporateActions";
import { generateDailyWire, MAX_WIRE_ITEMS } from "./infoWarfare";
import { processPendingLimitOrders, stepBenchmark } from "./investingTools";
import { toBaseCents } from "./currency";
import {
  buildLossAutopsy,
  getPortfolioSummary,
  mergeAutopsyClues,
  wireItemToClue,
} from "./portfolio";
import { nextInt, nextNormal, nextUniform } from "./rng";
import { calcDividendTaxCents, resolveTaxConfig } from "./taxes";
import type {
  CompanyState,
  CorporateActionEvent,
  DayStepResult,
  LimitOrder,
  MacroPhase,
  QuarterlyReport,
  SectorId,
  SimulationState,
  Transaction,
  WireItem,
} from "./types";

export const TRADING_DAYS_PER_WEEK = 5;
export const TRADING_DAYS_PER_QUARTER = 60;
export const TRADING_DAYS_PER_YEAR = 240;

const MACRO_ORDER: MacroPhase[] = [
  "EXPANSION",
  "BOOM",
  "SLOWDOWN",
  "RECESSION",
  "RECOVERY",
];

const MACRO_PARAMS: Record<
  MacroPhase,
  { revTilt: number; sentimentTilt: number; targetRateBps: number; minDays: number; maxDays: number }
> = {
  EXPANSION: { revTilt: 0.025, sentimentTilt: 0.04, targetRateBps: 400, minDays: 90, maxDays: 180 },
  BOOM: { revTilt: 0.055, sentimentTilt: 0.1, targetRateBps: 525, minDays: 60, maxDays: 120 },
  SLOWDOWN: { revTilt: -0.015, sentimentTilt: -0.04, targetRateBps: 500, minDays: 60, maxDays: 120 },
  RECESSION: { revTilt: -0.075, sentimentTilt: -0.14, targetRateBps: 275, minDays: 50, maxDays: 110 },
  RECOVERY: { revTilt: 0.035, sentimentTilt: 0.06, targetRateBps: 325, minDays: 60, maxDays: 120 },
};

const ALL_SECTORS: SectorId[] = [
  "TECH",
  "ENERGY",
  "CONSUMER",
  "HEALTHCARE",
  "FINANCE",
  "STARTUPS",
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getCalendarDate(day: number): {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  dayOfQuarter: number;
  weekOfYear: number;
} {
  const zeroBased = Math.max(0, day - 1);
  const year = Math.floor(zeroBased / TRADING_DAYS_PER_YEAR) + 1;
  const dayInYear = zeroBased % TRADING_DAYS_PER_YEAR;
  const quarter = (Math.floor(dayInYear / TRADING_DAYS_PER_QUARTER) + 1) as 1 | 2 | 3 | 4;
  const dayOfQuarter = (dayInYear % TRADING_DAYS_PER_QUARTER) + 1;
  const weekOfYear = Math.floor(dayInYear / TRADING_DAYS_PER_WEEK) + 1;
  return { year, quarter, dayOfQuarter, weekOfYear };
}

function advanceQuarterForCompany(
  company: CompanyState,
  day: number,
  macroPhase: MacroPhase,
  rngState: number
): {
  company: CompanyState;
  rngState: number;
  report: QuarterlyReport;
  wentBankrupt: boolean;
  dividendPerShareCents: number;
} {
  let rng = rngState;
  const { year, quarter } = getCalendarDate(day);
  const prevReport = company.quarterlyReports[company.quarterlyReports.length - 1];
  const yearAgoReport =
    company.quarterlyReports.length >= 4
      ? company.quarterlyReports[company.quarterlyReports.length - 4]
      : prevReport;

  const macro = MACRO_PARAMS[macroPhase];
  // Moat cushions recession hits
  const macroRevEffect =
    macro.revTilt < 0
      ? macro.revTilt * (1 - company.hidden.moatStrength * 0.55)
      : macro.revTilt * (0.6 + company.hidden.sectorBeta * 0.35);

  const zRev = nextNormal(rng);
  rng = zRev.nextState;
  const annualGrowth =
    company.hidden.baseRevenueGrowthAnnual + macroRevEffect + zRev.value * 0.045;
  const qGrowth = Math.pow(Math.max(0.55, 1 + annualGrowth), 0.25) - 1;

  const revenueCents = clamp(
    Math.round(prevReport.revenueCents * (1 + qGrowth)),
    toBaseCents(500_000),
    toBaseCents(500_000_000_000)
  );

  const prevMargin = prevReport.netProfitCents / Math.max(1, prevReport.revenueCents);
  const zMargin = nextNormal(rng);
  rng = zMargin.nextState;
  // Margins gradually converge toward hidden targetNetMargin (turnarounds improve; traps stay weak)
  const margin = clamp(
    prevMargin + (company.hidden.targetNetMargin - prevMargin) * 0.28 + macroRevEffect * 0.35 + zMargin.value * 0.02,
    -0.45,
    0.42
  );
  const netProfitCents = Math.round(revenueCents * margin);
  const operatingCashFlowCents = Math.round(netProfitCents * 1.04 + revenueCents * 0.008);

  let cashOnHandCents = prevReport.cashOnHandCents + operatingCashFlowCents;
  let totalDebtCents = prevReport.totalDebtCents;
  let equityCents = prevReport.equityCents + netProfitCents;
  let sharesOutstanding = prevReport.sharesOutstanding;
  let diluted = false;

  // Debt service & refinancing
  if (operatingCashFlowCents > 0 && totalDebtCents > 0) {
    const debtPaydown = Math.min(totalDebtCents, Math.round(operatingCashFlowCents * 0.25));
    totalDebtCents -= debtPaydown;
    cashOnHandCents -= debtPaydown;
  }

  // Cash crunch -> dilutive share issuance while equity markets still trust the firm; once heavily distressed, markets close
  const burnBuffer = operatingCashFlowCents < 0 ? Math.round(Math.abs(operatingCashFlowCents) * 2.5) : 0;
  const minSafeCash = Math.max(toBaseCents(10_000_000), Math.round(revenueCents * 0.25), burnBuffer);
  const preDToE = totalDebtCents / Math.max(toBaseCents(1_000_000), equityCents);
  const opportunisticHypeRaise = operatingCashFlowCents < 0 && company.hypeScore > 0.55 && company.hidden.dilutionPropensity >= 0.5;
  if (cashOnHandCents < minSafeCash || opportunisticHypeRaise) {
    const uDilute = nextUniform(rng);
    rng = uDilute.nextState;
    const neededCash = Math.max(toBaseCents(8_000_000), Math.round(minSafeCash * 1.4 - cashOnHandCents));
    const canTapEquityMarket = preDToE < 3.2 && company.consecutiveLossQuarters < 10 && company.priceCents >= 150;
    if (canTapEquityMarket && uDilute.value < company.hidden.dilutionPropensity) {
      const newShares = Math.max(
        100_000,
        Math.round((neededCash / Math.max(100, company.priceCents)) * 1.15)
      );
      // Cap single-quarter dilution at 25% of existing share count
      const cappedNewShares = Math.min(newShares, Math.round(sharesOutstanding * 0.25));
      const raisedCash = cappedNewShares * Math.round(company.priceCents * 0.88);
      sharesOutstanding += cappedNewShares;
      cashOnHandCents += raisedCash;
      equityCents += raisedCash;
      diluted = true;
    } else if (preDToE < 3.5) {
      const borrow = Math.max(0, neededCash);
      totalDebtCents += borrow;
      cashOnHandCents += borrow;
    }
  }

  // Dividends for profitable, cash-healthy firms
  let dividendPerShareCents = 0;
  if (
    netProfitCents > 0 &&
    company.hidden.dividendPayoutRatio > 0 &&
    cashOnHandCents > minSafeCash * 2
  ) {
    const totalDiv = Math.round(netProfitCents * company.hidden.dividendPayoutRatio);
    dividendPerShareCents = Math.floor(totalDiv / sharesOutstanding);
    if (dividendPerShareCents > 0) {
      const payoutTotal = dividendPerShareCents * sharesOutstanding;
      cashOnHandCents = Math.max(minSafeCash, cashOnHandCents - payoutTotal);
      equityCents -= payoutTotal;
    }
  }

  const consecutiveLossQuarters =
    operatingCashFlowCents < 0 ? company.consecutiveLossQuarters + 1 : 0;

  const safeEquityForRatio = Math.max(toBaseCents(1_000_000), equityCents);
  const debtToEquity = Number((totalDebtCents / safeEquityForRatio).toFixed(2));
  const revenueGrowthYoYPct = Number(
    (((revenueCents - yearAgoReport.revenueCents) / Math.max(1, yearAgoReport.revenueCents)) * 100).toFixed(1)
  );
  const epsCents = Math.round(netProfitCents / sharesOutstanding);

  const tentativeReport: QuarterlyReport = {
    quarter,
    year,
    dayPublished: day,
    revenueCents,
    netProfitCents,
    operatingCashFlowCents,
    cashOnHandCents: Math.max(0, cashOnHandCents),
    totalDebtCents,
    equityCents,
    sharesOutstanding,
    epsCents,
    peRatio: null,
    debtToEquity,
    revenueGrowthYoYPct,
    dividendPerShareCents,
    redFlags: [],
  };

  const nextReports = [...company.quarterlyReports.slice(-11), tentativeReport];
  const newIntrinsic = computeIntrinsicValueCents(nextReports, company.hidden);

  // Bankruptcy check: insolvent balance sheet OR prolonged cash-burn with crushing debt
  const wentBankrupt =
    (equityCents <= 0 && cashOnHandCents <= minSafeCash) ||
    (debtToEquity >= 4.2 && consecutiveLossQuarters >= 3 && cashOnHandCents < Math.abs(operatingCashFlowCents) * 1.5);

  const trailing4 = nextReports.slice(-4);
  const ttmEps = trailing4.reduce((s, r) => s + r.epsCents, 0);
  tentativeReport.peRatio =
    !wentBankrupt && ttmEps > 0 ? Number((company.priceCents / ttmEps).toFixed(1)) : null;
  tentativeReport.redFlags = detectReportRedFlags(tentativeReport, diluted, company.hypeScore);

  // Earnings reality shock: pulls overly hyped stocks down and re-rates quiet winners up
  const priceToIntrinsic = company.priceCents / Math.max(50, newIntrinsic);
  let sentimentShock = 0;
  if (priceToIntrinsic > 1.45 && tentativeReport.redFlags.length >= 2) {
    sentimentShock = -0.35; // Hype bubble punctured by weak filing
  } else if (priceToIntrinsic < 0.85 && netProfitCents > 0 && revenueGrowthYoYPct > 5) {
    sentimentShock = 0.22; // Quiet compounder / turnaround beats low expectations
  } else if (diluted) {
    sentimentShock = -0.18;
  }

  const updatedCompany: CompanyState = {
    ...company,
    status: wentBankrupt ? "BANKRUPT" : "ACTIVE",
    bankruptDay: wentBankrupt ? day : null,
    priceCents: wentBankrupt ? 0 : company.priceCents,
    intrinsicValueCents: wentBankrupt ? 0 : newIntrinsic,
    sentimentScore: wentBankrupt
      ? -1
      : clamp(company.sentimentScore + sentimentShock, -1, 1),
    hypeScore: wentBankrupt
      ? 0
      : clamp(company.hypeScore * (sentimentShock < -0.2 ? 0.6 : 0.92), 0, 1),
    quarterlyReports: nextReports,
    consecutiveLossQuarters,
  };

  return {
    company: updatedCompany,
    rngState: rng,
    report: tentativeReport,
    wentBankrupt,
    dividendPerShareCents: wentBankrupt ? 0 : dividendPerShareCents,
  };
}

export function stepTradingDay(state: SimulationState): DayStepResult {
  let rng = state.rngState;
  const nextDay = state.currentDay + 1;

  // 1. Macro cycle update
  let macroPhase = state.macroPhase;
  let macroDaysRemaining = state.macroDaysRemaining - 1;
  let macroChangedTo: MacroPhase | null = null;
  if (macroDaysRemaining <= 0) {
    const idx = MACRO_ORDER.indexOf(macroPhase);
    macroPhase = MACRO_ORDER[(idx + 1) % MACRO_ORDER.length];
    const p = MACRO_PARAMS[macroPhase];
    const dur = nextInt(rng, p.minDays, p.maxDays);
    rng = dur.nextState;
    macroDaysRemaining = dur.value;
    macroChangedTo = macroPhase;
  }
  const macro = MACRO_PARAMS[macroPhase];
  const interestRateBps = Math.round(
    state.interestRateBps + (macro.targetRateBps - state.interestRateBps) * 0.03
  );

  // 2. Correlated sector shocks for today
  const sectorPulse: Record<SectorId, number> = {
    TECH: 0,
    ENERGY: 0,
    CONSUMER: 0,
    HEALTHCARE: 0,
    FINANCE: 0,
    STARTUPS: 0,
  };
  for (const sec of ALL_SECTORS) {
    const z = nextNormal(rng);
    rng = z.nextState;
    sectorPulse[sec] = z.value * 0.008;
  }

  const isQuarterEnd = nextDay % TRADING_DAYS_PER_QUARTER === 0;
  const nextCompanies: Record<string, CompanyState> = {};
  const earningsPublishedTickers: string[] = [];
  const bankruptTickers: string[] = [];

  let nextCashCents = state.portfolio.cashCents;
  const nextPositions = { ...state.portfolio.positions };
  let nextLimitOrders: LimitOrder[] = [...(state.portfolio.limitOrders ?? [])];
  const newTransactions: Transaction[] = [];
  const newAutopsies = [...state.portfolio.lossAutopsies];
  const corporateActionsTriggered: CorporateActionEvent[] = [];
  const corporateActionWireItems: WireItem[] = [];
  let benchmarkBaseAdjustment = 0;
  let nextTxSeq = state.nextTxSeq;
  let nextWireSeq = state.nextWireSeq;
  let nextActionSeq = state.nextCorporateActionSeq ?? 1;
  let dividendsPaidCents = 0;
  let nextTotalTaxesPaidCents = state.portfolio.totalTaxesPaidCents ?? 0;
  let nextTaxLossCarryforwardCents = state.portfolio.taxLossCarryforwardCents ?? 0;
  const taxesEnabled = resolveTaxConfig(state.taxConfig).enabled;

  // 3. Step every company
  for (const ticker of state.companyOrder) {
    const orig = state.companies[ticker];
    if (!orig) continue;

    if (orig.status === "BANKRUPT") {
      nextCompanies[ticker] = orig.prevDayPriceCents === 0 ? orig : { ...orig, prevDayPriceCents: 0 };
      continue;
    }

    let co = orig;
    let quarterlyShock = false;

    if (isQuarterEnd) {
      const qRes = advanceQuarterForCompany(co, nextDay, macroPhase, rng);
      co = qRes.company;
      rng = qRes.rngState;
      quarterlyShock = true;
      earningsPublishedTickers.push(ticker);

      if (qRes.wentBankrupt) {
        bankruptTickers.push(ticker);
        const held = nextPositions[ticker];
        if (held && held.shares > 0) {
          const lossCents = -held.totalInvestedCents;
          if (taxesEnabled) {
            nextTaxLossCarryforwardCents += Math.abs(lossCents);
          }
          newTransactions.push({
            id: `tx_${nextTxSeq}`,
            day: nextDay,
            type: "BANKRUPTCY_WIPEOUT",
            ticker,
            shares: held.shares,
            priceCents: 0,
            totalCents: 0,
            realizedPnlCents: lossCents,
          });
          newAutopsies.push(
            buildLossAutopsy({
              id: `autopsy_${nextTxSeq}`,
              day: nextDay,
              company: co,
              position: held,
              cause: "BANKRUPTCY",
              lossCents,
              costBasisOfSoldCents: held.totalInvestedCents,
              wireItems: state.wireItems,
            })
          );
          nextTxSeq += 1;
          delete nextPositions[ticker];
        }
        nextCompanies[ticker] = {
          ...co,
          prevDayPriceCents: orig.priceCents,
          priceHistory: [...co.priceHistory.slice(-259), 0],
        };
        continue;
      }

      // Pay quarterly dividend to player if holding shares (net of withholding tax; supports Auto-DRIP)
      const held = nextPositions[ticker];
      if (held && held.shares > 0 && qRes.dividendPerShareCents > 0) {
        const grossPayout = qRes.dividendPerShareCents * held.shares;
        const divTax = calcDividendTaxCents(grossPayout, state.taxConfig);
        const netPayout = Math.max(0, grossPayout - divTax);
        dividendsPaidCents += netPayout;
        nextTotalTaxesPaidCents += divTax;

        const autoDripEnabled = Boolean(state.portfolio.autoDrip);
        const dripShares =
          autoDripEnabled && co.status === "ACTIVE" && co.priceCents > 0
            ? Math.floor(netPayout / co.priceCents)
            : 0;
        const reinvestCost = dripShares * co.priceCents;
        const cashCredit = Math.max(0, netPayout - reinvestCost);
        nextCashCents += cashCredit;

        const updatedShares = held.shares + dripShares;
        const updatedInvested = held.totalInvestedCents + reinvestCost;
        nextPositions[ticker] = {
          ...held,
          shares: updatedShares,
          totalInvestedCents: updatedInvested,
          avgCostBasisCents: Math.round(updatedInvested / updatedShares),
          dividendsReceivedCents: held.dividendsReceivedCents + netPayout,
        };
        newTransactions.push({
          id: `tx_${nextTxSeq}`,
          day: nextDay,
          type: "DIVIDEND",
          ticker,
          shares: held.shares,
          priceCents: qRes.dividendPerShareCents,
          totalCents: netPayout,
          ...(divTax > 0 ? { taxCents: divTax } : {}),
          ...(dripShares > 0 ? { dripShares } : {}),
        });
        nextTxSeq += 1;
      }

      // Evaluate quarterly corporate actions (Buybacks, Dividend Hikes/Cuts, 2-for-1 Stock Splits)
      const prevQuarterReport = orig.quarterlyReports[orig.quarterlyReports.length - 1];
      const caRes = evaluateQuarterlyCorporateActions({
        day: nextDay,
        company: co,
        prevReport: prevQuarterReport,
        position: Object.hasOwn(nextPositions, ticker) ? nextPositions[ticker] : undefined,
        limitOrders: nextLimitOrders,
        companyCount: state.companyOrder.length,
        nextActionSeq,
        nextWireSeq,
      });
      co = caRes.company;
      if (caRes.position) {
        nextPositions[ticker] = caRes.position;
      }
      nextLimitOrders = caRes.limitOrders;
      benchmarkBaseAdjustment += caRes.benchmarkBaseAdjustment;
      nextActionSeq = caRes.nextActionSeq;
      nextWireSeq = caRes.nextWireSeq;
      if (caRes.events.length > 0) {
        corporateActionsTriggered.push(...caRes.events);
      }
      if (caRes.wireItems.length > 0) {
        corporateActionWireItems.push(...caRes.wireItems);
      }
    }

    // Update sentiment & hype (Ornstein-Uhlenbeck mean reversion + occasional hype spikes on HYPE_TRAPs)
    const zSent = nextNormal(rng);
    rng = zSent.nextState;
    let nextHype = co.hypeScore * 0.985 + 0.003;
    if (co.archetype === "HYPE_TRAP") {
      const uHype = nextUniform(rng);
      rng = uHype.nextState;
      if (uHype.value < 0.03) {
        nextHype = clamp(nextHype + 0.25, 0, 1);
      }
    }
    nextHype = clamp(nextHype, 0, 1);

    const sentimentDrift = (macro.sentimentTilt - co.sentimentScore) * 0.025;
    const nextSentiment = clamp(
      co.sentimentScore + sentimentDrift + zSent.value * 0.045 + (nextHype - co.hypeScore) * 0.6,
      -1,
      1
    );

    // Two-force price update:
    // Target price = intrinsic value distorted by current sentiment & hype
    const targetPrice = Math.max(
      50,
      co.intrinsicValueCents * clamp(1 + nextSentiment * 0.4 + nextHype * 0.22, 0.35, 2.2)
    );
    const gapRatio = (targetPrice - co.priceCents) / Math.max(50, co.priceCents);
    // Stronger gravity on earnings day, gentler daily pull otherwise
    const gravityStrength = quarterlyShock ? 0.14 : 0.022;
    const gravityMove = clamp(gapRatio * gravityStrength, -0.1, 0.12);

    const zNoise = nextNormal(rng);
    rng = zNoise.nextState;
    const idiosyncraticMove = zNoise.value * 0.013 * co.hidden.sectorBeta;
    const sectorMove = sectorPulse[co.sector] * co.hidden.sectorBeta;

    const totalDailyReturn = clamp(gravityMove + sectorMove + idiosyncraticMove, -0.18, 0.22);
    const nextPriceCents = Math.max(
      5,
      Math.min(toBaseCents(50_000), Math.round(co.priceCents * (1 + totalDailyReturn)))
    );

    nextCompanies[ticker] = {
      ...co,
      prevDayPriceCents: orig.priceCents,
      priceCents: nextPriceCents,
      sentimentScore: Number(nextSentiment.toFixed(4)),
      hypeScore: Number(nextHype.toFixed(4)),
      priceHistory: [...co.priceHistory.slice(-259), nextPriceCents],
    };
  }

  // 4. Generate daily in-game internet wire items & apply Paid PR / rumor / leak impulses
  const wireRes = generateDailyWire({
    day: nextDay,
    macroPhase,
    macroChangedTo,
    interestRateBps,
    companies: nextCompanies,
    companyOrder: state.companyOrder,
    earningsPublishedTickers,
    bankruptTickers,
    dividendsPaidCents,
    nextWireSeq,
    rngState: rng,
    recentWireItems: state.wireItems.slice(0, 35),
    activeStoryArcs: state.activeStoryArcs ?? [],
    nextArcSeq: state.nextArcSeq ?? 1,
  });
  rng = wireRes.rngState;

  for (const [ticker, imp] of Object.entries(wireRes.impactsByTicker)) {
    const target = nextCompanies[ticker];
    if (!target || target.status !== "ACTIVE") continue;
    nextCompanies[ticker] = {
      ...target,
      sentimentScore: Number(clamp(target.sentimentScore + imp.sentimentDelta, -1, 1).toFixed(4)),
      hypeScore: Number(clamp(target.hypeScore + imp.hypeDelta, 0, 1).toFixed(4)),
    };
  }

  // Archive any non-factual wire items hitting currently held positions so 200+ day holds preserve early clues
  for (const item of wireRes.newItems) {
    if (!item.ticker || item.truth === "FACTUAL") continue;
    const held = Object.hasOwn(nextPositions, item.ticker) ? nextPositions[item.ticker] : undefined;
    if (!held) continue;
    const clue = wireItemToClue(item);
    if (!clue) continue;
    nextPositions[item.ticker] = {
      ...held,
      encounteredWireClues: mergeAutopsyClues(held.encounteredWireClues, [clue]),
    };
  }

  const combinedNewWireItems =
    corporateActionWireItems.length > 0
      ? [...corporateActionWireItems, ...wireRes.newItems]
      : wireRes.newItems;

  const nextWireItems =
    combinedNewWireItems.length > 0
      ? [...combinedNewWireItems, ...state.wireItems].slice(0, MAX_WIRE_ITEMS)
      : state.wireItems;

  let splitAdjustedBenchmark = state.benchmark;
  if (state.benchmark && benchmarkBaseAdjustment > 0 && state.companyOrder.length > 0) {
    let activeSumAfter = 0;
    for (const t of state.companyOrder) {
      const c = nextCompanies[t];
      if (c && c.status === "ACTIVE") activeSumAfter += c.priceCents;
    }
    const avgAfter = activeSumAfter / state.companyOrder.length;
    const avgBefore = avgAfter + benchmarkBaseAdjustment;
    if (avgBefore > 0 && avgAfter > 0) {
      splitAdjustedBenchmark = {
        ...state.benchmark,
        baseAveragePriceCents: Math.max(
          100,
          Math.round(state.benchmark.baseAveragePriceCents * (avgAfter / avgBefore))
        ),
      };
    }
  }

  const nextCorporateActions =
    corporateActionsTriggered.length > 0
      ? [...corporateActionsTriggered, ...(state.corporateActions ?? [])].slice(
          0,
          MAX_CORPORATE_ACTIONS_HISTORY
        )
      : (state.corporateActions ?? []);

  const intermediateState: SimulationState = {
    ...state,
    rngState: rng,
    currentDay: nextDay,
    macroPhase,
    macroDaysRemaining,
    interestRateBps,
    companies: nextCompanies,
    wireItems: nextWireItems,
    activeStoryArcs: wireRes.activeStoryArcs,
    benchmark: stepBenchmark(splitAdjustedBenchmark, nextCompanies, state.companyOrder),
    corporateActions: nextCorporateActions,
    nextTxSeq,
    nextWireSeq: wireRes.nextWireSeq,
    nextArcSeq: wireRes.nextArcSeq,
    nextCorporateActionSeq: nextActionSeq,
    portfolio: {
      ...state.portfolio,
      cashCents: nextCashCents,
      totalTaxesPaidCents: nextTotalTaxesPaidCents,
      taxLossCarryforwardCents: nextTaxLossCarryforwardCents,
      positions: nextPositions,
      limitOrders: nextLimitOrders,
      transactions:
        newTransactions.length > 0
          ? [...state.portfolio.transactions, ...newTransactions]
          : state.portfolio.transactions,
      lossAutopsies: newAutopsies,
    },
  };

  // 5. Evaluate open Good-Til-Cancelled (GTC) limit orders against today's closing prices
  const limitRes = processPendingLimitOrders(intermediateState);
  const afterLimitsState = limitRes.state;

  const summary = getPortfolioSummary(afterLimitsState);
  const finalState: SimulationState = {
    ...afterLimitsState,
    portfolio: {
      ...afterLimitsState.portfolio,
      netWorthHistory: [
        ...afterLimitsState.portfolio.netWorthHistory.slice(-259),
        summary.totalNetWorthCents,
      ],
    },
  };

  return {
    state: finalState,
    earningsPublishedTickers,
    bankruptTickers,
    dividendsPaidCents,
    macroChangedTo,
    newWireItems: combinedNewWireItems,
    limitOrdersFilledCount: limitRes.filledCount,
    ...(corporateActionsTriggered.length > 0 ? { corporateActionsTriggered } : {}),
  };
}
