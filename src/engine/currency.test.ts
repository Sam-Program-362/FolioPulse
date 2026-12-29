import { describe, expect, it } from "vitest";
import { calcReturnPct, formatBaseMoney, fromBaseCents, toBaseCents } from "./currency";

describe("base currency integer math", () => {
  it("converts decimal amounts cleanly to integer cents without float drift", () => {
    expect(toBaseCents(19.99)).toBe(1999);
    expect(toBaseCents(0.1 + 0.2)).toBe(30);
    expect(fromBaseCents(25450)).toBe(254.5);
  });

  it("throws on non-finite values", () => {
    expect(() => toBaseCents(Number.NaN)).toThrow(RangeError);
    expect(() => toBaseCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("formats standard and compact base currency figures", () => {
    expect(formatBaseMoney(1248500)).toBe("$12,485.00");
    expect(formatBaseMoney(-4250)).toBe("-$42.50");
    expect(formatBaseMoney(1_450_000_00, true)).toBe("$1.45M");
    expect(formatBaseMoney(2_300_000_000_00, true)).toBe("$2.30B");
  });

  it("computes return percentages safely including zero cost basis", () => {
    expect(calcReturnPct(0, 5000)).toBe(0);
    expect(calcReturnPct(10000, 12500)).toBeCloseTo(25, 5);
    expect(calcReturnPct(10000, 8000)).toBeCloseTo(-20, 5);
  });
});
