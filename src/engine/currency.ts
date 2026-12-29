/**
 * Internal base-unit monetary math.
 * All simulation calculations operate in integer base cents (100 cents = 1.00 base unit)
 * to eliminate floating-point drift and enable clean multi-currency display scaling later.
 */

export type BaseCents = number;

export function toBaseCents(amount: number): BaseCents {
  if (!Number.isFinite(amount)) {
    throw new RangeError("Monetary amount must be a finite number");
  }
  return Math.round(amount * 100);
}

export function fromBaseCents(cents: BaseCents): number {
  return cents / 100;
}

export function formatBaseMoney(cents: BaseCents, compact = false): string {
  const value = fromBaseCents(cents);
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (compact && abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (compact && abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (compact && abs >= 10_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }

  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calcReturnPct(costBasisCents: BaseCents, currentValueCents: BaseCents): number {
  if (costBasisCents <= 0) return 0;
  return ((currentValueCents - costBasisCents) / costBasisCents) * 100;
}
