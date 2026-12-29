import { describe, expect, it } from "vitest";
import {
  buyShares,
  createInitialSimulation,
  getCalendarDate,
  stepTradingDay,
  toBaseCents,
  TRADING_DAYS_PER_QUARTER,
  TRADING_DAYS_PER_YEAR,
} from "../index";

describe("market engine physics, earnings, dividends, and multi-year stability", () => {
  it("maps trading days cleanly to Year / Quarter / Day-of-Quarter", () => {
    expect(getCalendarDate(1)).toEqual({ year: 1, quarter: 1, dayOfQuarter: 1, weekOfYear: 1 });
    expect(getCalendarDate(60)).toEqual({ year: 1, quarter: 1, dayOfQuarter: 60, weekOfYear: 12 });
    expect(getCalendarDate(61)).toEqual({ year: 1, quarter: 2, dayOfQuarter: 1, weekOfYear: 13 });
    expect(getCalendarDate(241)).toEqual({ year: 2, quarter: 1, dayOfQuarter: 1, weekOfYear: 1 });
  });

  it("publishes quarterly earnings every 60 trading days", () => {
    let sim = createInitialSimulation({ seed: 55, nowTimestampMs: 1_700_000_000_000 });
    let publishedCount = 0;
    for (let i = 0; i < TRADING_DAYS_PER_QUARTER; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      if (sim.currentDay === TRADING_DAYS_PER_QUARTER) {
        publishedCount = res.earningsPublishedTickers.length;
      }
    }
    expect(publishedCount).toBe(24);
    expect(sim.companies.STRX.quarterlyReports).toHaveLength(5);
  });

  it("pays quarterly dividends directly into player cash for dividend anchors", () => {
    let sim = createInitialSimulation({
      seed: 88,
      startingCashCents: toBaseCents(50_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    const bought = buyShares(sim, "TRST", 50);
    expect(bought.ok).toBe(true);
    sim = bought.state;
    const cashAfterBuy = sim.portfolio.cashCents;

    let totalDivs = 0;
    for (let i = 0; i < TRADING_DAYS_PER_QUARTER; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      totalDivs += res.dividendsPaidCents;
    }

    expect(totalDivs).toBeGreaterThan(0);
    expect(sim.portfolio.cashCents).toBe(cashAfterBuy + totalDivs);
    expect(sim.portfolio.positions.TRST.dividendsReceivedCents).toBe(totalDivs);
    expect(sim.portfolio.transactions.some((tx) => tx.type === "DIVIDEND" && tx.ticker === "TRST")).toBe(
      true
    );
  });

  it("transitions through multiple macro economic phases over 3 years", () => {
    let sim = createInitialSimulation({ seed: 303, nowTimestampMs: 1_700_000_000_000 });
    const phasesSeen = new Set([sim.macroPhase]);
    for (let i = 0; i < TRADING_DAYS_PER_YEAR * 3; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      phasesSeen.add(sim.macroPhase);
    }
    expect(phasesSeen.size).toBeGreaterThanOrEqual(4);
  });

  it("remains mathematically stable (no NaN, Infinity, or overflow) over a 10-year stress test", () => {
    let sim = createInitialSimulation({ seed: 777, nowTimestampMs: 1_700_000_000_000 });
    for (let d = 0; d < TRADING_DAYS_PER_YEAR * 10; d++) {
      sim = stepTradingDay(sim).state;
    }
    expect(sim.currentDay).toBe(TRADING_DAYS_PER_YEAR * 10 + 1);

    let activeCount = 0;
    let bankruptCount = 0;
    for (const ticker of sim.companyOrder) {
      const co = sim.companies[ticker];
      expect(Number.isFinite(co.priceCents)).toBe(true);
      expect(Number.isFinite(co.intrinsicValueCents)).toBe(true);
      expect(Number.isFinite(co.sentimentScore)).toBe(true);
      expect(Number.isFinite(co.hypeScore)).toBe(true);
      expect(co.priceHistory.length).toBeLessThanOrEqual(260);
      expect(co.quarterlyReports.length).toBeLessThanOrEqual(12);

      if (co.status === "ACTIVE") {
        activeCount += 1;
        expect(co.priceCents).toBeGreaterThanOrEqual(5);
        expect(co.priceCents).toBeLessThanOrEqual(toBaseCents(50_000));
      } else {
        bankruptCount += 1;
        expect(co.priceCents).toBe(0);
        expect(co.bankruptDay).not.toBeNull();
      }
    }

    // Healthy economy: majority stay alive while fragile debt bombs can realistically fail
    expect(activeCount).toBeGreaterThanOrEqual(14);
    expect(bankruptCount).toBeGreaterThanOrEqual(1);
  });

  it("rewards fundamental research: compounders outperform debt bombs over 4 simulated years", () => {
    const compounderReturns: number[] = [];
    const debtBombReturns: number[] = [];

    for (const seed of [11, 22, 33]) {
      let sim = createInitialSimulation({ seed, nowTimestampMs: 1_700_000_000_000 });
      const initialPrices: Record<string, number> = {};
      for (const t of sim.companyOrder) {
        initialPrices[t] = sim.companies[t].priceCents;
      }

      for (let d = 0; d < TRADING_DAYS_PER_YEAR * 4; d++) {
        sim = stepTradingDay(sim).state;
      }

      for (const t of sim.companyOrder) {
        const co = sim.companies[t];
        const ret = (co.priceCents - initialPrices[t]) / initialPrices[t];
        if (co.archetype === "COMPOUNDER") compounderReturns.push(ret);
        if (co.archetype === "DEBT_BOMB") debtBombReturns.push(ret);
      }
    }

    const avgCompounder =
      compounderReturns.reduce((s, r) => s + r, 0) / compounderReturns.length;
    const avgDebtBomb =
      debtBombReturns.reduce((s, r) => s + r, 0) / debtBombReturns.length;

    expect(avgCompounder).toBeGreaterThan(0.15);
    expect(avgCompounder).toBeGreaterThan(avgDebtBomb + 0.3);
  });

  it("wipes out player position and generates a BANKRUPTCY loss autopsy when a held firm fails", () => {
    let sim = createInitialSimulation({
      seed: 777,
      startingCashCents: toBaseCents(100_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    // Buy all 3 debt bombs so at least one goes bankrupt within 5 years
    for (const ticker of ["CLRN", "MDVX", "CRED"]) {
      const res = buyShares(sim, ticker, 10);
      expect(res.ok).toBe(true);
      sim = res.state;
    }

    let triggeredBankruptcy = false;
    for (let d = 0; d < TRADING_DAYS_PER_YEAR * 5; d++) {
      const step = stepTradingDay(sim);
      sim = step.state;
      if (step.bankruptTickers.some((t) => ["CLRN", "MDVX", "CRED"].includes(t))) {
        triggeredBankruptcy = true;
        break;
      }
    }

    expect(triggeredBankruptcy).toBe(true);
    const bankruptcyAutopsy = sim.portfolio.lossAutopsies.find((a) => a.cause === "BANKRUPTCY");
    expect(bankruptcyAutopsy).toBeDefined();
    expect(bankruptcyAutopsy!.lossCents).toBeLessThan(0);
    expect(sim.portfolio.positions[bankruptcyAutopsy!.ticker]).toBeUndefined();
    expect(
      sim.portfolio.transactions.some(
        (tx) => tx.type === "BANKRUPTCY_WIPEOUT" && tx.ticker === bankruptcyAutopsy!.ticker
      )
    ).toBe(true);
  });
});
