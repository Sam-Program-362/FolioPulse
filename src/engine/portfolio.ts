import { calcReturnPct } from "./currency";
import type {
  CompanyState,
  FundamentalRedFlag,
  LossAutopsyHint,
  PortfolioSummary,
  Position,
  SectorId,
  SimulationState,
  TradeResult,
  Transaction,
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

export function buildLossAutopsy(params: {
  id: string;
  day: number;
  company: CompanyState;
  position: Position;
  cause: "REALIZED_LOSS" | "BANKRUPTCY";
  lossCents: number;
  costBasisOfSoldCents: number;
}): LossAutopsyHint {
  const { id, day, company, position, cause, lossCents, costBasisOfSoldCents } = params;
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

  let summary: string;
  if (cause === "BANKRUPTCY") {
    const clues =
      combinedFlags.length > 0
        ? combinedFlags.slice(0, 3).map((f) => RED_FLAG_PHRASES[f]).join(", ")
        : "deteriorating balance-sheet solvency";
    summary = `${company.name} (${company.ticker}) collapsed into bankruptcy. Warning signs visible in filings included ${clues}.`;
  } else if (combinedFlags.length > 0) {
    const clues = combinedFlags
      .slice(0, 3)
      .map((f) => RED_FLAG_PHRASES[f])
      .join(", ");
    summary = `Realized a ${Math.abs(lossPct).toFixed(1)}% loss on ${company.ticker} after ${holdDays} trading day${holdDays === 1 ? "" : "s"}. Key fundamental clues: ${clues}.`;
  } else if (holdDays < 20) {
    summary = `Sold ${company.ticker} at a ${Math.abs(lossPct).toFixed(1)}% loss after only ${holdDays} trading days. No major balance-sheet red flags were active—short-term market volatility often shakes out impatient exits.`;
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
    totalReturnPct,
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

  const totalCostCents = company.priceCents * shares;
  if (totalCostCents > state.portfolio.cashCents) {
    return { ok: false, error: "Insufficient cash reserve for this purchase.", state };
  }

  const latestReport = company.quarterlyReports[company.quarterlyReports.length - 1];
  const currentFlags: FundamentalRedFlag[] = latestReport ? [...latestReport.redFlags] : [];

  const existing = Object.hasOwn(state.portfolio.positions, ticker) ? state.portfolio.positions[ticker] : undefined;
  const newShares = (existing?.shares ?? 0) + shares;
  const newTotalInvested = (existing?.totalInvestedCents ?? 0) + totalCostCents;
  const newAvgCost = Math.round(newTotalInvested / newShares);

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
  };

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "BUY",
    ticker,
    shares,
    priceCents: company.priceCents,
    totalCents: totalCostCents,
  };

  const nextState: SimulationState = {
    ...state,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents - totalCostCents,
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

  const existing = Object.hasOwn(state.portfolio.positions, ticker) ? state.portfolio.positions[ticker] : undefined;
  if (!existing || existing.shares < shares) {
    return { ok: false, error: `Not enough ${ticker} shares held to sell ${shares}.`, state };
  }

  const proceedsCents = company.priceCents * shares;
  const isFullExit = shares === existing.shares;
  const costOfSoldCents = isFullExit
    ? existing.totalInvestedCents
    : Math.round((existing.totalInvestedCents * shares) / existing.shares);
  const realizedPnlCents = proceedsCents - costOfSoldCents;

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "SELL",
    ticker,
    shares,
    priceCents: company.priceCents,
    totalCents: proceedsCents,
    realizedPnlCents,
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
    });
    nextAutopsies = [...state.portfolio.lossAutopsies, autopsy];
  }

  const nextState: SimulationState = {
    ...state,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents + proceedsCents,
      positions: nextPositions,
      transactions: [...state.portfolio.transactions, tx],
      lossAutopsies: nextAutopsies,
    },
  };

  return { ok: true, state: nextState, transaction: tx, autopsy };
}
