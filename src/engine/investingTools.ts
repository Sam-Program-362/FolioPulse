import type { BaseCents } from "./currency";
import { buyShares, sellShares } from "./portfolio";
import { estimateBuyOrder, estimateSellOrder, resolveTaxConfig } from "./taxes";
import type {
  CompanyState,
  EtfPosition,
  IndexBenchmarkState,
  LimitOrder,
  Position,
  SimulationState,
  TradeResult,
  Transaction,
} from "./types";

export const FPX_INITIAL_PRICE_CENTS: BaseCents = 10_000; // $100.00 base
export const MAX_OPEN_LIMIT_ORDERS = 20;
export const MAX_THESIS_NOTE_LENGTH = 280;

function computeEqualWeightAveragePrice(
  companies: Record<string, CompanyState>,
  companyOrder: readonly string[]
): number {
  if (companyOrder.length === 0) return FPX_INITIAL_PRICE_CENTS;
  let sum = 0;
  for (const ticker of companyOrder) {
    const co = companies[ticker];
    if (co && co.status === "ACTIVE") {
      sum += co.priceCents;
    }
  }
  return sum / companyOrder.length;
}

export function createInitialBenchmark(
  companies: Record<string, CompanyState>,
  companyOrder: readonly string[]
): IndexBenchmarkState {
  const baseAvg = Math.max(1, Math.round(computeEqualWeightAveragePrice(companies, companyOrder)));
  return {
    ticker: "FPX24",
    name: "FolioPulse 24 Index ETF",
    baseAveragePriceCents: baseAvg,
    priceCents: FPX_INITIAL_PRICE_CENTS,
    prevDayPriceCents: FPX_INITIAL_PRICE_CENTS,
    priceHistory: [FPX_INITIAL_PRICE_CENTS],
  };
}

export function stepBenchmark(
  benchmark: IndexBenchmarkState | undefined,
  companies: Record<string, CompanyState>,
  companyOrder: readonly string[]
): IndexBenchmarkState {
  const current = benchmark ?? createInitialBenchmark(companies, companyOrder);
  const avgNow = computeEqualWeightAveragePrice(companies, companyOrder);
  const nextPriceCents = Math.max(
    100,
    Math.round((FPX_INITIAL_PRICE_CENTS * avgNow) / Math.max(1, current.baseAveragePriceCents))
  );
  return {
    ...current,
    prevDayPriceCents: current.priceCents,
    priceCents: nextPriceCents,
    priceHistory: [...current.priceHistory.slice(-259), nextPriceCents],
  };
}

export function resolveBenchmark(state: SimulationState): IndexBenchmarkState {
  return state.benchmark ?? createInitialBenchmark(state.companies, state.companyOrder);
}

export function buyEtfShares(state: SimulationState, shares: number): TradeResult {
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, error: "Share quantity must be a positive whole number.", state };
  }
  const benchmark = resolveBenchmark(state);
  const est = estimateBuyOrder(benchmark.priceCents, shares, state.taxConfig);
  if (est.totalCashOutCents > state.portfolio.cashCents) {
    return {
      ok: false,
      error:
        est.levyCents > 0 && est.grossCostCents <= state.portfolio.cashCents
          ? "Insufficient cash reserve to cover FPX24 cost plus transaction levy."
          : "Insufficient cash reserve for this FPX24 ETF purchase.",
      state,
    };
  }

  const existing = state.portfolio.etfPosition ?? null;
  const newShares = (existing?.shares ?? 0) + shares;
  const newTotalInvested = (existing?.totalInvestedCents ?? 0) + est.grossCostCents;
  const nextEtf: EtfPosition = {
    shares: newShares,
    avgCostBasisCents: Math.round(newTotalInvested / newShares),
    totalInvestedCents: newTotalInvested,
    realizedPnlCents: existing?.realizedPnlCents ?? 0,
    entryDay: existing?.entryDay ?? state.currentDay,
  };

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "BUY",
    ticker: "FPX24",
    shares,
    priceCents: benchmark.priceCents,
    totalCents: est.grossCostCents,
    ...(est.levyCents > 0 ? { feeCents: est.levyCents } : {}),
  };

  const nextState: SimulationState = {
    ...state,
    benchmark,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents - est.totalCashOutCents,
      totalTaxesPaidCents: (state.portfolio.totalTaxesPaidCents ?? 0) + est.levyCents,
      etfPosition: nextEtf,
      transactions: [...state.portfolio.transactions, tx],
    },
  };

  return { ok: true, state: nextState, transaction: tx };
}

export function sellEtfShares(state: SimulationState, shares: number): TradeResult {
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, error: "Share quantity must be a positive whole number.", state };
  }
  const existing = state.portfolio.etfPosition ?? null;
  if (!existing || existing.shares < shares) {
    return { ok: false, error: `Not enough FPX24 shares held to sell ${shares}.`, state };
  }

  const benchmark = resolveBenchmark(state);
  const asPosition: Position = {
    ticker: "FPX24",
    shares: existing.shares,
    avgCostBasisCents: existing.avgCostBasisCents,
    totalInvestedCents: existing.totalInvestedCents,
    realizedPnlCents: existing.realizedPnlCents,
    dividendsReceivedCents: 0,
    entryRedFlags: [],
    entryDay: existing.entryDay,
  };

  const est = estimateSellOrder({
    priceCents: benchmark.priceCents,
    shares,
    position: asPosition,
    currentDay: state.currentDay,
    taxLossCarryforwardCents: state.portfolio.taxLossCarryforwardCents ?? 0,
    taxConfig: state.taxConfig,
  });

  const taxCfg = resolveTaxConfig(state.taxConfig);
  let nextCarryforwardCents = state.portfolio.taxLossCarryforwardCents ?? 0;
  if (taxCfg.enabled) {
    if (est.realizedPnlCents < 0) {
      nextCarryforwardCents += Math.abs(est.realizedPnlCents);
    } else if (est.lossOffsetUsedCents > 0) {
      nextCarryforwardCents = Math.max(0, nextCarryforwardCents - est.lossOffsetUsedCents);
    }
  }

  const isFullExit = shares === existing.shares;
  const nextEtf: EtfPosition | null = isFullExit
    ? null
    : {
        ...existing,
        shares: existing.shares - shares,
        totalInvestedCents: existing.totalInvestedCents - est.costOfSoldCents,
        avgCostBasisCents: Math.round(
          (existing.totalInvestedCents - est.costOfSoldCents) / (existing.shares - shares)
        ),
        realizedPnlCents: existing.realizedPnlCents + est.realizedPnlCents,
      };

  const tx: Transaction = {
    id: `tx_${state.nextTxSeq}`,
    day: state.currentDay,
    type: "SELL",
    ticker: "FPX24",
    shares,
    priceCents: benchmark.priceCents,
    totalCents: est.grossProceedsCents,
    realizedPnlCents: est.realizedPnlCents,
    ...(est.levyCents > 0 ? { feeCents: est.levyCents } : {}),
    ...(est.capitalGainsTaxCents > 0 ? { taxCents: est.capitalGainsTaxCents } : {}),
    ...(est.taxTerm && (est.capitalGainsTaxCents > 0 || est.lossOffsetUsedCents > 0)
      ? { taxTerm: est.taxTerm }
      : {}),
    ...(est.lossOffsetUsedCents > 0 ? { lossOffsetUsedCents: est.lossOffsetUsedCents } : {}),
  };

  const nextState: SimulationState = {
    ...state,
    benchmark,
    nextTxSeq: state.nextTxSeq + 1,
    portfolio: {
      ...state.portfolio,
      cashCents: state.portfolio.cashCents + est.netProceedsCents,
      totalTaxesPaidCents:
        (state.portfolio.totalTaxesPaidCents ?? 0) + est.levyCents + est.capitalGainsTaxCents,
      taxLossCarryforwardCents: nextCarryforwardCents,
      etfPosition: nextEtf,
      transactions: [...state.portfolio.transactions, tx],
    },
  };

  return { ok: true, state: nextState, transaction: tx };
}

export function placeLimitOrder(
  state: SimulationState,
  params: {
    ticker: string;
    side: "BUY" | "SELL";
    shares: number;
    limitPriceCents: BaseCents;
  }
): { ok: boolean; error?: string; state: SimulationState; order?: LimitOrder } {
  const { ticker, side, shares, limitPriceCents } = params;
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, error: "Share quantity must be a positive whole number.", state };
  }
  if (!Number.isInteger(limitPriceCents) || limitPriceCents < 5) {
    return { ok: false, error: "Limit price must be a positive amount.", state };
  }
  const company = Object.hasOwn(state.companies, ticker) ? state.companies[ticker] : undefined;
  if (!company) {
    return { ok: false, error: `Unknown ticker: ${ticker}.`, state };
  }
  if (company.status !== "ACTIVE") {
    return { ok: false, error: `${ticker} is bankrupt and cannot accept orders.`, state };
  }

  const existingOrders = state.portfolio.limitOrders ?? [];
  if (existingOrders.length >= MAX_OPEN_LIMIT_ORDERS) {
    return {
      ok: false,
      error: `Maximum of ${MAX_OPEN_LIMIT_ORDERS} open GTC limit orders reached.`,
      state,
    };
  }

  if (side === "SELL") {
    const held = Object.hasOwn(state.portfolio.positions, ticker)
      ? state.portfolio.positions[ticker]
      : undefined;
    if (!held || held.shares < shares) {
      return { ok: false, error: `Not enough ${ticker} shares held to place sell limit.`, state };
    }
  }

  const nextSeq = state.nextOrderSeq ?? 1;
  const order: LimitOrder = {
    id: `ord_${nextSeq}`,
    ticker,
    side,
    shares,
    limitPriceCents,
    createdDay: state.currentDay,
  };

  const nextState: SimulationState = {
    ...state,
    nextOrderSeq: nextSeq + 1,
    portfolio: {
      ...state.portfolio,
      limitOrders: [...existingOrders, order],
    },
  };

  return { ok: true, state: nextState, order };
}

export function cancelLimitOrder(state: SimulationState, orderId: string): SimulationState {
  const existing = state.portfolio.limitOrders ?? [];
  const nextOrders = existing.filter((o) => o.id !== orderId);
  if (nextOrders.length === existing.length) return state;
  return {
    ...state,
    portfolio: {
      ...state.portfolio,
      limitOrders: nextOrders,
    },
  };
}

/**
 * Evaluates all open GTC limit orders against current daily prices.
 * Runs automatically at the end of every trading day (active play & AFK catch-up).
 */
export function processPendingLimitOrders(state: SimulationState): {
  state: SimulationState;
  filledCount: number;
} {
  const orders = state.portfolio.limitOrders ?? [];
  if (orders.length === 0) {
    return { state, filledCount: 0 };
  }

  let current = state;
  const remaining: LimitOrder[] = [];
  let filledCount = 0;

  for (const order of orders) {
    const co = Object.hasOwn(current.companies, order.ticker)
      ? current.companies[order.ticker]
      : undefined;
    // Drop orders on bankrupt or missing companies
    if (!co || co.status !== "ACTIVE") {
      continue;
    }

    if (order.side === "BUY") {
      if (co.priceCents <= order.limitPriceCents) {
        const res = buyShares(current, order.ticker, order.shares);
        if (res.ok) {
          current = res.state;
          filledCount += 1;
          continue;
        }
      }
      remaining.push(order);
    } else {
      const held = Object.hasOwn(current.portfolio.positions, order.ticker)
        ? current.portfolio.positions[order.ticker]
        : undefined;
      if (!held || held.shares <= 0) {
        // Position already exited; discard stale sell order
        continue;
      }
      if (co.priceCents >= order.limitPriceCents) {
        const sellQty = Math.min(order.shares, held.shares);
        const res = sellShares(current, order.ticker, sellQty);
        if (res.ok) {
          current = res.state;
          filledCount += 1;
          continue;
        }
      }
      remaining.push(order);
    }
  }

  return {
    state: {
      ...current,
      portfolio: {
        ...current.portfolio,
        limitOrders: remaining,
      },
    },
    filledCount,
  };
}

export function setPositionThesis(
  state: SimulationState,
  ticker: string,
  note: string
): SimulationState {
  const pos = Object.hasOwn(state.portfolio.positions, ticker)
    ? state.portfolio.positions[ticker]
    : undefined;
  if (!pos) return state;

  const cleaned = note.trim().slice(0, MAX_THESIS_NOTE_LENGTH);
  const nextPos: Position = {
    ...pos,
    ...(cleaned.length > 0 ? { thesisNote: cleaned } : { thesisNote: undefined }),
  };

  return {
    ...state,
    portfolio: {
      ...state.portfolio,
      positions: {
        ...state.portfolio.positions,
        [ticker]: nextPos,
      },
    },
  };
}

export function toggleWatchlistTicker(state: SimulationState, ticker: string): SimulationState {
  if (!Object.hasOwn(state.companies, ticker)) return state;
  const curr = state.watchlist ?? [];
  const exists = curr.includes(ticker);
  const nextWatchlist = exists ? curr.filter((t) => t !== ticker) : [...curr, ticker];
  return {
    ...state,
    watchlist: nextWatchlist,
  };
}

export function setAutoDrip(state: SimulationState, enabled: boolean): SimulationState {
  return {
    ...state,
    portfolio: {
      ...state.portfolio,
      autoDrip: enabled,
    },
  };
}
