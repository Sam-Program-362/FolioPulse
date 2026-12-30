import { describe, expect, it } from "vitest";
import {
  buyShares,
  calcDividendTaxCents,
  calcMaxAffordableShares,
  calcTransactionLevyCents,
  createInitialSimulation,
  createTaxConfigForCurrency,
  estimateSellOrder,
  getPortfolioSummary,
  LONG_TERM_HOLD_DAYS,
  sellShares,
  stepTradingDay,
  toBaseCents,
} from "../index";
import { parseAndValidateSession, SAVE_SCHEMA_VERSION, serializeSession } from "@/lib/persistence";

describe("Phase 7 realistic stock taxes & trade friction engine", () => {
  it("applies 0.10% transaction levy on buys and computes exact max affordable shares", () => {
    const cfg = createTaxConfigForCurrency("USD", true);
    // $1,000 gross -> $1.00 (100 cents) levy
    expect(calcTransactionLevyCents(100_000, cfg)).toBe(100);

    // $1,000 cash at $100/share: 10 shares gross = $1,000 + $1 levy = $1,001 -> max affordable is 9
    expect(calcMaxAffordableShares(100_000, 10_000, cfg)).toBe(9);
    // $1,001 cash at $100/share: 10 shares gross = $1,000 + $1 levy = $1,001 -> max affordable is 10
    expect(calcMaxAffordableShares(100_100, 10_000, cfg)).toBe(10);

    let sim = createInitialSimulation({
      seed: 19,
      startingCashCents: 100_000, // $1,000.00
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 10_000 }, // $100.00
      },
    };

    // Buying 10 shares fails because $1,000 + $1 levy > $1,000
    const blocked = buyShares(sim, "VLTG", 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("levy");

    // Buying 9 shares succeeds: $900 gross + $0.90 levy = $900.90 cash out
    const okBuy = buyShares(sim, "VLTG", 9);
    expect(okBuy.ok).toBe(true);
    expect(okBuy.transaction?.feeCents).toBe(90);
    expect(okBuy.state.portfolio.cashCents).toBe(100_000 - 90_090);
    expect(okBuy.state.portfolio.totalTaxesPaidCents).toBe(90);
    expect(okBuy.state.portfolio.positions.VLTG.totalInvestedCents).toBe(90_000);
  });

  it("applies STCG (< 240 days) vs LTCG (>= 240 days) accurately across holding-period boundary", () => {
    let sim = createInitialSimulation({
      seed: 44,
      startingCashCents: toBaseCents(20_000),
      taxConfig: createTaxConfigForCurrency("USD", true), // 24% STCG, 15% LTCG, 0.10% levy
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 10_000 }, // $100
      },
    };
    sim = buyShares(sim, "STRX", 10).state; // entryDay = 1, invested = $1,000 (100,000 cents)

    // Price rises to $200 -> $1,000 realized profit
    const simAtDay240 = {
      ...sim,
      currentDay: 1 + LONG_TERM_HOLD_DAYS - 1, // held 239 days -> STCG
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 20_000 },
      },
    };
    const stcgSell = sellShares(simAtDay240, "STRX", 10);
    expect(stcgSell.ok).toBe(true);
    expect(stcgSell.transaction?.taxTerm).toBe("STCG");
    expect(stcgSell.transaction?.taxCents).toBe(24_000); // 24% of $1,000
    expect(stcgSell.transaction?.feeCents).toBe(200); // 0.10% of $2,000
    expect(stcgSell.autopsy).toBeUndefined(); // Profit never triggers Loss Autopsy

    // Held exactly 240 days -> LTCG (15%)
    const simAtDay241 = {
      ...sim,
      currentDay: 1 + LONG_TERM_HOLD_DAYS, // held 240 days -> LTCG
      companies: {
        ...sim.companies,
        STRX: { ...sim.companies.STRX, priceCents: 20_000 },
      },
    };
    const ltcgSell = sellShares(simAtDay241, "STRX", 10);
    expect(ltcgSell.ok).toBe(true);
    expect(ltcgSell.transaction?.taxTerm).toBe("LTCG");
    expect(ltcgSell.transaction?.taxCents).toBe(15_000); // 15% of $1,000
    expect(ltcgSell.transaction?.feeCents).toBe(200);
    expect(ltcgSell.state.portfolio.cashCents - stcgSell.state.portfolio.cashCents).toBe(9_000);
  });

  it("accumulates Tax-Loss Carryforward on realized losses and offsets future capital gains", () => {
    let sim = createInitialSimulation({
      seed: 101,
      startingCashCents: toBaseCents(20_000),
      taxConfig: createTaxConfigForCurrency("INR", true), // 20% STCG, 12.5% LTCG
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        HYPR: { ...sim.companies.HYPR, priceCents: 10_000 },
        VLTG: { ...sim.companies.VLTG, priceCents: 10_000 },
      },
    };

    // Buy HYPR & VLTG
    sim = buyShares(sim, "HYPR", 10).state;
    sim = buyShares(sim, "VLTG", 10).state;

    // Sell HYPR at a $400 loss (40,000 cents) -> earns 40,000 cents loss credit + Loss Autopsy
    sim = {
      ...sim,
      currentDay: 20,
      companies: {
        ...sim.companies,
        HYPR: { ...sim.companies.HYPR, priceCents: 6_000 },
      },
    };
    const lossSell = sellShares(sim, "HYPR", 10);
    expect(lossSell.ok).toBe(true);
    expect(lossSell.autopsy).toBeDefined();
    expect(lossSell.transaction?.taxCents).toBeUndefined();
    expect(lossSell.state.portfolio.taxLossCarryforwardCents).toBe(40_000);

    // Sell VLTG at a $1,000 gain (100,000 cents) -> $400 offset, taxable gain = $600 -> 20% INR STCG = $120 (12,000 cents)
    const sim2 = {
      ...lossSell.state,
      currentDay: 30,
      companies: {
        ...lossSell.state.companies,
        VLTG: { ...lossSell.state.companies.VLTG, priceCents: 20_000 },
      },
    };
    const gainSell = sellShares(sim2, "VLTG", 10);
    expect(gainSell.ok).toBe(true);
    expect(gainSell.transaction?.lossOffsetUsedCents).toBe(40_000);
    expect(gainSell.transaction?.taxCents).toBe(12_000); // 20% of 60,000
    expect(gainSell.state.portfolio.taxLossCarryforwardCents).toBe(0);

    const summary = getPortfolioSummary(gainSell.state);
    expect(summary.taxLossCarryforwardCents).toBe(0);
    expect(summary.totalTaxesPaidCents).toBeGreaterThan(12_000);
  });

  it("withholds dividend tax on quarterly dividend payouts", () => {
    const usdCfg = createTaxConfigForCurrency("USD", true);
    const inrCfg = createTaxConfigForCurrency("INR", true);
    expect(calcDividendTaxCents(10_000, usdCfg)).toBe(1_500); // 15%
    expect(calcDividendTaxCents(10_000, inrCfg)).toBe(1_000); // 10%

    let sim = createInitialSimulation({
      seed: 88,
      startingCashCents: toBaseCents(20_000),
      taxConfig: usdCfg,
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = buyShares(sim, "TRST", 25).state;

    let sawDividendTax = false;
    for (let i = 0; i < 65; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      const divTx = sim.portfolio.transactions.find(
        (tx) => tx.type === "DIVIDEND" && (tx.taxCents ?? 0) > 0
      );
      if (divTx) {
        sawDividendTax = true;
        break;
      }
    }
    expect(sawDividendTax).toBe(true);
  });

  it("charges zero levies and zero taxes when realistic taxes are disabled", () => {
    let sim = createInitialSimulation({
      seed: 7,
      startingCashCents: toBaseCents(10_000),
      taxConfig: { enabled: false },
      nowTimestampMs: 1_700_000_000_000,
    });
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        VLTG: { ...sim.companies.VLTG, priceCents: 10_000 },
      },
    };
    const b = buyShares(sim, "VLTG", 10);
    expect(b.ok).toBe(true);
    expect(b.transaction?.feeCents).toBeUndefined();
    expect(b.state.portfolio.cashCents).toBe(toBaseCents(9_000));

    const moved = {
      ...b.state,
      currentDay: 15,
      companies: {
        ...b.state.companies,
        VLTG: { ...b.state.companies.VLTG, priceCents: 15_000 },
      },
    };
    const s = sellShares(moved, "VLTG", 10);
    expect(s.ok).toBe(true);
    expect(s.transaction?.feeCents).toBeUndefined();
    expect(s.transaction?.taxCents).toBeUndefined();
    expect(s.state.portfolio.totalTaxesPaidCents).toBe(0);
    expect(s.state.portfolio.cashCents).toBe(toBaseCents(10_500));
  });

  it("computes holding-period daysUntilLongTerm accurately in estimateSellOrder", () => {
    const sim = createInitialSimulation({
      seed: 21,
      startingCashCents: toBaseCents(10_000),
      nowTimestampMs: 1_700_000_000_000,
    });
    const est = estimateSellOrder({
      priceCents: 12_000,
      shares: 10,
      position: {
        ticker: "VLTG",
        shares: 10,
        avgCostBasisCents: 10_000,
        totalInvestedCents: 100_000,
        realizedPnlCents: 0,
        dividendsReceivedCents: 0,
        entryRedFlags: [],
        entryDay: 10,
      },
      currentDay: 50,
      taxLossCarryforwardCents: 0,
      taxConfig: sim.taxConfig,
    });
    expect(est.holdDays).toBe(40);
    expect(est.daysUntilLongTerm).toBe(200);
    expect(est.taxTerm).toBe("STCG");
  });

  it("validates taxConfig & legacy saves without taxConfig cleanly in persistence", () => {
    const sim = createInitialSimulation({
      seed: 33,
      nowTimestampMs: 1_700_000_000_000,
    });
    const payload = {
      version: SAVE_SCHEMA_VERSION,
      savedAtMs: 1_700_000_000_000,
      gameMode: "ACADEMY" as const,
      paceMultiplier: 1 as const,
      hasInspectedFilings: false,
      selectedTicker: "VLTG",
      currency: "INR" as const,
      sim,
    };

    // Valid current save
    expect(parseAndValidateSession(serializeSession(payload)).ok).toBe(true);

    // Legacy v1 save without taxConfig or portfolio tax accumulators
    const legacyObj = JSON.parse(serializeSession(payload));
    delete legacyObj.sim.taxConfig;
    delete legacyObj.sim.portfolio.totalTaxesPaidCents;
    delete legacyObj.sim.portfolio.taxLossCarryforwardCents;
    expect(parseAndValidateSession(JSON.stringify(legacyObj)).ok).toBe(true);

    // Corrupted taxConfig rejected
    const badObj = JSON.parse(serializeSession(payload));
    badObj.sim.taxConfig.stcgRateBps = 99_999;
    expect(parseAndValidateSession(JSON.stringify(badObj)).ok).toBe(false);
  });
});
