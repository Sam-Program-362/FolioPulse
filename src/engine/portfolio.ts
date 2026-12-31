import { calcReturnPct } from "./currency";
import { estimateBuyOrder, estimateSellOrder, resolveTaxConfig } from "./taxes";
import type {
  AutopsyWireClue,
  CompanyState,
  FundamentalRedFlag,
  LossAutopsyHint,
  PortfolioSummary,
  Position,
  SectorId,
  SimulationState,
  TradeResult,
  Transaction,
  WireItem,
  WireTruth,
} from "./types";

const RED_FLAG_PHRASES: Record<FundamentalRedFlag, string> = {
  RISING_DEBT: "high Debt-to-Equity leverage",
  DECLINING_REVENUE: "shrinking YoY revenue",
  NEGATIVE_CASH_FLOW: "negative operating cash flow",
  SHARE_DILUTION: "recent shareholder dilution",
  EXTREME_VALUATION: "an overstretched P/E valuation",
  LOW_CASH_RUNWAY: "a dangerously thin cash runway",
  HYPE_DISCONNECT: "heavy social hype masking weak fundamentals",
};

const WIRE_TRUTH_TAKEAWAY: Record<Exclude<WireTruth, "FACTUAL">, string> = {
  PAID_PR:
    "Undisclosed Paid PR campaign — designed to pump short-term hype while masking weak balance-sheet fundamentals.",
  FAKE_RUMOR:
    "Unverified rumor — no official filing backed this claim; reacting to crowd chatter without checking filings is costly.",
  REAL_LEAK:
    "Credible early warning signal — real operational stress was surfacing on forums/news before official numbers caught up.",
  DELAYED_DISCLOSURE:
    "Buried regulatory disclosure — quiet after-hours filings often reveal liquidity or leadership trouble early.",
};

export function wireItemToClue(item: WireItem): AutopsyWireClue | null {
  if (item.truth === "FACTUAL") return null;
  return {
    day: item.day,
    sourceName: item.sourceName,
    channel: item.channel,
    truth: item.truth,
    headline: item.headline,
    takeaway: WIRE_TRUTH_TAKEAWAY[item.truth],
  };
}

export function mergeAutopsyClues(
  existing: AutopsyWireClue[] | undefined,
  incoming: AutopsyWireClue[],
  maxClues = 12
): AutopsyWireClue[] {
  const seen = new Set<string>();
  const combined = [...incoming, ...(existing ?? [])];
  combined.sort((a, b) => b.day - a.day);
  const deduped: AutopsyWireClue[] = [];
  for (const clue of combined) {
    const key = `${clue.day}:${clue.channel}:${clue.headline}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(clue);
  }
  if (deduped.length <= maxClues) return deduped;
  if (maxClues <= 1) return deduped.slice(0, maxClues);
  // Preserve newest (maxClues - 1) clues plus the earliest entry-window clue
  return [...deduped.slice(0, maxClues - 1), deduped[deduped.length - 1]];
}

export function extractInfoWarfareClues(
  wireItems: WireItem[] | undefined,
  ticker: string,
  entryDay: number,
  exitDay: number,
  archivedClues?: AutopsyWireClue[]
): AutopsyWireClue[] {
  const windowStart = Math.max(1, entryDay - 10);
  const liveClues: AutopsyWireClue[] = [];
  if (wireItems && wireItems.length > 0) {
    for (const item of wireItems) {
      if (
        item.ticker === ticker &&
        item.truth !== "FACTUAL" &&
        item.day >= windowStart &&
        item.day <= exitDay
      ) {
        const clue = wireItemToClue(item);
        if (clue) liveClues.push(clue);
      }
    }
  }
  const validArchived = (archivedClues ?? []).filter(
    (c) => c.truth !== "FACTUAL" && c.day >= windowStart && c.day <= exitDay
  );
  const allClues = mergeAutopsyClues(validArchived, liveClues, 16);
  if (allClues.length <= 3) return allClues;
  // Preserve both the 2 most recent warning signs and the earliest entry-window lure
  const newestTwo = allClues.slice(0, 2);
  const earliest = allClues[allClues.length - 1];
  return [...newestTwo, earliest];
}

export function buildLossAutopsy(params: {
  id: string;
  day: number;
  company: CompanyState;
  position: Position;
  cause: "REALIZED_LOSS" | "BANKRUPTCY";
  lossCents: number;
  costBasisOfSoldCents: number;
  wireItems?: WireItem[];
}): LossAutopsyHint {
  const { id, day, company, position, cause, lossCents, costBasisOfSoldCents, wireItems } = params;
  const latestReport = company.quarterlyReports[company.quarterlyReports.length - 1];
  const exitRedFlags: FundamentalRedFlag[] = latestReport ? [...latestReport.redFlags] : [];
  const combinedFlags = Array.from(new Set([...position.entryRedFlags, ...exitRedFlags]));
  const holdDays = Math.max(0, day - position.entryDay);
  const lossPct =
    costBasisOfSoldCents > 0 ? Number(((lossCents / costBasisOfSoldCents) * 100).toFixed(2)) : -100;
  const priceToIntrinsicAtExit =
    company.status === "ACTIVE" && company.intrinsicValueCents > 0
      ? Number((company.priceCents / company.intrinsicValueCents).toFixed(2))
      : null;

  const infoWarfareClues = extractInfoWarfareClues(
    wireItems,
    company.ticker,
    position.entryDay,
    day,
    position.encounteredWireClues
  );
  const hadPaidPr = infoWarfareClues.some((c) => c.truth === "PAID_PR");

  let summary: string;
  if (cause === "BANKRUPTCY") {
    const clues =
      combinedFlags.length > 0
        ? combinedFlags.slice(0, 3).map((f) => RED_FLAG_PHRASES[f]).join(", ")
        : "deteriorating balance-sheet solvency";
    summary = `${company.name} (${company.ticker}) collapsed into bankruptcy. Warning signs visible in filings included ${clues}.${
      hadPaidPr ? " Promotional social hype also masked the underlying distress." : ""
    }`;
  } else if (combinedFlags.length > 0) {
    const clues = combinedFlags
      .slice(0, 3)
      .map((f) => RED_FLAG_PHRASES[f])
      .join(", ");
    summary = `Realized a ${Math.abs(lossPct).toFixed(1)}% loss on ${company.ticker} after ${holdDays} trading day${holdDays === 1 ? "" : "s"}. Key fundamental clues: ${clues}.${
      hadPaidPr ? " Watch out for Paid PR hype contradicting quarterly filings." : ""
    }`;
  } else if (holdDays < 20) {
    summary = `Sold ${company.ticker} at a ${Math.abs(lossPct).toFixed(1)}% loss after only ${holdDays} trading days. No major balance-sheet red flags were active—short-term market volatility or rumors often shake out impatient exits.`;
  } else {
    summary = `Exited ${company.ticker} at a ${Math.abs(lossPct).toFixed(1)}% loss after ${holdDays} trading days during sector/macro pressure.`;
  }

  return {
    id,
    day,
    ticker: company.ticker,
    companyName: company.name,
    cause,
    lossCents,
    lossPct,
    entryDay: position.entryDay,
    holdDays,
    entryRedFlags: [...position.entryRedFlags],
    exitRedFlags,
    priceToIntrinsicAtExit,
    summary,
    infoWarfareClues,
    ...(position.thesisNote ? { thesisNote: position.thesisNote } : {}),
  };
}

export function getPortfolioSummary(state: SimulationState): PortfolioSummary {
  const { portfolio, companies } = state;
  let investedValueCents = 0;
  let totalUnrealizedPnlCents = 0;
  let totalRealizedPnlCents = 0;
  let totalDividendsCents = 0;
  const sectorTotals: Partial<Record<SectorId, number>> = {};

  for (const pos of Object.values(portfolio.positions)) {
    const company = companies[pos.ticker];
    if (!company) continue;
    const marketValue = company.status === "ACTIVE" ? company.priceCents * pos.shares : 0;
    investedValueCents += marketValue;
    totalUnrealizedPnlCents += marketValue - pos.totalInvestedCents;
    sectorTotals[company.sector] = (sectorTotals[company.sector] ?? 0) + marketValue;
  }

  const etfPriceCents = state.benchmark?.priceCents ?? 10_000;
  const etfValueCents = portfolio.etfPosition
    ? portfolio.etfPosition.shares * etfPriceCents
    : 0;
  if (portfolio.etfPosition && etfValueCents > 0) {
    investedValueCents += etfValueCents;
    totalUnrealizedPnlCents += etfValueCents - portfolio.etfPosition.totalInvestedCents;
  }

  for (const tx of portfolio.transactions) {
    if (tx.type === "DIVIDEND") {
      totalDividendsCents += tx.totalCents;
    } else if (
      (tx.type === "SELL" || tx.type === "BANKRUPTCY_WIPEOUT") &&
      typeof tx.realizedPnlCents === "number"
    ) {
      totalRealizedPnlCents += tx.realizedPnlCents;
    }
  }

  const totalNetWorthCents = portfolio.cashCents + investedValueCents;
  const totalReturnPct = Number(
    calcReturnPct(portfolio.startingCashCents, totalNetWorthCents).toFixed(2)
  );
  const benchmarkReturnPct = state.benchmark
    ? Number(calcReturnPct(10_000, state.benchmark.priceCents).toFixed(2))
    : 0;
  const alphaPct = Number((totalReturnPct - benchmarkReturnPct).toFixed(2));

  const sectorAllocationPct: Partial<Record<SectorId, number>> = {};
  if (investedValueCents > 0) {
    for (const [sector, val] of Object.entries(sectorTotals) as [SectorId, number][]) {
      sectorAllocationPct[sector] = Number(((val / investedValueCents) * 100).toFixed(1));
    }
  }

  return {
    cashCents: portfolio.cashCents,
    investedValueCents,
    totalNetWorthCents,
    totalUnrealizedPnlCents,
    totalRealizedPnlCents,
    totalDividendsCents,
    totalTaxesPaidCents: portfolio.totalTaxesPaidCents ?? 0,
    taxLossCarryforwardCents: portfolio.taxLossCarryforwardCents ?? 0,
    totalReturnPct,
    etfValueCents,
    benchmarkReturnPct,
    alphaPct,
    sectorAllocationPct,
  };
}

export function buyShares(
  state: SimulationState,
  ticker: string,
  shares: number
): TradeResult {
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, error: "Share quantity must be a positive whole number.", state };
  }
  const company = Object.hasOwn(state.companies, ticker) ? state.companies[ticker] : undefined;
  if (!company) {
    return { ok: false, error: `Unknown ticker: ${ticker}.`, state };
  }
  if (company.status !== "ACTIVE") {
    return { ok: false, error: `${ticker} is bankrupt and no longer tradable.`, state };
  }

  const est = estimateBuyOrder(company.priceCents, shares, state.taxConfig);
  const totalCostCents = est.grossCostCents;
  if (est.totalCashOutCents > state.portfolio.cashCents) {
    return {
      ok: false,
      error:
        est.levyCents > 0 && est.grossCostCents <= state.portfolio.cashCents
          ? "Insufficient cash reserve to cover share cost plus transaction levy."
          : "Insufficient cash reserve for this purchase.",
      state,
    };
  }

  const latestReport = company.quarterlyReports[company.quarterlyReports.length - 1];
  const currentFlags: FundamentalRedFlag[] = latestReport ? [...latestReport.redFlags] : [];

  const existing = Object.hasOwn(state.portfolio.positions, ticker)
    ? state.portfolio.positions[ticker]
    : undefined;
  const newShares = (existing?.shares ?? 0) + shares;
  const newTotalInvested = (existing?.totalInvestedCents ?? 0) + totalCostCents;
  const newAvgCost = Math.round(newTotalInvested / newShares);

  // Archive recent non-factual wire clues at entry so 200+ day holds never lose them
  const entryWindowStart = Math.max(1, state.currentDay - 10);
  const recentClues: AutopsyWireClue[] = [];
  for (const item of state.wireItems) {
    if (
      item.ticker === ticker &&
      item.truth !== "FACTUAL" &&
      item.day >= entryWindowStart &&
      item.day <= state.currentDay
    ) {
      const clue = wireItemToClue(item);
      if (clue) recentClues.push(clue);
    }
  }

  const updatedPosition: Position = {
    ticker,
    shares: newShares,
    avgCostBasisCents: newAvgCost,
    totalInvestedCents: newTotalInvested,
    realizedPnlCents: existing?.realizedPnlCents ?? 0,
    dividendsReceivedCents: existing?.dividendsReceivedCents ?? 0,
    entryRedFlags: existing
      ? Array.from(new Set([...existing.entryRedFlags, ...currentFlags]))
      : currentFlags,
    entryDay: existing?.entryDay ?? state.currentDay,
    encounteredWireClues: mergeAutopsyClues(existing?.encounteredWireClues, recentClues),
    ...(existing?.thesisNote ? { thesisNote: existing.thesisNote } : {}),
  };

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "BUY",
    ticker,
    shares,
    priceCents: company.priceCents,
    totalCents: totalCostCents,
    ...(est.levyCents > 0 ? { feeCents: est.levyCents } : {}),
  };

  const nextState: SimulationState = {
    ...state,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents - est.totalCashOutCents,
      totalTaxesPaidCents: (state.portfolio.totalTaxesPaidCents ?? 0) + est.levyCents,
      positions: {
        ...state.portfolio.positions,
        [ticker]: updatedPosition,
      },
      transactions: [...state.portfolio.transactions, tx],
    },
  };

  return { ok: true, state: nextState, transaction: tx };
}

export function sellShares(
  state: SimulationState,
  ticker: string,
  shares: number
): TradeResult {
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, error: "Share quantity must be a positive whole number.", state };
  }
  const company = Object.hasOwn(state.companies, ticker) ? state.companies[ticker] : undefined;
  if (!company) {
    return { ok: false, error: `Unknown ticker: ${ticker}.`, state };
  }
  if (company.status !== "ACTIVE") {
    return { ok: false, error: `${ticker} is bankrupt and cannot be sold.`, state };
  }

  const existing = Object.hasOwn(state.portfolio.positions, ticker)
    ? state.portfolio.positions[ticker]
    : undefined;
  if (!existing || existing.shares < shares) {
    return { ok: false, error: `Not enough ${ticker} shares held to sell ${shares}.`, state };
  }

  const isFullExit = shares === existing.shares;
  const est = estimateSellOrder({
    priceCents: company.priceCents,
    shares,
    position: existing,
    currentDay: state.currentDay,
    taxLossCarryforwardCents: state.portfolio.taxLossCarryforwardCents ?? 0,
    taxConfig: state.taxConfig,
  });
  const proceedsCents = est.grossProceedsCents;
  const costOfSoldCents = est.costOfSoldCents;
  const realizedPnlCents = est.realizedPnlCents;

  const taxCfg = resolveTaxConfig(state.taxConfig);
  let nextCarryforwardCents = state.portfolio.taxLossCarryforwardCents ?? 0;
  if (taxCfg.enabled) {
    if (realizedPnlCents < 0) {
      nextCarryforwardCents += Math.abs(realizedPnlCents);
    } else if (est.lossOffsetUsedCents > 0) {
      nextCarryforwardCents = Math.max(0, nextCarryforwardCents - est.lossOffsetUsedCents);
    }
  }

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "SELL",
    ticker,
    shares,
    priceCents: company.priceCents,
    totalCents: proceedsCents,
    realizedPnlCents,
    ...(est.levyCents > 0 ? { feeCents: est.levyCents } : {}),
    ...(est.capitalGainsTaxCents > 0 ? { taxCents: est.capitalGainsTaxCents } : {}),
    ...(est.taxTerm && (est.capitalGainsTaxCents > 0 || est.lossOffsetUsedCents > 0)
      ? { taxTerm: est.taxTerm }
      : {}),
    ...(est.lossOffsetUsedCents > 0 ? { lossOffsetUsedCents: est.lossOffsetUsedCents } : {}),
  };

  const nextPositions = { ...state.portfolio.positions };
  if (isFullExit) {
    delete nextPositions[ticker];
  } else {
    const remainingShares = existing.shares - shares;
    const remainingInvested = existing.totalInvestedCents - costOfSoldCents;
    nextPositions[ticker] = {
      ...existing,
      shares: remainingShares,
      totalInvestedCents: remainingInvested,
      avgCostBasisCents: Math.round(remainingInvested / remainingShares),
      realizedPnlCents: existing.realizedPnlCents + realizedPnlCents,
    };
  }

  // Honor product rule: generate Loss Autopsy ONLY on realized losses, never on profits
  let autopsy: LossAutopsyHint | undefined;
  let nextAutopsies = state.portfolio.lossAutopsies;
  if (realizedPnlCents < 0) {
    autopsy = buildLossAutopsy({
      id: `autopsy_${state.nextTxSeq}`,
      day: state.currentDay,
      company,
      position: existing,
      cause: "REALIZED_LOSS",
      lossCents: realizedPnlCents,
      costBasisOfSoldCents: costOfSoldCents,
      wireItems: state.wireItems,
    });
    nextAutopsies = [...state.portfolio.lossAutopsies, autopsy];
  }

  const nextState: SimulationState = {
    ...state,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents + est.netProceedsCents,
      totalTaxesPaidCents:
        (state.portfolio.totalTaxesPaidCents ?? 0) + est.levyCents + est.capitalGainsTaxCents,
      taxLossCarryforwardCents: nextCarryforwardCents,
      positions: nextPositions,
      transactions: [...state.portfolio.transactions, tx],
      lossAutopsies: nextAutopsies,
    },
  };

  return { ok: true, state: nextState, transaction: tx, autopsy };
}
