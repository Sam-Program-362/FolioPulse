import { describe, expect, it } from "vitest";
import {
  applyAfkCatchUp,
  buyShares,
  calculateAfkDays,
  createInitialSimulation,
  getPortfolioSummary,
  sellShares,
  toBaseCents,
} from "../index";

describe("portfolio ledger, loss-only autopsies, and time engine", () => {
  it("executes buys and updates weighted average cost basis accurately", () => {
    let sim = createInitialSimulation({
      seed: 19,
      startingCashCents: toBaseCents(20_000),
      taxConfig: { enabled: false },
      nowTimestampMs: 1_700_000_000_000,
    });

    // Force deterministic prices for exact math verification
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 5000 }, // $50.00
      },
    };

    const buy1 = buyShares(sim, "VLTG", 10);
    expect(buy1.ok).toBe(true);
    sim = buy1.state;
    expect(sim.portfolio.cashCents).toBe(toBaseCents(19_500));
    expect(sim.portfolio.positions.VLTG.avgCostBasisCents).toBe(5000);

    // Price moves to $70.00, buy 10 more -> avg cost basis = $60.00
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 7000 },
      },
    };
    const buy2 = buyShares(sim, "VLTG", 10);
    expect(buy2.ok).toBe(true);
    sim = buy2.state;
    expect(sim.portfolio.positions.VLTG.shares).toBe(20);
    expect(sim.portfolio.positions.VLTG.avgCostBasisCents).toBe(6000);
    expect(sim.portfolio.positions.VLTG.totalInvestedCents).toBe(120_000);

    const summary = getPortfolioSummary(sim);
    expect(summary.investedValueCents).toBe(140_000);
    expect(summary.totalUnrealizedPnlCents).toBe(20_000);
    expect(summary.sectorAllocationPct.ENERGY).toBe(100);
  });

  it("rejects invalid quantities, unknown tickers, insufficient cash, and overselling", () => {
    const sim = createInitialSimulation({
      seed: 19,
      startingCashCents: toBaseCents(100),
      nowTimestampMs: 1_700_000_000_000,
    });
    expect(buyShares(sim, "VLTG", 0).ok).toBe(false);
    expect(buyShares(sim, "VLTG", 1.5).ok).toBe(false);
    expect(buyShares(sim, "FAKE", 1).ok).toBe(false);
    expect(buyShares(sim, "VLTG", 1000).ok).toBe(false);
    expect(sellShares(sim, "VLTG", 1).ok).toBe(false);
  });

  it("does NOT generate a Loss Autopsy when selling for a profit", () => {
    let sim = createInitialSimulation({
      seed: 44,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 4000 },
      },
    };
    sim = buyShares(sim, "STRX", 10).state;

    // Price rises to $55 -> profit of $150
    sim = {
      ...sim,
      currentDay: 35,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 5500 },
      },
    };
    const sold = sellShares(sim, "STRX", 10);
    expect(sold.ok).toBe(true);
    expect(sold.transaction?.realizedPnlCents).toBe(15_000);
    expect(sold.autopsy).toBeUndefined();
    expect(sold.state.portfolio.lossAutopsies).toHaveLength(0);
    expect(sold.state.portfolio.positions.STRX).toBeUndefined();
  });

  it("generates a detailed Loss Autopsy ONLY when selling at a realized loss", () => {
    let sim = createInitialSimulation({
      seed: 101,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        HYPR: { ...sim.companies.HYPR, priceCents: 10_000 },
      },
    };
    sim = buyShares(sim, "HYPR", 5).state;

    // Price crashes to $60 -> realized loss of -$200
    sim = {
      ...sim,
      currentDay: 25,
      companies: {
        ...sim.companies,
        HYPR: { ...sim.companies.HYPR, priceCents: 6_000 },
      },
    };
    const sold = sellShares(sim, "HYPR", 5);
    expect(sold.ok).toBe(true);
    expect(sold.transaction?.realizedPnlCents).toBe(-20_000);
    expect(sold.autopsy).toBeDefined();
    expect(sold.autopsy?.cause).toBe("REALIZED_LOSS");
    expect(sold.autopsy?.lossPct).toBeCloseTo(-40, 1);
    expect(sold.autopsy?.entryRedFlags).toContain("HYPE_DISCONNECT");
    expect(sold.autopsy?.summary).toContain("HYPR");
    expect(sold.state.portfolio.lossAutopsies).toHaveLength(1);
  });

  it("advances 0 days while AFK when clock mode is ACTIVE_ONLY", () => {
    const startMs = 1_700_000_000_000;
    const sim = createInitialSimulation({
      seed: 12,
      clock: { mode: "ACTIVE_ONLY" },
      nowTimestampMs: startMs,
    });
    const sevenDaysLaterMs = startMs + 7 * 24 * 60 * 60 * 1000;
    const { state, briefing } = applyAfkCatchUp(sim, sevenDaysLaterMs);
    expect(state.currentDay).toBe(1);
    expect(briefing.daysSimulated).toBe(0);
    expect(briefing.wasCapped).toBe(false);
    expect(state.clock.lastActiveTimestampMs).toBe(sevenDaysLaterMs);
  });

  it("caps long AFK absences safely in AFK_LIVING mode and produces a return briefing", () => {
    const startMs = 1_700_000_000_000;
    let sim = createInitialSimulation({
      seed: 88,
      startingCashCents: toBaseCents(20_000),
      clock: {
        mode: "AFK_LIVING",
        afkDaysPerRealHour: 2.5,
        maxOfflineDaysCap: 60,
      },
      nowTimestampMs: startMs,
    });
    sim = buyShares(sim, "TRST", 20).state;

    // Player leaves for 7 real days (would be 420 trading days uncapped!)
    const sevenDaysLaterMs = startMs + 7 * 24 * 60 * 60 * 1000;
    const { state, briefing } = applyAfkCatchUp(sim, sevenDaysLaterMs);

    expect(briefing.wasCapped).toBe(true);
    expect(briefing.capDaysApplied).toBe(60);
    expect(briefing.daysSimulated).toBe(60);
    expect(state.currentDay).toBe(61);
    expect(briefing.earningsReleasedCount).toBeGreaterThanOrEqual(20);
    expect(briefing.dividendsEarnedCents).toBeGreaterThan(0);
    expect(briefing.topGainer).not.toBeNull();
    expect(briefing.topLoser).not.toBeNull();
  });

  it("supports hardcore uncapped AFK mode when maxOfflineDaysCap is null", () => {
    const elapsedMs = 48 * 60 * 60 * 1000; // 48 real hours
    const res = calculateAfkDays(elapsedMs, {
      mode: "AFK_LIVING",
      speed: 1,
      secondsPerDay: 60,
      afkDaysPerRealHour: 2.5,
      maxOfflineDaysCap: null,
      autoPauseOnMajorEvent: true,
      lastActiveTimestampMs: 0,
    });
    expect(res.daysToSimulate).toBe(120);
    expect(res.wasCapped).toBe(false);
  });
});
