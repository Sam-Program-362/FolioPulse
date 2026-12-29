import { describe, expect, it } from "vitest";
import {
  createInitialSimulation,
  nextInt,
  nextNormal,
  nextUniform,
  normalizeSeed,
  stepTradingDay,
  toBaseCents,
} from "../index";

describe("PRNG determinism & 24-company universe", () => {
  it("normalizes zero and negative seeds safely", () => {
    expect(normalizeSeed(0)).toBeGreaterThan(0);
    expect(normalizeSeed(-42)).toBe(42);
  });

  it("produces deterministic uniform, integer, and bounded normal sequences", () => {
    let s1 = normalizeSeed(12345);
    let s2 = normalizeSeed(12345);
    for (let i = 0; i < 50; i++) {
      const a = nextUniform(s1);
      const b = nextUniform(s2);
      expect(a.value).toBe(b.value);
      expect(a.value).toBeGreaterThanOrEqual(0);
      expect(a.value).toBeLessThan(1);
      s1 = a.nextState;
      s2 = b.nextState;
    }

    let sn = normalizeSeed(999);
    for (let i = 0; i < 100; i++) {
      const r = nextNormal(sn);
      expect(r.value).toBeGreaterThanOrEqual(-3.5);
      expect(r.value).toBeLessThanOrEqual(3.5);
      expect(Number.isFinite(r.value)).toBe(true);
      sn = r.nextState;
    }

    let si = normalizeSeed(77);
    for (let i = 0; i < 50; i++) {
      const r = nextInt(si, 10, 20);
      expect(r.value).toBeGreaterThanOrEqual(10);
      expect(r.value).toBeLessThanOrEqual(20);
      si = r.nextState;
    }
  });

  it("initializes exactly 24 companies evenly distributed across 6 sectors", () => {
    const sim = createInitialSimulation({ seed: 42, nowTimestampMs: 1_700_000_000_000 });
    expect(sim.companyOrder).toHaveLength(24);
    expect(Object.keys(sim.companies)).toHaveLength(24);

    const sectorCounts: Record<string, number> = {};
    for (const ticker of sim.companyOrder) {
      const co = sim.companies[ticker];
      sectorCounts[co.sector] = (sectorCounts[co.sector] ?? 0) + 1;
      expect(co.status).toBe("ACTIVE");
      expect(co.priceCents).toBeGreaterThanOrEqual(100);
      expect(co.intrinsicValueCents).toBeGreaterThanOrEqual(50);
      expect(co.quarterlyReports).toHaveLength(4);
      expect(co.priceHistory).toHaveLength(30);
    }

    expect(Object.keys(sectorCounts)).toHaveLength(6);
    for (const count of Object.values(sectorCounts)) {
      expect(count).toBe(4);
    }
  });

  it("randomizes starting capital within $8,000-$15,000 when omitted and honors explicit cash", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 25; seed++) {
      const sim = createInitialSimulation({ seed, nowTimestampMs: 1_700_000_000_000 });
      expect(sim.portfolio.startingCashCents).toBeGreaterThanOrEqual(toBaseCents(8_000));
      expect(sim.portfolio.startingCashCents).toBeLessThanOrEqual(toBaseCents(15_000));
      expect(sim.portfolio.cashCents).toBe(sim.portfolio.startingCashCents);
      seen.add(sim.portfolio.startingCashCents);
    }
    expect(seen.size).toBeGreaterThan(3);

    const custom = createInitialSimulation({
      seed: 1,
      startingCashCents: toBaseCents(25_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    expect(custom.portfolio.startingCashCents).toBe(toBaseCents(25_000));
  });

  it("reproduces bit-identical market state over 240 trading days with the same seed", () => {
    let a = createInitialSimulation({ seed: 2026, nowTimestampMs: 1_700_000_000_000 });
    let b = createInitialSimulation({ seed: 2026, nowTimestampMs: 1_700_000_000_000 });
    for (let d = 0; d < 240; d++) {
      a = stepTradingDay(a).state;
      b = stepTradingDay(b).state;
    }
    expect(a.currentDay).toBe(241);
    expect(a.macroPhase).toBe(b.macroPhase);
    for (const ticker of a.companyOrder) {
      expect(a.companies[ticker].priceCents).toBe(b.companies[ticker].priceCents);
      expect(a.companies[ticker].intrinsicValueCents).toBe(b.companies[ticker].intrinsicValueCents);
      expect(a.companies[ticker].status).toBe(b.companies[ticker].status);
    }
  });

  it("flags hype traps and debt bombs with real fundamental red flags on Day 1", () => {
    const sim = createInitialSimulation({ seed: 101, nowTimestampMs: 1_700_000_000_000 });
    const hyprLatest = sim.companies.HYPR.quarterlyReports.at(-1)!;
    const mdvxLatest = sim.companies.MDVX.quarterlyReports.at(-1)!;
    const strxLatest = sim.companies.STRX.quarterlyReports.at(-1)!;

    expect(hyprLatest.redFlags).toContain("HYPE_DISCONNECT");
    expect(hyprLatest.redFlags).toContain("RISING_DEBT");
    expect(mdvxLatest.redFlags).toContain("RISING_DEBT");
    expect(mdvxLatest.redFlags).toContain("DECLINING_REVENUE");
    expect(strxLatest.redFlags).toHaveLength(0);
  });
});
