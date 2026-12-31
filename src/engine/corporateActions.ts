import { toBaseCents, type BaseCents } from "./currency";
import type {
  CompanyState,
  CorporateActionEvent,
  LimitOrder,
  Position,
  QuarterlyReport,
  WireItem,
} from "./types";

export const SPLIT_PRICE_THRESHOLD_CENTS: BaseCents = 25_000; // $250.00 base
export const MAX_CORPORATE_ACTIONS_HISTORY = 40;

export interface CorporateActionEvaluation {
  company: CompanyState;
  position: Position | undefined;
  limitOrders: LimitOrder[];
  /** Amount to subtract from benchmark.baseAveragePriceCents to keep FPX 24 split-neutral */
  benchmarkBaseAdjustment: number;
  events: CorporateActionEvent[];
  wireItems: WireItem[];
  nextActionSeq: number;
  nextWireSeq: number;
}

/**
 * Executes a 2-for-1 stock split on an active company, preserving total market cap,
 * player position cost basis, and open GTC limit order notional value.
 */
export function applyStockSplit2For1(params: {
  company: CompanyState;
  position: Position | undefined;
  limitOrders: LimitOrder[];
  companyCount: number;
}): {
  company: CompanyState;
  position: Position | undefined;
  limitOrders: LimitOrder[];
  benchmarkBaseAdjustment: number;
} {
  const { company, position, limitOrders, companyCount } = params;
  const oldPrice = company.priceCents;
  const newPrice = Math.max(5, Math.round(oldPrice / 2));
  const newPrevPrice = Math.max(5, Math.round(company.prevDayPriceCents / 2));
  const newIntrinsic = Math.max(50, Math.round(company.intrinsicValueCents / 2));
  const newHistory = company.priceHistory.map((p) => (p > 0 ? Math.max(5, Math.round(p / 2)) : 0));

  const reports = [...company.quarterlyReports];
  if (reports.length > 0) {
    const last = reports[reports.length - 1];
    reports[reports.length - 1] = {
      ...last,
      sharesOutstanding: last.sharesOutstanding * 2,
      epsCents: Math.round(last.epsCents / 2),
      dividendPerShareCents: Math.floor(last.dividendPerShareCents / 2),
    };
  }

  const nextCompany: CompanyState = {
    ...company,
    priceCents: newPrice,
    prevDayPriceCents: newPrevPrice,
    intrinsicValueCents: newIntrinsic,
    priceHistory: newHistory,
    quarterlyReports: reports,
  };

  let nextPosition = position;
  if (position && position.shares > 0) {
    const doubledShares = position.shares * 2;
    nextPosition = {
      ...position,
      shares: doubledShares,
      avgCostBasisCents: Math.round(position.totalInvestedCents / doubledShares),
    };
  }

  const nextLimitOrders = limitOrders.map((ord) => {
    if (ord.ticker !== company.ticker) return ord;
    return {
      ...ord,
      shares: ord.shares * 2,
      limitPriceCents: Math.max(5, Math.round(ord.limitPriceCents / 2)),
    };
  });

  // Keep FPX 24 equal-weight index split-neutral by adjusting its baseline average divisor
  const benchmarkBaseAdjustment =
    companyCount > 0 ? (oldPrice - newPrice) / companyCount : 0;

  return {
    company: nextCompany,
    position: nextPosition,
    limitOrders: nextLimitOrders,
    benchmarkBaseAdjustment,
  };
}

/**
 * Evaluates quarterly corporate actions (Share Buybacks, Dividend Hikes/Cuts,
 * and 2-for-1 Stock Splits) for a single active company right after earnings publication.
 */
export function evaluateQuarterlyCorporateActions(params: {
  day: number;
  company: CompanyState;
  prevReport: QuarterlyReport | undefined;
  position: Position | undefined;
  limitOrders: LimitOrder[];
  companyCount: number;
  nextActionSeq: number;
  nextWireSeq: number;
}): CorporateActionEvaluation {
  let { company, position, limitOrders, nextActionSeq, nextWireSeq } = params;
  const { day, prevReport, companyCount } = params;

  const events: CorporateActionEvent[] = [];
  const wireItems: WireItem[] = [];
  let benchmarkBaseAdjustment = 0;

  const reports = [...company.quarterlyReports];
  const latest = reports[reports.length - 1];
  if (!latest || company.status !== "ACTIVE") {
    return {
      company,
      position,
      limitOrders,
      benchmarkBaseAdjustment,
      events,
      wireItems,
      nextActionSeq,
      nextWireSeq,
    };
  }

  // 1. Share Buyback: profitable, cash-rich, low-debt, high-integrity companies retire 4% of float
  const minSafeCash = Math.max(toBaseCents(10_000_000), Math.round(latest.revenueCents * 0.25));
  if (
    latest.netProfitCents > 0 &&
    latest.operatingCashFlowCents > 0 &&
    latest.cashOnHandCents > minSafeCash * 2.5 &&
    latest.debtToEquity < 0.9 &&
    company.hidden.managementIntegrity >= 0.65 &&
    company.priceCents >= 200
  ) {
    const buybackPct = 4;
    const targetRetireShares = Math.max(10_000, Math.round(latest.sharesOutstanding * (buybackPct / 100)));
    const maxAffordableCash = Math.round((latest.cashOnHandCents - minSafeCash * 1.8) * 0.5);
    const affordableShares = Math.floor(maxAffordableCash / Math.max(100, company.priceCents));
    const retiredShares = Math.min(targetRetireShares, affordableShares);

    const newSharesOut = Math.max(1_000_000, latest.sharesOutstanding - retiredShares);
    const actualRetired = latest.sharesOutstanding - newSharesOut;
    if (actualRetired >= Math.round(latest.sharesOutstanding * 0.015)) {
      const spendCents = actualRetired * company.priceCents;
      const actualPct = Number(((actualRetired / latest.sharesOutstanding) * 100).toFixed(1));
      const nextEquityCents = Math.max(toBaseCents(1_000_000), latest.equityCents - spendCents);
      const nextEpsCents = Math.round(latest.netProfitCents / newSharesOut);
      const updatedReport: QuarterlyReport = {
        ...latest,
        sharesOutstanding: newSharesOut,
        cashOnHandCents: Math.max(minSafeCash, latest.cashOnHandCents - spendCents),
        equityCents: nextEquityCents,
        epsCents: nextEpsCents,
        debtToEquity: Number((latest.totalDebtCents / nextEquityCents).toFixed(2)),
        peRatio: nextEpsCents > 0 ? Number((company.priceCents / (nextEpsCents * 4)).toFixed(1)) : null,
      };
      reports[reports.length - 1] = updatedReport;

      // Boost intrinsic value proportionally to share-count reduction
      const boostFactor = latest.sharesOutstanding / newSharesOut;
      company = {
        ...company,
        intrinsicValueCents: Math.min(
          toBaseCents(50_000),
          Math.round(company.intrinsicValueCents * boostFactor)
        ),
        sentimentScore: Number(Math.min(1, company.sentimentScore + 0.08).toFixed(4)),
        quarterlyReports: reports,
      };

      const summary = `${company.ticker} retired ${actualPct}% of outstanding shares via an open-market buyback, lifting EPS.`;
      events.push({
        id: `ca_${nextActionSeq++}`,
        day,
        ticker: company.ticker,
        type: "BUYBACK",
        summary,
        detailValue: actualPct,
      });
      wireItems.push({
        id: `wire_${nextWireSeq++}`,
        day,
        channel: "FILING",
        sourceName: "Corporate Registry",
        sourceHandle: "sec.pulsewire.gov",
        ticker: company.ticker,
        sector: company.sector,
        headline: `${company.name} (${company.ticker}) executes ${actualPct}% share buyback`,
        body: `Funded from excess operating cash, ${company.ticker} retired ${actualPct}% of its share count—directly increasing per-share earnings ownership for continuing shareholders.`,
        truth: "FACTUAL",
        sentimentImpulse: 0.06,
        hypeImpulse: 0,
        category: "EARNINGS_CALENDAR",
      });
    }
  }

  // 2. Dividend Hike or Cut compared to previous quarter
  const currReport = company.quarterlyReports[company.quarterlyReports.length - 1];
  if (prevReport && prevReport.dividendPerShareCents > 0) {
    const prevDiv = prevReport.dividendPerShareCents;
    const currDiv = currReport.dividendPerShareCents;
    const divChangePct = Math.round(((currDiv - prevDiv) / prevDiv) * 100);

    if (divChangePct >= 15) {
      const summary = `${company.ticker} hiked its quarterly dividend by +${divChangePct}%.`;
      events.push({
        id: `ca_${nextActionSeq++}`,
        day,
        ticker: company.ticker,
        type: "DIVIDEND_HIKE",
        summary,
        detailValue: divChangePct,
      });
      wireItems.push({
        id: `wire_${nextWireSeq++}`,
        day,
        channel: "FILING",
        sourceName: "Corporate Registry",
        sourceHandle: "sec.pulsewire.gov",
        ticker: company.ticker,
        sector: company.sector,
        headline: `${company.ticker} announces +${divChangePct}% quarterly dividend hike`,
        body: `Backed by cash-flow growth, ${company.name} raised its quarterly payout to {{newDiv}} per share (up from {{oldDiv}}).`,
        truth: "FACTUAL",
        sentimentImpulse: 0.07,
        hypeImpulse: 0,
        category: "EARNINGS_CALENDAR",
        moneyTokens: { newDiv: currDiv, oldDiv: prevDiv },
      });
    } else if (divChangePct <= -20) {
      const summary =
        currDiv === 0
          ? `${company.ticker} suspended its quarterly dividend to preserve cash.`
          : `${company.ticker} cut its quarterly dividend by ${Math.abs(divChangePct)}%.`;
      events.push({
        id: `ca_${nextActionSeq++}`,
        day,
        ticker: company.ticker,
        type: "DIVIDEND_CUT",
        summary,
        detailValue: divChangePct,
      });
      wireItems.push({
        id: `wire_${nextWireSeq++}`,
        day,
        channel: "FILING",
        sourceName: "Corporate Registry",
        sourceHandle: "sec.pulsewire.gov",
        ticker: company.ticker,
        sector: company.sector,
        headline:
          currDiv === 0
            ? `${company.ticker} suspends quarterly dividend`
            : `${company.ticker} trims quarterly dividend by ${Math.abs(divChangePct)}%`,
        body:
          currDiv === 0
            ? `${company.name} eliminated its quarterly dividend (previously {{oldDiv}}/sh) to conserve liquidity.`
            : `${company.name} reduced its quarterly dividend to {{newDiv}}/sh (down from {{oldDiv}}/sh) amid tighter margins.`,
        truth: "FACTUAL",
        sentimentImpulse: -0.1,
        hypeImpulse: 0,
        category: "EARNINGS_CALENDAR",
        moneyTokens: { newDiv: currDiv, oldDiv: prevDiv },
      });
    }
  }

  // 3. 2-for-1 Stock Split when share price crosses threshold ($250 base)
  if (company.priceCents >= SPLIT_PRICE_THRESHOLD_CENTS) {
    const preSplitPrice = company.priceCents;
    const splitRes = applyStockSplit2For1({
      company,
      position,
      limitOrders,
      companyCount,
    });
    company = splitRes.company;
    position = splitRes.position;
    limitOrders = splitRes.limitOrders;
    benchmarkBaseAdjustment += splitRes.benchmarkBaseAdjustment;

    const summary = `${company.ticker} completed a 2-for-1 stock split (doubling shares, halving price).`;
    events.push({
      id: `ca_${nextActionSeq++}`,
      day,
      ticker: company.ticker,
      type: "STOCK_SPLIT",
      summary,
      detailValue: 2,
    });
    wireItems.push({
      id: `wire_${nextWireSeq++}`,
      day,
      channel: "FILING",
      sourceName: "Corporate Registry",
      sourceHandle: "sec.pulsewire.gov",
      ticker: company.ticker,
      sector: company.sector,
      headline: `${company.name} (${company.ticker}) executes 2-for-1 stock split`,
      body: `After trading above {{preSplit}}, ${company.ticker} split 2-for-1 to {{postSplit}}. Existing share counts doubled automatically with unchanged total value and cost basis.`,
      truth: "FACTUAL",
      sentimentImpulse: 0.04,
      hypeImpulse: 0,
      category: "EARNINGS_CALENDAR",
      moneyTokens: { preSplit: preSplitPrice, postSplit: company.priceCents },
    });
  }

  return {
    company,
    position,
    limitOrders,
    benchmarkBaseAdjustment,
    events,
    wireItems,
    nextActionSeq,
    nextWireSeq,
  };
}
