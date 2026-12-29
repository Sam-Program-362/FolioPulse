import { describe, expect, it } from "vitest";
import {
  calcReturnPct,
  convertBaseCentsToDisplay,
  CURRENCY_CONFIGS,
  formatBaseMoney,
  fromBaseCents,
  isValidCurrencyCode,
  SUPPORTED_CURRENCIES,
  toBaseCents,
} from "./currency";

describe("base currency integer math & multi-currency display layer", () => {
  it("converts decimal amounts cleanly to integer cents without float drift", () => {
    expect(toBaseCents(19.99)).toBe(1999);
    expect(toBaseCents(0.1 + 0.2)).toBe(30);
    expect(fromBaseCents(25450)).toBe(254.5);
  });

  it("throws on non-finite values", () => {
    expect(() => toBaseCents(Number.NaN)).toThrow(RangeError);
    expect(() => toBaseCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("formats standard and compact USD base currency figures", () => {
    expect(formatBaseMoney(1248500)).toBe("$12,485.00");
    expect(formatBaseMoney(-4250)).toBe("-$42.50");
    expect(formatBaseMoney(1_450_000_00, true)).toBe("$1.45M");
    expect(formatBaseMoney(2_300_000_000_00, true)).toBe("$2.30B");
  });

  it("scales realistically across INR, EUR, GBP, and JPY without 1:1 naive conversion", () => {
    // $1,000 USD base = 100_000 cents
    const thousandUsd = toBaseCents(1000);
    expect(convertBaseCentsToDisplay(thousandUsd, "INR")).toBe(84_000);
    expect(formatBaseMoney(thousandUsd, false, "INR")).toBe("₹84,000.00");
    expect(formatBaseMoney(toBaseCents(10_000), false, "INR")).toBe("₹8,40,000.00");
    expect(formatBaseMoney(toBaseCents(10_000), true, "INR")).toBe("₹8.40L");
    expect(formatBaseMoney(toBaseCents(1_000_000), true, "INR")).toBe("₹8.40Cr");

    expect(formatBaseMoney(thousandUsd, false, "EUR")).toBe("€920.00");
    expect(formatBaseMoney(thousandUsd, false, "GBP")).toBe("£790.00");
    // JPY has zero decimals
    expect(formatBaseMoney(thousandUsd, false, "JPY")).toBe("¥154,000");
    expect(formatBaseMoney(-500, false, "JPY")).toBe("-¥770");
  });

  it("validates supported currency codes safely", () => {
    expect(SUPPORTED_CURRENCIES).toEqual(["USD", "INR", "EUR", "GBP", "JPY"]);
    for (const code of SUPPORTED_CURRENCIES) {
      expect(isValidCurrencyCode(code)).toBe(true);
      expect(CURRENCY_CONFIGS[code].ratePerUsd).toBeGreaterThan(0);
    }
    expect(isValidCurrencyCode("BTC")).toBe(false);
    expect(isValidCurrencyCode("__proto__")).toBe(false);
    expect(isValidCurrencyCode(null)).toBe(false);
  });

  it("computes return percentages safely including zero cost basis", () => {
    expect(calcReturnPct(0, 5000)).toBe(0);
    expect(calcReturnPct(10000, 12500)).toBeCloseTo(25, 5);
    expect(calcReturnPct(10000, 8000)).toBeCloseTo(-20, 5);
  });
});
