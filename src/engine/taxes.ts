import type { BaseCents, CurrencyCode } from "./currency";
import type { Position, TaxConfig } from "./types";

export const LONG_TERM_HOLD_DAYS = 240; // 1 market year (4 quarters x 60 trading days)

export const TAX_REGIMES_BY_CURRENCY: Record<
  CurrencyCode,
  Omit<TaxConfig, "enabled"> & { label: string }
> = {
  USD: {
    label: "US Equity Regime",
    transactionLevyBps: 10, // 0.10% brokerage/regulatory levy
    stcgRateBps: 2400, // 24.0% Short-Term Capital Gains (< 240 trading days)
    ltcgRateBps: 1500, // 15.0% Long-Term Capital Gains (>= 240 trading days)
    dividendTaxBps: 1500, // 15.0% dividend withholding
    longTermHoldDays: LONG_TERM_HOLD_DAYS,
  },
  INR: {
    label: "Indian Equity Regime",
    transactionLevyBps: 10, // 0.10% STT + stamp duty
    stcgRateBps: 2000, // 20.0% STCG (< 1 year)
    ltcgRateBps: 1250, // 12.5% LTCG (>= 1 year)
    dividendTaxBps: 1000, // 10.0% TDS on dividends
    longTermHoldDays: LONG_TERM_HOLD_DAYS,
  },
  EUR: {
    label: "Eurozone Equity Regime",
    transactionLevyBps: 10,
    stcgRateBps: 2500,
    ltcgRateBps: 1500,
    dividendTaxBps: 1500,
    longTermHoldDays: LONG_TERM_HOLD_DAYS,
  },
  GBP: {
    label: "UK Equity Regime",
    transactionLevyBps: 10,
    stcgRateBps: 2000,
    ltcgRateBps: 1200,
    dividendTaxBps: 1000,
    longTermHoldDays: LONG_TERM_HOLD_DAYS,
  },
  JPY: {
    label: "Japan Equity Regime",
    transactionLevyBps: 10,
    stcgRateBps: 2000,
    ltcgRateBps: 1500,
    dividendTaxBps: 1500,
    longTermHoldDays: LONG_TERM_HOLD_DAYS,
  },
};

export function createTaxConfigForCurrency(
  currency: CurrencyCode = "USD",
  enabled = true
): TaxConfig {
  const regime = TAX_REGIMES_BY_CURRENCY[currency] ?? TAX_REGIMES_BY_CURRENCY.USD;
  return {
    enabled,
    transactionLevyBps: regime.transactionLevyBps,
    stcgRateBps: regime.stcgRateBps,
    ltcgRateBps: regime.ltcgRateBps,
    dividendTaxBps: regime.dividendTaxBps,
    longTermHoldDays: regime.longTermHoldDays,
  };
}

export const DEFAULT_TAX_CONFIG: TaxConfig = createTaxConfigForCurrency("USD", true);

export function resolveTaxConfig(taxConfig?: TaxConfig): TaxConfig {
  return taxConfig ?? DEFAULT_TAX_CONFIG;
}

export function calcTransactionLevyCents(
  grossValueCents: BaseCents,
  taxConfig?: TaxConfig
): BaseCents {
  const cfg = resolveTaxConfig(taxConfig);
  if (!cfg.enabled || grossValueCents <= 0 || cfg.transactionLevyBps <= 0) return 0;
  return Math.round((grossValueCents * cfg.transactionLevyBps) / 10_000);
}

export function calcMaxAffordableShares(
  cashCents: BaseCents,
  priceCents: BaseCents,
  taxConfig?: TaxConfig
): number {
  if (cashCents <= 0 || priceCents <= 0) return 0;
  const cfg = resolveTaxConfig(taxConfig);
  if (!cfg.enabled || cfg.transactionLevyBps <= 0) {
    return Math.floor(cashCents / priceCents);
  }
  // Upper bound estimate then adjust downward if rounding pushes total above cashCents
  let qty = Math.floor((cashCents * 10_000) / (priceCents * (10_000 + cfg.transactionLevyBps)));
  while (qty > 0) {
    const gross = qty * priceCents;
    const levy = calcTransactionLevyCents(gross, cfg);
    if (gross + levy <= cashCents) break;
    qty -= 1;
  }
  // Check if qty + 1 actually fits after rounding
  while (true) {
    const nextGross = (qty + 1) * priceCents;
    const nextLevy = calcTransactionLevyCents(nextGross, cfg);
    if (nextGross + nextLevy <= cashCents) {
      qty += 1;
    } else {
      break;
    }
  }
  return qty;
}

export interface BuyOrderEstimate {
  grossCostCents: BaseCents;
  levyCents: BaseCents;
  totalCashOutCents: BaseCents;
}

export function estimateBuyOrder(
  priceCents: BaseCents,
  shares: number,
  taxConfig?: TaxConfig
): BuyOrderEstimate {
  const grossCostCents = Math.max(0, priceCents * shares);
  const levyCents = calcTransactionLevyCents(grossCostCents, taxConfig);
  return {
    grossCostCents,
    levyCents,
    totalCashOutCents: grossCostCents + levyCents,
  };
}

export interface SellOrderEstimate {
  grossProceedsCents: BaseCents;
  costOfSoldCents: BaseCents;
  realizedPnlCents: BaseCents;
  levyCents: BaseCents;
  lossOffsetUsedCents: BaseCents;
  taxableGainCents: BaseCents;
  capitalGainsTaxCents: BaseCents;
  taxTerm: "STCG" | "LTCG" | null;
  effectiveRateBps: number;
  holdDays: number;
  daysUntilLongTerm: number;
  netProceedsCents: BaseCents;
}

export function estimateSellOrder(params: {
  priceCents: BaseCents;
  shares: number;
  position: Position;
  currentDay: number;
  taxLossCarryforwardCents: BaseCents;
  taxConfig?: TaxConfig;
}): SellOrderEstimate {
  const { priceCents, shares, position, currentDay, taxLossCarryforwardCents, taxConfig } = params;
  const cfg = resolveTaxConfig(taxConfig);
  const grossProceedsCents = Math.max(0, priceCents * shares);
  const isFullExit = shares >= position.shares;
  const costOfSoldCents = isFullExit
    ? position.totalInvestedCents
    : Math.round((position.totalInvestedCents * shares) / position.shares);
  const realizedPnlCents = grossProceedsCents - costOfSoldCents;
  const levyCents = calcTransactionLevyCents(grossProceedsCents, cfg);
  const holdDays = Math.max(0, currentDay - position.entryDay);
  const isLongTerm = holdDays >= cfg.longTermHoldDays;
  const daysUntilLongTerm = Math.max(0, cfg.longTermHoldDays - holdDays);

  let lossOffsetUsedCents = 0;
  let taxableGainCents = 0;
  let capitalGainsTaxCents = 0;
  let taxTerm: "STCG" | "LTCG" | null = null;
  let effectiveRateBps = 0;

  if (cfg.enabled && realizedPnlCents > 0) {
    taxTerm = isLongTerm ? "LTCG" : "STCG";
    effectiveRateBps = isLongTerm ? cfg.ltcgRateBps : cfg.stcgRateBps;
    const availCredit = Math.max(0, taxLossCarryforwardCents);
    lossOffsetUsedCents = Math.min(realizedPnlCents, availCredit);
    taxableGainCents = realizedPnlCents - lossOffsetUsedCents;
    capitalGainsTaxCents = Math.round((taxableGainCents * effectiveRateBps) / 10_000);
  }

  const netProceedsCents = Math.max(0, grossProceedsCents - levyCents - capitalGainsTaxCents);

  return {
    grossProceedsCents,
    costOfSoldCents,
    realizedPnlCents,
    levyCents,
    lossOffsetUsedCents,
    taxableGainCents,
    capitalGainsTaxCents,
    taxTerm,
    effectiveRateBps,
    holdDays,
    daysUntilLongTerm,
    netProceedsCents,
  };
}

export function calcDividendTaxCents(
  grossDividendCents: BaseCents,
  taxConfig?: TaxConfig
): BaseCents {
  const cfg = resolveTaxConfig(taxConfig);
  if (!cfg.enabled || grossDividendCents <= 0 || cfg.dividendTaxBps <= 0) return 0;
  return Math.round((grossDividendCents * cfg.dividendTaxBps) / 10_000);
}
