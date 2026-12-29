import { describe, expect, it } from "vitest";
import {
  buyShares,
  createInitialSimulation,
  sellShares,
  stepTradingDay,
} from "../index";
import {
  parseAndValidateSession,
  SAVE_SCHEMA_VERSION,
  serializeSession,
  type SavedSessionPayload,
} from "../../lib/persistence";
import type { WireItem } from "../types";

describe("Phase 5: Long-hold Loss Autopsy clue archiving", () => {
  it("preserves early Paid PR clues in Loss Autopsy even after wireItems rolls past its 120-item cap", () => {
    let sim = createInitialSimulation({ seed: 20260505 });
    const ticker = "VLTG";

    // Inject an early Paid PR wire item on day 1 before buying
    const earlyPrItem: WireItem = {
      id: "wire_early_pr_test",
      day: sim.currentDay,
      channel: "SOCIAL",
      sourceName: "FinTok Pulse",
      sourceHandle: "@fintokpulse",
      ticker,
      sector: sim.companies[ticker].sector,
      headline: `${ticker} is about to 10x after secret battery deal!`,
      body: "Sponsored hype thread claiming imminent breakout.",
      truth: "PAID_PR",
      sentimentImpulse: 0.25,
      hypeImpulse: 0.3,
    };

    sim = {
      ...sim,
      wireItems: [earlyPrItem, ...sim.wireItems],
    };

    const buyRes = buyShares(sim, ticker, 10);
    expect(buyRes.ok).toBe(true);
    sim = buyRes.state;
    expect(sim.portfolio.positions[ticker].encounteredWireClues?.length).toBeGreaterThanOrEqual(1);

    // Advance trading days until wireItems rolls past its 120-item cap and evicts earlyPrItem
    let steps = 0;
    while (
      sim.wireItems.some((w) => w.id === "wire_early_pr_test") &&
      steps < 600 &&
      sim.companies[ticker].status === "ACTIVE"
    ) {
      const step = stepTradingDay(sim);
      sim = step.state;
      steps += 1;
    }

    // Confirm the early day-1 wire item was evicted from the live rolling feed
    expect(sim.wireItems.some((w) => w.id === "wire_early_pr_test")).toBe(false);

    if (sim.companies[ticker].status === "BANKRUPT") {
      const autopsy = sim.portfolio.lossAutopsies.find((a) => a.ticker === ticker);
      expect(autopsy).toBeDefined();
      expect(
        autopsy?.infoWarfareClues.some((c) => c.headline === earlyPrItem.headline)
      ).toBe(true);
    } else {
      // Force a realized loss exit after the long hold
      const held = sim.portfolio.positions[ticker];
      sim = {
        ...sim,
        companies: {
          ...sim.companies,
          [ticker]: {
            ...sim.companies[ticker],
            priceCents: Math.max(50, Math.round(held.avgCostBasisCents * 0.6)),
          },
        },
      };
      const sellRes = sellShares(sim, ticker, held.shares);
      expect(sellRes.ok).toBe(true);
      expect(sellRes.autopsy).toBeDefined();
      expect(
        sellRes.autopsy?.infoWarfareClues.some(
          (c) => c.truth === "PAID_PR" && c.headline === earlyPrItem.headline
        )
      ).toBe(true);
    }
  });

  it("never creates a Loss Autopsy on a profitable long-hold exit even when clues were archived", () => {
    let sim = createInitialSimulation({ seed: 20260506 });
    const ticker = "VLTG";
    const prItem: WireItem = {
      id: "wire_profit_test",
      day: sim.currentDay,
      channel: "FORUM",
      sourceName: "StreetThread",
      sourceHandle: "r/streetthread",
      ticker,
      headline: "Unverified rumor on VLTG grid contract",
      body: "Rumor chatter.",
      truth: "FAKE_RUMOR",
      sentimentImpulse: 0.1,
      hypeImpulse: 0.15,
    };
    sim = { ...sim, wireItems: [prItem, ...sim.wireItems] };

    const buyRes = buyShares(sim, ticker, 5);
    expect(buyRes.ok).toBe(true);
    sim = buyRes.state;

    // Force a clear profit
    const held = sim.portfolio.positions[ticker];
    sim = {
      ...sim,
      companies: {
        ...sim.companies,
        [ticker]: {
          ...sim.companies[ticker],
          priceCents: held.avgCostBasisCents * 2,
        },
      },
    };
    const sellRes = sellShares(sim, ticker, held.shares);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.autopsy).toBeUndefined();
    expect(sellRes.state.portfolio.lossAutopsies.length).toBe(0);
  });
});

describe("Phase 5: Local-first persistence serialization & validation", () => {
  const makeValidPayload = (): SavedSessionPayload => ({
    version: SAVE_SCHEMA_VERSION,
    savedAtMs: 1_767_000_000_000,
    gameMode: "ACADEMY",
    paceMultiplier: 1,
    hasInspectedFilings: true,
    selectedTicker: "VLTG",
    sim: createInitialSimulation({ seed: 20260507 }),
  });

  it("round-trips a valid session cleanly", () => {
    const payload = makeValidPayload();
    const json = serializeSession(payload);
    const parsed = parseAndValidateSession(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.version).toBe(1);
      expect(parsed.data.gameMode).toBe("ACADEMY");
      expect(parsed.data.selectedTicker).toBe("VLTG");
      expect(parsed.data.sim.companyOrder.length).toBe(24);
    }
  });

  it("rejects prototype-polluting keys in imported JSON", () => {
    const payload = makeValidPayload();
    const poisoned = serializeSession(payload).replace(
      '"gameMode": "ACADEMY",',
      '"gameMode": "ACADEMY", "__proto__": { "polluted": true },'
    );
    const res = parseAndValidateSession(poisoned);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.toLowerCase()).toContain("prototype");
    }
  });

  it("rejects malformed JSON, unsupported versions, and negative cash", () => {
    expect(parseAndValidateSession("").ok).toBe(false);
    expect(parseAndValidateSession("{not json").ok).toBe(false);

    const badVer = makeValidPayload();
    const badVerJson = serializeSession(badVer).replace('"version": 1', '"version": 99');
    expect(parseAndValidateSession(badVerJson).ok).toBe(false);

    const negCash = makeValidPayload();
    negCash.sim.portfolio.cashCents = -500;
    expect(parseAndValidateSession(serializeSession(negCash)).ok).toBe(false);
  });

  it("falls back selectedTicker safely when unknown", () => {
    const payload = makeValidPayload();
    payload.selectedTicker = "DOES_NOT_EXIST";
    const parsed = parseAndValidateSession(serializeSession(payload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.selectedTicker).toBe(payload.sim.companyOrder[0]);
    }
  });

  it("rejects deeply nested payloads beyond safety depth limit", () => {
    let nested: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 16; i++) {
      nested = { child: nested };
    }
    const res = parseAndValidateSession(JSON.stringify(nested));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.toLowerCase()).toContain("depth");
    }
  });

  it("rejects crafted AFK epoch-0 timestamp DoS and corrupted positions", () => {
    const badClock = makeValidPayload();
    badClock.sim.clock.mode = "AFK_LIVING";
    badClock.sim.clock.maxOfflineDaysCap = null;
    badClock.sim.clock.lastActiveTimestampMs = 0;
    expect(parseAndValidateSession(serializeSession(badClock)).ok).toBe(false);

    const badPos = makeValidPayload();
    badPos.sim.portfolio.positions["VLTG"] = {
      ticker: "VLTG",
      shares: -5,
      avgCostBasisCents: 1000,
      totalInvestedCents: 5000,
      realizedPnlCents: 0,
      dividendsReceivedCents: 0,
      entryRedFlags: [],
      entryDay: 1,
    };
    expect(parseAndValidateSession(serializeSession(badPos)).ok).toBe(false);
  });

  it("persists valid currency codes, defaults legacy saves to USD, and rejects invalid codes", () => {
    const legacy = makeValidPayload();
    delete legacy.currency;
    const legacyRes = parseAndValidateSession(serializeSession(legacy));
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.data.currency).toBe("USD");
    }

    const inrPayload = makeValidPayload();
    inrPayload.currency = "INR";
    const inrRes = parseAndValidateSession(serializeSession(inrPayload));
    expect(inrRes.ok).toBe(true);
    if (inrRes.ok) {
      expect(inrRes.data.currency).toBe("INR");
    }

    const badCurJson = serializeSession(inrPayload).replace('"currency": "INR"', '"currency": "DOGE"');
    const badRes = parseAndValidateSession(badCurJson);
    expect(badRes.ok).toBe(false);
  });
});
