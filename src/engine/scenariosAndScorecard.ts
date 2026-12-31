import type {
  CompanyState,
  MacroPhase,
  ScenarioId,
  SimulationState,
} from "./types";
import { toBaseCents } from "./currency";
import { getPortfolioSummary } from "./portfolio";
import { nextInt } from "./rng";

export interface MarketScenarioConfig {
  id: ScenarioId;
  name: string;
  shortLabel: string;
  tagline: string;
  goalHint: string;
  initialMacroPhase: MacroPhase;
  initialInterestRateBps: number;
  defaultStartingCashCents?: number;
  defaultAutoDrip?: boolean;
}

export const MARKET_SCENARIOS: readonly MarketScenarioConfig[] = [
  {
    id: "STANDARD",
    name: "Standard Market",
    shortLabel: "Standard",
    tagline: "Balanced expansion cycle (4.00% base rate) across all 24 companies.",
    goalHint: "Build long-term wealth and beat the FPX 24 index.",
    initialMacroPhase: "EXPANSION",
    initialInterestRateBps: 400,
  },
  {
    id: "RECESSION_CRUNCH",
    name: "Recession Stress Test",
    shortLabel: "Recession",
    tagline: "Starts in a 6.75% rate crunch with depressed valuations and debt pressure.",
    goalHint: "Survive downturns, avoid debt traps, and outperform FPX 24.",
    initialMacroPhase: "RECESSION",
    initialInterestRateBps: 675,
  },
  {
    id: "HYPE_BUBBLE",
    name: "Dot-Com Hype Bubble",
    shortLabel: "Hype Bubble",
    tagline: "Euphoric boom (2.75% rate) with viral hype inflating speculative stocks.",
    goalHint: "Filter Paid PR, dodge hype traps, and protect real capital.",
    initialMacroPhase: "BOOM",
    initialInterestRateBps: 275,
  },
  {
    id: "DIVIDEND_RETIREMENT",
    name: "Dividend Income Builder",
    shortLabel: "Dividend",
    tagline: "Starts with $25k base capital and cash payouts to build quarterly yield.",
    goalHint: "Assemble resilient dividend payers without chasing yield traps.",
    initialMacroPhase: "EXPANSION",
    initialInterestRateBps: 425,
    defaultStartingCashCents: toBaseCents(25_000),
    defaultAutoDrip: false,
  },
] as const;

export const VALID_SCENARIO_IDS = new Set<ScenarioId>(MARKET_SCENARIOS.map((s) => s.id));

export function getScenarioConfig(id?: ScenarioId): MarketScenarioConfig {
  return MARKET_SCENARIOS.find((s) => s.id === id) ?? MARKET_SCENARIOS[0];
}

export function applyScenarioToUniverse(
  companies: Record<string, CompanyState>,
  companyOrder: string[],
  scenarioId: ScenarioId,
  rngState: number
): {
  companies: Record<string, CompanyState>;
  macroPhase: MacroPhase;
  macroDaysRemaining: number;
  interestRateBps: number;
  rngState: number;
} {
  const cfg = getScenarioConfig(scenarioId);
  let rng = rngState;

  const durStep =
    scenarioId === "RECESSION_CRUNCH"
      ? nextInt(rng, 100, 140)
      : scenarioId === "HYPE_BUBBLE"
      ? nextInt(rng, 90, 130)
      : nextInt(rng, 90, 150);
  rng = durStep.nextState;

  if (scenarioId === "STANDARD" || scenarioId === "DIVIDEND_RETIREMENT") {
    return {
      companies,
      macroPhase: cfg.initialMacroPhase,
      macroDaysRemaining: durStep.value,
      interestRateBps: cfg.initialInterestRateBps,
      rngState: rng,
    };
  }

  const nextCompanies: Record<string, CompanyState> = {};

  for (const ticker of companyOrder) {
    const co = companies[ticker];
    if (!co) continue;

    if (scenarioId === "RECESSION_CRUNCH") {
      // Depress valuations 14%-22% and shift sentiment negative; debt-heavy firms feel more pressure
      const discStep = nextInt(rng, 14, 22);
      rng = discStep.nextState;
      const mult = (100 - discStep.value) / 100;
      const newPrice = Math.max(100, Math.round(co.priceCents * mult));
      const newHist = co.priceHistory.map((p, idx) =>
        idx === co.priceHistory.length - 1 ? newPrice : Math.max(100, Math.round(p * (mult + 0.05)))
      );
      nextCompanies[ticker] = {
        ...co,
        priceCents: newPrice,
        prevDayPriceCents: newHist.length >= 2 ? newHist[newHist.length - 2] : newPrice,
        sentimentScore: Math.max(-0.85, Number((co.sentimentScore - 0.35).toFixed(3))),
        hypeScore: Math.max(0.05, Number((co.hypeScore * 0.65).toFixed(3))),
        priceHistory: newHist,
      };
    } else if (scenarioId === "HYPE_BUBBLE") {
      // Inflate speculative archetypes (HYPE_TRAP, HIGH_BETA_STARTUP) with viral euphoria
      const isSpeculative =
        co.archetype === "HYPE_TRAP" || co.archetype === "HIGH_BETA_STARTUP";
      const boostStep = isSpeculative ? nextInt(rng, 20, 32) : nextInt(rng, 4, 10);
      rng = boostStep.nextState;
      const mult = (100 + boostStep.value) / 100;
      const newPrice = Math.max(100, Math.round(co.priceCents * mult));
      const newHist = co.priceHistory.map((p, idx) =>
        idx === co.priceHistory.length - 1
          ? newPrice
          : Math.max(100, Math.round(p * (1 + (mult - 1) * 0.6)))
      );
      nextCompanies[ticker] = {
        ...co,
        priceCents: newPrice,
        prevDayPriceCents: newHist.length >= 2 ? newHist[newHist.length - 2] : newPrice,
        sentimentScore: Math.min(
          0.95,
          Number((co.sentimentScore + (isSpeculative ? 0.45 : 0.15)).toFixed(3))
        ),
        hypeScore: Math.min(
          0.96,
          Number((co.hypeScore + (isSpeculative ? 0.45 : 0.1)).toFixed(3))
        ),
        priceHistory: newHist,
      };
    } else {
      nextCompanies[ticker] = co;
    }
  }

  return {
    companies: nextCompanies,
    macroPhase: cfg.initialMacroPhase,
    macroDaysRemaining: durStep.value,
    interestRateBps: cfg.initialInterestRateBps,
    rngState: rng,
  };
}

export type InvestorArchetype =
  | "Patient Compounder"
  | "Dividend Harvester"
  | "Index Disciplinarian"
  | "Balanced Researcher"
  | "Hype Chaser"
  | "Cautious Allocator";

export type ScorecardGrade = "S" | "A" | "B" | "C" | "D";

export interface ScorecardPillar {
  id: "patience" | "research" | "diversification" | "risk";
  label: string;
  score: number;
  detail: string;
}

export interface InvestorScorecard {
  archetype: InvestorArchetype;
  grade: ScorecardGrade;
  overallScore: number;
  pillars: [ScorecardPillar, ScorecardPillar, ScorecardPillar, ScorecardPillar];
  coachingTip: string;
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function evaluateInvestorScorecard(sim: SimulationState): InvestorScorecard {
  const summary = getPortfolioSummary(sim);
  const positions = Object.values(sim.portfolio.positions);
  const etfPos = sim.portfolio.etfPosition ?? null;
  const txs = sim.portfolio.transactions;
  const autopsies = sim.portfolio.lossAutopsies;

  const buyTxs = txs.filter((t) => t.type === "BUY");
  const sellTxs = txs.filter((t) => t.type === "SELL");
  const divTxs = txs.filter((t) => t.type === "DIVIDEND");
  const totalTrades = buyTxs.length + sellTxs.length;

  // 1. Patience Pillar: average hold duration + LTCG discipline vs rapid churning
  let avgHoldDays = 0;
  const holdSamples: number[] = [];
  for (const pos of positions) {
    holdSamples.push(Math.max(1, sim.currentDay - pos.entryDay));
  }
  if (etfPos && etfPos.shares > 0) {
    holdSamples.push(Math.max(1, sim.currentDay - etfPos.entryDay));
  }
  for (const au of autopsies) {
    holdSamples.push(Math.max(1, au.holdDays));
  }
  if (holdSamples.length > 0) {
    avgHoldDays = holdSamples.reduce((a, b) => a + b, 0) / holdSamples.length;
  }

  const ltcgSells = sellTxs.filter((t) => t.taxTerm === "LTCG").length;
  const stcgSells = sellTxs.filter((t) => t.taxTerm === "STCG").length;
  const turnoverPenalty =
    sim.currentDay <= 20 && totalTrades > 8 ? Math.min(25, (totalTrades - 8) * 4) : 0;

  let patienceScore = 55;
  if (totalTrades === 0 && positions.length === 0 && !etfPos) {
    patienceScore = 60;
  } else {
    patienceScore = clampScore(
      45 + Math.min(40, avgHoldDays * 0.45) + ltcgSells * 8 - stcgSells * 4 - turnoverPenalty
    );
  }
  const patienceDetail =
    holdSamples.length === 0
      ? "No positions yet"
      : `Avg hold ${Math.round(avgHoldDays)}d${ltcgSells > 0 ? ` · ${ltcgSells} LTCG` : ""}`;

  // 2. Research Discipline Pillar: clean entries (0 red flags) + thesis notes written
  const totalEntries = positions.length + autopsies.length;
  let redFlagEntries = 0;
  let thesisNotesCount = 0;
  for (const pos of positions) {
    if (pos.entryRedFlags.length > 0) redFlagEntries += 1;
    if (pos.thesisNote && pos.thesisNote.trim().length > 0) thesisNotesCount += 1;
  }
  for (const au of autopsies) {
    if (au.entryRedFlags.length > 0) redFlagEntries += 1;
    if (au.thesisNote && au.thesisNote.trim().length > 0) thesisNotesCount += 1;
  }
  const cleanRatio = totalEntries > 0 ? (totalEntries - redFlagEntries) / totalEntries : 1;
  const researchScore =
    totalEntries === 0
      ? 60
      : clampScore(35 + cleanRatio * 50 + Math.min(15, thesisNotesCount * 5));
  const researchDetail =
    totalEntries === 0
      ? "Inspect filings before buying"
      : `${Math.round(cleanRatio * 100)}% clean entries · ${thesisNotesCount} thesis`;

  // 3. Diversification Pillar: sector spread + FPX 24 ETF allocation
  const sectorCount = Object.keys(summary.sectorAllocationPct).length;
  const etfSharePct =
    summary.investedValueCents > 0
      ? (summary.etfValueCents / summary.investedValueCents) * 100
      : 0;
  const maxSectorPct = Math.max(
    0,
    ...Object.values(summary.sectorAllocationPct).map((v) => v ?? 0)
  );

  let diversificationScore = 50;
  if (summary.investedValueCents === 0) {
    diversificationScore = 50;
  } else if (etfSharePct >= 50) {
    diversificationScore = clampScore(82 + Math.min(18, sectorCount * 4));
  } else {
    const spreadPoints = Math.min(60, sectorCount * 16);
    const concentrationPenalty = maxSectorPct > 65 ? Math.round((maxSectorPct - 65) * 0.6) : 0;
    const etfBonus = etfSharePct >= 15 ? 12 : etfSharePct > 0 ? 6 : 0;
    diversificationScore = clampScore(30 + spreadPoints + etfBonus - concentrationPenalty);
  }
  const diversificationDetail =
    summary.investedValueCents === 0
      ? "100% Cash Reserve"
      : etfSharePct >= 50
      ? `FPX 24 core (${Math.round(etfSharePct)}%)`
      : `${sectorCount} ${sectorCount === 1 ? "sector" : "sectors"}${etfSharePct > 0 ? " + ETF" : ""}`;

  // 4. Tax & Risk Control Pillar: avoiding bankruptcies/autopsies + positive alpha / cash buffer
  const bankruptcies = autopsies.filter((a) => a.cause === "BANKRUPTCY").length;
  const realizedLosses = autopsies.filter((a) => a.cause === "REALIZED_LOSS").length;
  const alphaBonus = summary.alphaPct > 0 ? Math.min(15, Math.round(summary.alphaPct * 1.5)) : 0;
  const riskScore = clampScore(
    76 + alphaBonus - bankruptcies * 24 - realizedLosses * 8 + (divTxs.length > 0 ? 5 : 0)
  );
  const riskDetail =
    bankruptcies > 0
      ? `${bankruptcies} bankruptcy hit${bankruptcies === 1 ? "" : "s"}`
      : summary.alphaPct >= 0
      ? `Alpha +${summary.alphaPct.toFixed(1)}% vs FPX 24`
      : `Alpha ${summary.alphaPct.toFixed(1)}% vs FPX 24`;

  const pillars: [ScorecardPillar, ScorecardPillar, ScorecardPillar, ScorecardPillar] = [
    { id: "patience", label: "Patience", score: patienceScore, detail: patienceDetail },
    { id: "research", label: "Research", score: researchScore, detail: researchDetail },
    {
      id: "diversification",
      label: "Diversification",
      score: diversificationScore,
      detail: diversificationDetail,
    },
    { id: "risk", label: "Risk Control", score: riskScore, detail: riskDetail },
  ];

  const overallScore = clampScore(
    (patienceScore + researchScore + diversificationScore + riskScore) / 4
  );

  // Determine Investor Archetype
  let archetype: InvestorArchetype = "Balanced Researcher";
  if (summary.investedValueCents === 0 && totalTrades === 0) {
    archetype = "Cautious Allocator";
  } else if (redFlagEntries > 0 && cleanRatio < 0.5) {
    archetype = "Hype Chaser";
  } else if (etfSharePct >= 50) {
    archetype = "Index Disciplinarian";
  } else if (
    summary.totalDividendsCents > 0 &&
    (divTxs.length >= 2 || sim.scenarioId === "DIVIDEND_RETIREMENT")
  ) {
    archetype = "Dividend Harvester";
  } else if (patienceScore >= 75 && researchScore >= 75) {
    archetype = "Patient Compounder";
  } else if (overallScore < 55) {
    archetype = "Hype Chaser";
  }

  const grade: ScorecardGrade =
    overallScore >= 88
      ? "S"
      : overallScore >= 76
      ? "A"
      : overallScore >= 64
      ? "B"
      : overallScore >= 50
      ? "C"
      : "D";

  // Pick 1 targeted coaching tip for the lowest-scoring pillar
  const weakest = [...pillars].sort((a, b) => a.score - b.score)[0];
  let coachingTip: string;
  if (summary.investedValueCents === 0 && totalTrades === 0) {
    coachingTip =
      "Use the Fundamental Screener to spot a Clean Filing company or buy FPX 24 to begin compounding.";
  } else if (weakest.id === "patience") {
    coachingTip =
      "Hold quality winners across multiple quarters (240+ days) to unlock lower LTCG tax rates.";
  } else if (weakest.id === "research") {
    coachingTip =
      "Check Quarterly Filings for red flags and log a short Thesis Note before entering positions.";
  } else if (weakest.id === "diversification") {
    coachingTip =
      "Spread capital across 3+ sectors or anchor your portfolio with the FPX 24 Index ETF.";
  } else {
    coachingTip =
      "Trim high-debt or cash-burning firms early before interest rate spikes trigger bankruptcies.";
  }

  return {
    archetype,
    grade,
    overallScore,
    pillars,
    coachingTip,
  };
}
