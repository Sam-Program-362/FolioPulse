/**
 * Internal base-unit monetary math & realistic multi-currency display layer.
 * All simulation calculations operate in integer base cents (100 cents = 1.00 USD base unit)
 * to eliminate floating-point drift. Display conversion applies realistic FX scaling
 * (e.g., $1,000 USD != ₹1,000 INR) without mutating underlying engine math.
 */

export type BaseCents = number;

export type CurrencyCode = "USD" | "INR" | "EUR" | "GBP" | "JPY";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  /** Display units per 1.00 base USD unit */
  ratePerUsd: number;
  decimals: 0 | 2;
  compactStyle: "WESTERN" | "INDIAN";
}

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = [
  "USD",
  "INR",
  "EUR",
  "GBP",
  "JPY",
] as const;

export const CURRENCY_CONFIGS: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: "USD",
    symbol: "$",
    name: "US Dollar",
    locale: "en-US",
    ratePerUsd: 1,
    decimals: 2,
    compactStyle: "WESTERN",
  },
  INR: {
    code: "INR",
    symbol: "₹",
    name: "Indian Rupee",
    locale: "en-IN",
    ratePerUsd: 84,
    decimals: 2,
    compactStyle: "INDIAN",
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    name: "Euro",
    locale: "en-US",
    ratePerUsd: 0.92,
    decimals: 2,
    compactStyle: "WESTERN",
  },
  GBP: {
    code: "GBP",
    symbol: "£",
    name: "British Pound",
    locale: "en-GB",
    ratePerUsd: 0.79,
    decimals: 2,
    compactStyle: "WESTERN",
  },
  JPY: {
    code: "JPY",
    symbol: "¥",
    name: "Japanese Yen",
    locale: "ja-JP",
    ratePerUsd: 154,
    decimals: 0,
    compactStyle: "WESTERN",
  },
};

export function isValidCurrencyCode(val: unknown): val is CurrencyCode {
  return typeof val === "string" && Object.hasOwn(CURRENCY_CONFIGS, val);
}

export function toBaseCents(amount: number): BaseCents {
  if (!Number.isFinite(amount)) {
    throw new RangeError("Monetary amount must be a finite number");
  }
  return Math.round(amount * 100);
}

export function fromBaseCents(cents: BaseCents): number {
  return cents / 100;
}

export function convertBaseCentsToDisplay(
  cents: BaseCents,
  currency: CurrencyCode = "USD"
): number {
  const cfg = CURRENCY_CONFIGS[currency] ?? CURRENCY_CONFIGS.USD;
  return fromBaseCents(cents) * cfg.ratePerUsd;
}

export function formatBaseMoney(
  cents: BaseCents,
  compact = false,
  currency: CurrencyCode = "USD"
): string {
  const cfg = CURRENCY_CONFIGS[currency] ?? CURRENCY_CONFIGS.USD;
  const raw = convertBaseCentsToDisplay(cents, cfg.code);
  const roundedCheck = cfg.decimals === 0 ? Math.round(raw) : Math.round(raw * 100) / 100;
  const sign = roundedCheck < 0 ? "-" : "";
  const abs = Math.abs(roundedCheck);

  if (compact) {
    if (cfg.compactStyle === "INDIAN") {
      if (abs >= 10_000_000) {
        return `${sign}${cfg.symbol}${(abs / 10_000_000).toFixed(2)}Cr`;
      }
      if (abs >= 100_000) {
        return `${sign}${cfg.symbol}${(abs / 100_000).toFixed(2)}L`;
      }
      if (abs >= 10_000) {
        return `${sign}${cfg.symbol}${(abs / 1_000).toFixed(1)}K`;
      }
    } else {
      if (abs >= 1_000_000_000) {
        return `${sign}${cfg.symbol}${(abs / 1_000_000_000).toFixed(2)}B`;
      }
      if (abs >= 1_000_000) {
        return `${sign}${cfg.symbol}${(abs / 1_000_000).toFixed(2)}M`;
      }
      if (abs >= 10_000) {
        return `${sign}${cfg.symbol}${(abs / 1_000).toFixed(1)}K`;
      }
    }
  }

  return `${sign}${cfg.symbol}${abs.toLocaleString(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

export function calcReturnPct(costBasisCents: BaseCents, currentValueCents: BaseCents): number {
  if (costBasisCents <= 0) return 0;
  return ((currentValueCents - costBasisCents) / costBasisCents) * 100;
}
