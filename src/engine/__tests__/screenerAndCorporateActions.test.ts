import { describe, expect, it } from "vitest";
import {
  applyStockSplit2For1,
  buyShares,
  calcAnnualDividendYieldPct,
  createInitialSimulation,
  evaluateQuarterlyCorporateActions,
  getNextEarningsCountdown,
  getScreenerMetricBadge,
  matchesScreenerPreset,
  placeLimitOrder,
  SPLIT_PRICE_THRESHOLD_CENTS,
  stepTradingDay,
} from "../index";
import { parseAndValidateSession, SAVE_SCHEMA_VERSION, serializeSession } from "@/lib/persistence";

describe("Phase 10 — Fundamental Screener, Corporate Actions & Earnings Countdown", () => {
  it("filters companies accurately across all fundamental screener presets and emits metric badges", () => {
    const sim = createInitialSimulation({ seed: 10001 });
    const allCompanies = sim.companyOrder.map((t) => sim.companies[t]);

    const lowDebt = allCompanies.filter((c) => matchesScreenerPreset(c, "LOW_DEBT"));
    expect(lowDebt.length).toBeGreaterThan(0);
    for (const c of lowDebt) {
      const latest = c.quarterlyReports[c.quarterlyReports.length - 1];
      expect(latest.debtToEquity).toBeLessThanOrEqual(0.6);
      expect(getScreenerMetricBadge(c, "LOW_DEBT")).toMatch(/^D\/E /);
    }

    const highGrowth = allCompanies.filter((c) => matchesScreenerPreset(c, "HIGH_GROWTH"));
    expect(highGrowth.length).toBeGreaterThan(0);
    for (const c of highGrowth) {
      const latest = c.quarterlyReports[c.quarterlyReports.length - 1];
      expect(latest.revenueGrowthYoYPct).toBeGreaterThanOrEqual(15);
      expect(getScreenerMetricBadge(c, "HIGH_GROWTH")).toMatch(/^Rev \+/);
    }

    const clean = allCompanies.filter((c) => matchesScreenerPreset(c, "CLEAN_FILING"));
    expect(clean.length).toBeGreaterThan(0);
    for (const c of clean) {
      const latest = c.quarterlyReports[c.quarterlyReports.length - 1];
      expect(latest.redFlags).toHaveLength(0);
      expect(getScreenerMetricBadge(c, "CLEAN_FILING")).toBe("Clean");
    }

    const divPayers = allCompanies.filter((c) => calcAnnualDividendYieldPct(c) > 0);
    expect(divPayers.length).toBeGreaterThan(0);
  });

  it("computes exact trading-day countdown to the next quarterly earnings & ex-dividend date", () => {
    expect(getNextEarningsCountdown(1)).toEqual({
      daysRemaining: 59,
      nextEarningsDay: 60,
      nextQuarterLabel: "Y1 Q1",
    });
    expect(getNextEarningsCountdown(59)).toEqual({
      daysRemaining: 1,
      nextEarningsDay: 60,
      nextQuarterLabel: "Y1 Q1",
    });
    expect(getNextEarningsCountdown(60)).toEqual({
      daysRemaining: 60,
      nextEarningsDay: 120,
      nextQuarterLabel: "Y1 Q2",
    });
  });

  it("executes a 2-for-1 stock split while preserving total position cost basis, limit order notional, and split-neutral index divisor", () => {
    let sim = createInitialSimulation({ seed: 10002 });
    const ticker = "STRX";
    // Set STRX price above split threshold ($300.00 = 30,000 cents)
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        [ticker]: {
          ...sim.companies[ticker],
          priceCents: 30_000,
          prevDayPriceCents: 29_600,
          intrinsicValueCents: 28_000,
        },
      },
    };
    sim = buyShares(sim, ticker, 5).state;
    sim = placeLimitOrder(sim, {
      ticker,
      side: "BUY",
      shares: 4,
      limitPriceCents: 28_000,
    }).state;

    const posBefore = sim.portfolio.positions[ticker]!;
    const splitRes = applyStockSplit2For1({
      company: sim.companies[ticker],
      position: posBefore,
      limitOrders: sim.portfolio.limitOrders ?? [],
      companyCount: sim.companyOrder.length,
    });

    expect(splitRes.company.priceCents).toBe(15_000);
    expect(splitRes.position?.shares).toBe(10);
    expect(splitRes.position?.totalInvestedCents).toBe(posBefore.totalInvestedCents);
    expect(splitRes.position?.avgCostBasisCents).toBe(Math.round(posBefore.totalInvestedCents / 10));
    expect(splitRes.limitOrders[0].shares).toBe(8);
    expect(splitRes.limitOrders[0].limitPriceCents).toBe(14_000);
    expect(splitRes.benchmarkBaseAdjustment).toBeCloseTo(15_000 / sim.companyOrder.length, 4);
  });

  it("evaluates quarterly Share Buybacks, Dividend Hikes/Cuts, and Stock Splits into corporateActions & Wire filings", () => {
    const sim = createInitialSimulation({ seed: 10003 });
    const ticker = "VLTG";
    const baseCo = sim.companies[ticker];
    const latest = baseCo.quarterlyReports[baseCo.quarterlyReports.length - 1];

    // Construct a cash-rich, low-debt, high-price company with a +25% dividend hike to verify all 3 triggers
    const prevReport = { ...latest, dividendPerShareCents: 40 };
    const nextReport = {
      ...latest,
      netProfitCents: 250_000_000_00,
      operatingCashFlowCents: 300_000_000_00,
      cashOnHandCents: 900_000_000_00,
      debtToEquity: 0.25,
      dividendPerShareCents: 50, // +25% hike
    };
    const boostedCo = {
      ...baseCo,
      priceCents: SPLIT_PRICE_THRESHOLD_CENTS + 5_000,
      hidden: { ...baseCo.hidden, managementIntegrity: 0.9 },
      quarterlyReports: [...baseCo.quarterlyReports.slice(0, -1), nextReport],
    };

    const res = evaluateQuarterlyCorporateActions({
      day: 60,
      company: boostedCo,
      prevReport,
      position: undefined,
      limitOrders: [],
      companyCount: sim.companyOrder.length,
      nextActionSeq: 1,
      nextWireSeq: 100,
    });

    const types = res.events.map((e) => e.type);
    expect(types).toContain("BUYBACK");
    expect(types).toContain("DIVIDEND_HIKE");
    expect(types).toContain("STOCK_SPLIT");
    expect(res.wireItems.length).toBe(3);
    expect(res.wireItems.every((w) => w.channel === "FILING" && w.truth === "FACTUAL")).toBe(true);
  });

  it("triggers organic corporate actions over 2 quarters and round-trips through persistence validation", () => {
    let sim = createInitialSimulation({ seed: 10004 });
    for (let i = 0; i < 120; i++) {
      sim = stepTradingDay(sim).state;
    }
    expect((sim.corporateActions ?? []).length).toBeGreaterThan(0);

    const serialized = serializeSession({
      version: SAVE_SCHEMA_VERSION,
      savedAtMs: 1_767_000_000_000,
      gameMode: "SANDBOX",
      paceMultiplier: 1,
      hasInspectedFilings: true,
      selectedTicker: "VLTG",
      currency: "USD",
      sim,
    });
    const parsed = parseAndValidateSession(serialized);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.sim.corporateActions?.length).toBe(sim.corporateActions?.length);
    }

    // Legacy save without corporateActions still loads cleanly
    const legacy = JSON.parse(serialized);
    delete legacy.sim.corporateActions;
    delete legacy.sim.nextCorporateActionSeq;
    expect(parseAndValidateSession(JSON.stringify(legacy)).ok).toBe(true);
  });
});
