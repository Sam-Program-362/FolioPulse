import { describe, expect, it } from "vitest";
import {
  applyAfkCatchUp,
  buyEtfShares,
  buyShares,
  cancelLimitOrder,
  createInitialSimulation,
  FPX_INITIAL_PRICE_CENTS,
  getPortfolioSummary,
  placeLimitOrder,
  resolveBenchmark,
  sellEtfShares,
  sellShares,
  setAutoDrip,
  setPositionThesis,
  stepTradingDay,
  toggleWatchlistTicker,
} from "../index";
import { parseAndValidateSession, SAVE_SCHEMA_VERSION, serializeSession } from "@/lib/persistence";

describe("Phase 9 — Real Investing Tools (FPX 24 ETF, GTC Limits, Thesis Notes, Watchlist, Auto-DRIP)", () => {
  it("tracks the equal-weighted FPX 24 index benchmark and computes portfolio alpha", () => {
    let sim = createInitialSimulation({ seed: 9001 });
    const initialBench = resolveBenchmark(sim);
    expect(initialBench.ticker).toBe("FPX24");
    expect(initialBench.priceCents).toBe(FPX_INITIAL_PRICE_CENTS);

    // Advance 15 trading days so prices diverge from day-1 baselines
    for (let i = 0; i < 15; i++) {
      sim = stepTradingDay(sim).state;
    }

    const updatedBench = resolveBenchmark(sim);
    expect(updatedBench.priceHistory.length).toBeGreaterThan(10);
    const summary = getPortfolioSummary(sim);
    const expectedBenchRet =
      ((updatedBench.priceCents - FPX_INITIAL_PRICE_CENTS) / FPX_INITIAL_PRICE_CENTS) * 100;
    expect(summary.benchmarkReturnPct).toBeCloseTo(expectedBenchRet, 4);
    expect(summary.alphaPct).toBeCloseTo(summary.totalReturnPct - summary.benchmarkReturnPct, 4);
  });

  it("supports buying and selling FPX24 ETF shares with realistic taxes & net worth integration", () => {
    const sim = createInitialSimulation({ seed: 9002 });
    const startCash = sim.portfolio.cashCents;

    const buyRes = buyEtfShares(sim, 10);
    expect(buyRes.ok).toBe(true);
    expect(buyRes.state.portfolio.etfPosition?.shares).toBe(10);
    expect(buyRes.state.portfolio.cashCents).toBeLessThan(startCash);
    expect(buyRes.state.portfolio.totalTaxesPaidCents).toBeGreaterThan(0);

    const summaryAfterBuy = getPortfolioSummary(buyRes.state);
    expect(summaryAfterBuy.etfValueCents).toBe(10 * FPX_INITIAL_PRICE_CENTS);
    expect(summaryAfterBuy.investedValueCents).toBe(summaryAfterBuy.etfValueCents);

    // Bump benchmark price +20% and sell 5 shares to verify realized P&L + capital gains tax
    const boosted = {
      ...buyRes.state,
      benchmark: {
        ...resolveBenchmark(buyRes.state),
        priceCents: Math.round(FPX_INITIAL_PRICE_CENTS * 1.2),
      },
    };
    const sellRes = sellEtfShares(boosted, 5);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.state.portfolio.etfPosition?.shares).toBe(5);
    expect(sellRes.transaction?.type).toBe("SELL");
    expect(sellRes.transaction?.ticker).toBe("FPX24");
    expect((sellRes.transaction?.realizedPnlCents ?? 0)).toBeGreaterThan(0);
    expect((sellRes.transaction?.taxCents ?? 0)).toBeGreaterThan(0);

    // Full exit clears etfPosition
    const exitRes = sellEtfShares(sellRes.state, 5);
    expect(exitRes.ok).toBe(true);
    expect(exitRes.state.portfolio.etfPosition).toBeNull();
  });

  it("places, cancels, and auto-executes GTC Limit Buy & Sell orders during active play and AFK catch-up", () => {
    const sim = createInitialSimulation({
      seed: 9003,
      clock: { mode: "AFK_LIVING", maxOfflineDaysCap: 60 },
      nowTimestampMs: 1_767_000_000_000,
    });
    const ticker = "VLTG";
    const price = sim.companies[ticker].priceCents;

    // 1. Place & cancel a limit order
    const placedCancel = placeLimitOrder(sim, {
      ticker,
      side: "BUY",
      shares: 3,
      limitPriceCents: Math.round(price * 0.8),
    });
    expect(placedCancel.ok).toBe(true);
    expect(placedCancel.state.portfolio.limitOrders).toHaveLength(1);

    const afterCancel = cancelLimitOrder(placedCancel.state, placedCancel.order!.id);
    expect(afterCancel.portfolio.limitOrders).toHaveLength(0);

    // 2. Place a generous GTC BUY limit above current price -> fills on next trading day
    const placedBuy = placeLimitOrder(sim, {
      ticker,
      side: "BUY",
      shares: 4,
      limitPriceCents: Math.round(price * 1.5),
    });
    expect(placedBuy.ok).toBe(true);

    const stepped = stepTradingDay(placedBuy.state);
    expect(stepped.limitOrdersFilledCount).toBe(1);
    expect(stepped.state.portfolio.positions[ticker]?.shares).toBe(4);
    expect(stepped.state.portfolio.limitOrders).toHaveLength(0);

    // 3. Place a GTC SELL limit below current price -> fills automatically during AFK catch-up
    const postPrice = stepped.state.companies[ticker].priceCents;
    const placedSell = placeLimitOrder(stepped.state, {
      ticker,
      side: "SELL",
      shares: 2,
      limitPriceCents: Math.max(5, Math.round(postPrice * 0.5)),
    });
    expect(placedSell.ok).toBe(true);

    const afkLater = applyAfkCatchUp(
      placedSell.state,
      placedSell.state.clock.lastActiveTimestampMs + 2 * 60 * 60 * 1000 // +2h -> 2 days
    );
    expect(afkLater.state.portfolio.positions[ticker]?.shares).toBe(2);
    expect(afkLater.state.portfolio.limitOrders).toHaveLength(0);
  });

  it("saves Investment Thesis Notes, preserves them on add-on buys, and surfaces them ONLY in Loss Autopsies", () => {
    let sim = createInitialSimulation({ seed: 9004 });
    const ticker = "VLTG";

    sim = buyShares(sim, ticker, 5).state;
    sim = setPositionThesis(sim, ticker, "Strong grid backlog and clean balance sheet.");
    expect(sim.portfolio.positions[ticker]?.thesisNote).toBe(
      "Strong grid backlog and clean balance sheet."
    );

    // Add-on buy preserves thesisNote
    sim = buyShares(sim, ticker, 2).state;
    expect(sim.portfolio.positions[ticker]?.thesisNote).toBe(
      "Strong grid backlog and clean balance sheet."
    );

    // Selling at a profit must NOT create a Loss Autopsy
    const profitState = {
      ...sim,
      companies: {
        ...sim.companies,
        [ticker]: {
          ...sim.companies[ticker],
          priceCents: Math.round(sim.companies[ticker].priceCents * 1.3),
        },
      },
    };
    const afterProfitSell = sellShares(profitState, ticker, 2).state;
    expect(afterProfitSell.portfolio.lossAutopsies).toHaveLength(0);

    // Selling at a loss MUST create a Loss Autopsy carrying the user's thesisNote
    const lossState = {
      ...afterProfitSell,
      companies: {
        ...afterProfitSell.companies,
        [ticker]: {
          ...afterProfitSell.companies[ticker],
          priceCents: Math.round(sim.companies[ticker].priceCents * 0.6),
        },
      },
    };
    const afterLossSell = sellShares(lossState, ticker, 5).state;
    expect(afterLossSell.portfolio.lossAutopsies).toHaveLength(1);
    expect(afterLossSell.portfolio.lossAutopsies[0].thesisNote).toBe(
      "Strong grid backlog and clean balance sheet."
    );
  });

  it("pins and unpins tickers in the watchlist", () => {
    let sim = createInitialSimulation({ seed: 9005 });
    expect(sim.watchlist).toEqual([]);

    sim = toggleWatchlistTicker(sim, "VLTG");
    sim = toggleWatchlistTicker(sim, "STRX");
    expect(sim.watchlist).toEqual(["VLTG", "STRX"]);

    sim = toggleWatchlistTicker(sim, "VLTG");
    expect(sim.watchlist).toEqual(["STRX"]);

    // Unknown ticker is safely ignored
    const unchanged = toggleWatchlistTicker(sim, "NOPE");
    expect(unchanged.watchlist).toEqual(["STRX"]);
  });

  it("reinvests quarterly dividends into whole shares when Auto-DRIP is enabled (0% levy + leftover cash)", () => {
    let sim = createInitialSimulation({ seed: 9006, startingCashCents: 200_000_000 });
    const divTicker = "TRST";

    // Buy a large stake so quarterly net dividend easily exceeds 1 share price
    const bought = buyShares(sim, divTicker!, 1_000);
    expect(bought.ok).toBe(true);
    sim = setAutoDrip(bought.state, true);
    expect(sim.portfolio.autoDrip).toBe(true);

    const sharesBefore = sim.portfolio.positions[divTicker!]!.shares;
    // Step to quarter end (day 60)
    for (let i = 0; i < 90; i++) {
      sim = stepTradingDay(sim).state;
    }

    const dripTx = sim.portfolio.transactions.find(
      (tx) => tx.type === "DIVIDEND" && tx.ticker === divTicker && (tx.dripShares ?? 0) > 0
    );
    expect(dripTx).toBeDefined();
    expect(sim.portfolio.positions[divTicker!]!.shares).toBeGreaterThan(sharesBefore);
  });

  it("round-trips Phase 9 state through persistence validation and accepts legacy saves without Phase 9 fields", () => {
    let sim = createInitialSimulation({ seed: 9007 });
    sim = buyEtfShares(sim, 3).state;
    sim = buyShares(sim, "VLTG", 2).state;
    sim = setPositionThesis(sim, "VLTG", "Long-term grid modernization thesis");
    sim = placeLimitOrder(sim, {
      ticker: "VLTG",
      side: "BUY",
      shares: 4,
      limitPriceCents: 4_000,
    }).state;
    sim = toggleWatchlistTicker(sim, "VLTG");
    sim = setAutoDrip(sim, true);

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
      expect(parsed.data.sim.portfolio.etfPosition?.shares).toBe(3);
      expect(parsed.data.sim.portfolio.limitOrders).toHaveLength(1);
      expect(parsed.data.sim.portfolio.positions["VLTG"]?.thesisNote).toBe(
        "Long-term grid modernization thesis"
      );
      expect(parsed.data.sim.watchlist).toEqual(["VLTG"]);
      expect(parsed.data.sim.portfolio.autoDrip).toBe(true);
    }

    // Legacy save compatibility: strip Phase 9 optional fields
    const legacyObj = JSON.parse(serialized);
    delete legacyObj.sim.benchmark;
    delete legacyObj.sim.watchlist;
    delete legacyObj.sim.nextOrderSeq;
    delete legacyObj.sim.portfolio.etfPosition;
    delete legacyObj.sim.portfolio.limitOrders;
    delete legacyObj.sim.portfolio.autoDrip;
    const legacyParsed = parseAndValidateSession(JSON.stringify(legacyObj));
    expect(legacyParsed.ok).toBe(true);
  });
});
