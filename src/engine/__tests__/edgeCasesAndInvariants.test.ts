import { describe, expect, it } from "vitest";
import {
  applyAfkCatchUp,
  buyShares,
  calculateAfkDays,
  createInitialSimulation,
  getPortfolioSummary,
  sellShares,
  stepTradingDay,
  toBaseCents,
  TRADING_DAYS_PER_YEAR,
} from "../index";

describe("engine edge cases, immutability, dilution, and multi-seed invariants", () => {
  it("handles partial sells with exact cost basis retention and loss-only autopsy", () => {
    let sim = createInitialSimulation({
      seed: 17,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 5000 },
      },
    };
    sim = buyShares(sim, "VLTG", 10).state;

    // Price drops to $40; sell 4 shares -> -$40 realized loss, 6 shares left at $50 avg cost
    sim = {
      ...sim,
      currentDay: 15,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 4000 },
      },
    };
    const partial = sellShares(sim, "VLTG", 4);
    expect(partial.ok).toBe(true);
    expect(partial.transaction?.realizedPnlCents).toBe(-4000);
    expect(partial.autopsy?.cause).toBe("REALIZED_LOSS");
    expect(partial.state.portfolio.positions.VLTG.shares).toBe(6);
    expect(partial.state.portfolio.positions.VLTG.avgCostBasisCents).toBe(5000);
    expect(partial.state.portfolio.positions.VLTG.totalInvestedCents).toBe(30_000);
  });

  it("blocks buying and selling shares of a bankrupt company", () => {
    let sim = createInitialSimulation({
      seed: 5,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        MDVX: { ...sim.companies.MDVX, status: "BANKRUPT", priceCents: 0, bankruptDay: 50 },
      },
    };
    expect(buyShares(sim, "MDVX", 1).ok).toBe(false);
    expect(sellShares(sim, "MDVX", 1).ok).toBe(false);
  });

  it("preserves immutability of prior SimulationState across buys, sells, and day steps", () => {
    const initial = createInitialSimulation({
      seed: 29,
      startingCashCents: toBaseCents(15_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    const origCash = initial.portfolio.cashCents;
    const origDay = initial.currentDay;
    const origStrxPrice = initial.companies.STRX.priceCents;

    const afterBuy = buyShares(initial, "STRX", 5).state;
    const afterStep = stepTradingDay(afterBuy).state;
    sellShares(afterStep, "STRX", 2);

    expect(initial.portfolio.cashCents).toBe(origCash);
    expect(initial.currentDay).toBe(origDay);
    expect(initial.companies.STRX.priceCents).toBe(origStrxPrice);
    expect(Object.keys(initial.portfolio.positions)).toHaveLength(0);
  });

  it("handles negative clock skew safely in applyAfkCatchUp without corrupting day counter", () => {
    const startMs = 1_700_000_000_000;
    const sim = createInitialSimulation({
      seed: 64,
      clock: { mode: "AFK_LIVING" },
      nowTimestampMs: startMs,
    });
    const skewedPastMs = startMs - 3_600_000; // 1 hour earlier
    const { state, briefing } = applyAfkCatchUp(sim, skewedPastMs);
    expect(briefing.daysSimulated).toBe(0);
    expect(state.currentDay).toBe(1);
    expect(state.clock.lastActiveTimestampMs).toBe(startMs);
  });

  it("guards against NaN elapsedMs, Infinity starting cash, and prototype-key tickers", () => {
    const nanRes = calculateAfkDays(Number.NaN, {
      mode: "AFK_LIVING",
      speed: 1,
      secondsPerDay: 60,
      afkDaysPerRealHour: 2.5,
      maxOfflineDaysCap: 60,
      autoPauseOnMajorEvent: true,
      lastActiveTimestampMs: 0,
    });
    expect(nanRes.daysToSimulate).toBe(0);

    const sim = createInitialSimulation({
      seed: 42,
      startingCashCents: Number.POSITIVE_INFINITY,
      nowTimestampMs: 1_700_000_000_000,
    });
    expect(Number.isFinite(sim.portfolio.startingCashCents)).toBe(true);
    expect(buyShares(sim, "toString", 1).ok).toBe(false);
    expect(sellShares(sim, "constructor", 1).ok).toBe(false);
  });

  it("computes multi-sector allocation percentages summing accurately across holdings", () => {
    let sim = createInitialSimulation({
      seed: 10,
      startingCashCents: toBaseCents(100_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 10_000 }, // TECH
        VLTG: { ...sim.companies.VLTG, priceCents: 10_000 }, // ENERGY
        KRNL: { ...sim.companies.KRNL, priceCents: 10_000 }, // CONSUMER
      },
    };
    sim = buyShares(sim, "STRX", 2).state; // 50%
    sim = buyShares(sim, "VLTG", 1).state; // 25%
    sim = buyShares(sim, "KRNL", 1).state; // 25%

    const summary = getPortfolioSummary(sim);
    expect(summary.sectorAllocationPct.TECH).toBe(50);
    expect(summary.sectorAllocationPct.ENERGY).toBe(25);
    expect(summary.sectorAllocationPct.CONSUMER).toBe(25);
  });

  it("triggers share dilution red flags on cash-burning high-dilution firms over time", () => {
    let sim = createInitialSimulation({ seed: 123, nowTimestampMs: 1_700_000_000_000 });
    let sawDilution = false;
    for (let d = 0; d < TRADING_DAYS_PER_YEAR * 3; d++) {
      const step = stepTradingDay(sim);
      sim = step.state;
      if (step.earningsPublishedTickers.length > 0) {
        for (const ticker of step.earningsPublishedTickers) {
          const latest = sim.companies[ticker].quarterlyReports.at(-1);
          if (latest?.redFlags.includes("SHARE_DILUTION")) {
            sawDilution = true;
          }
        }
      }
    }
    expect(sawDilution).toBe(true);
  });

  it("maintains finite prices and valid net worth across 5 distinct seeds over 3 years", () => {
    for (const seed of [7, 42, 99, 256, 1337]) {
      let sim = createInitialSimulation({ seed, nowTimestampMs: 1_700_000_000_000 });
      for (let d = 0; d < TRADING_DAYS_PER_YEAR * 3; d++) {
        sim = stepTradingDay(sim).state;
      }
      const summary = getPortfolioSummary(sim);
      expect(Number.isFinite(summary.totalNetWorthCents)).toBe(true);
      expect(summary.cashCents).toBeGreaterThanOrEqual(0);
      for (const t of sim.companyOrder) {
        expect(Number.isFinite(sim.companies[t].priceCents)).toBe(true);
      }
    }
  });

  it("explains short-term volatility cleanly when selling a healthy stock at a quick loss", () => {
    let sim = createInitialSimulation({
      seed: 101,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 6000 },
      },
    };
    sim = buyShares(sim, "STRX", 5).state;
    sim = {
      ...sim,
      currentDay: 5,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 5400 },
      },
    };
    const sold = sellShares(sim, "STRX", 5);
    expect(sold.ok).toBe(true);
    expect(sold.autopsy).toBeDefined();
    expect(sold.autopsy?.summary.toLowerCase()).toContain("short-term");
  });
});
