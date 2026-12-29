import { describe, expect, it } from "vitest";
import {
  buyShares,
  createInitialSimulation,
  sellShares,
  stepTradingDay,
} from "../index";

describe("Phase 3 & 5.1: Information Warfare, Headline Diversity & Deeper Loss Autopsy", () => {
  it("seeds deterministic Day-1 wire items across Filings, News, Social, and Forum", () => {
    const a = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });
    const b = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });

    expect(a.wireItems.length).toBeGreaterThanOrEqual(4);
    expect(a.wireItems).toEqual(b.wireItems);

    const channels = new Set(a.wireItems.map((w) => w.channel));
    expect(channels.has("FILING")).toBe(true);
    expect(channels.has("NEWS")).toBe(true);
    expect(channels.has("SOCIAL")).toBe(true);
    expect(channels.has("FORUM")).toBe(true);
  });

  it("generates diverse daily Info Warfare stories deterministically and respects cap", () => {
    let sim1 = createInitialSimulation({ seed: 9911, nowTimestampMs: 1_767_000_000_000 });
    let sim2 = createInitialSimulation({ seed: 9911, nowTimestampMs: 1_767_000_000_000 });

    const seenTruths = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const r1 = stepTradingDay(sim1);
      const r2 = stepTradingDay(sim2);
      sim1 = r1.state;
      sim2 = r2.state;
      for (const item of r1.newWireItems) {
        seenTruths.add(item.truth);
      }
    }

    expect(sim1.wireItems).toEqual(sim2.wireItems);
    expect(sim1.wireItems.length).toBeLessThanOrEqual(120);
    expect(seenTruths.has("PAID_PR")).toBe(true);
    expect(seenTruths.has("FAKE_RUMOR")).toBe(true);
    expect(seenTruths.has("FACTUAL")).toBe(true);
  });

  it("varies Paid PR and Social/Forum headline phrasing and avoids immediate ticker spam", () => {
    let sim = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });
    const paidPrHeadlines: string[] = [];
    const nonFactualItems: { day: number; ticker?: string; headline: string }[] = [];

    for (let i = 0; i < 160; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      for (const item of res.newWireItems) {
        if (item.truth === "PAID_PR") {
          paidPrHeadlines.push(item.headline);
        }
        if (item.truth !== "FACTUAL" && item.ticker) {
          nonFactualItems.push({ day: item.day, ticker: item.ticker, headline: item.headline });
        }
      }
    }

    // Multiple distinct Paid PR templates must appear over 160 days
    expect(paidPrHeadlines.length).toBeGreaterThanOrEqual(6);
    const uniquePrefixes = new Set(paidPrHeadlines.map((h) => h.slice(0, 14)));
    expect(uniquePrefixes.size).toBeGreaterThanOrEqual(3);

    // No exact headline should repeat back-to-back
    for (let i = 1; i < nonFactualItems.length; i++) {
      expect(nonFactualItems[i].headline).not.toBe(nonFactualItems[i - 1].headline);
    }

    // At least 80% of consecutive targeted Info Warfare items should target different tickers
    let differentTickerCount = 0;
    for (let i = 1; i < nonFactualItems.length; i++) {
      if (nonFactualItems[i].ticker !== nonFactualItems[i - 1].ticker) {
        differentTickerCount++;
      }
    }
    expect(differentTickerCount / Math.max(1, nonFactualItems.length - 1)).toBeGreaterThanOrEqual(
      0.8
    );
  });

  it("surfaces Paid PR clues inside Loss Autopsy on realized loss, and NEVER on profitable exits", () => {
    const sim = createInitialSimulation({
      seed: 20261229,
      startingCashCents: 1_000_000,
      nowTimestampMs: 1_767_000_000_000,
    });

    // Day 1 has a seeded PAID_PR item for HYPR
    const hyprPr = sim.wireItems.find((w) => w.ticker === "HYPR" && w.truth === "PAID_PR");
    expect(hyprPr).toBeDefined();

    // 1. Buy HYPR on Day 1
    const buyRes = buyShares(sim, "HYPR", 10);
    expect(buyRes.ok).toBe(true);

    // 2. Simulate price drop -> sell at a loss -> MUST trigger Loss Autopsy with PAID_PR clue
    const droppedSim = {
      ...buyRes.state,
      currentDay: 5,
      companies: {
        ...buyRes.state.companies,
        HYPR: {
          ...buyRes.state.companies["HYPR"],
          priceCents: Math.max(100, Math.round(buyRes.state.companies["HYPR"].priceCents * 0.7)),
        },
      },
    };
    const lossSell = sellShares(droppedSim, "HYPR", 10);
    expect(lossSell.ok).toBe(true);
    expect(lossSell.autopsy).toBeDefined();
    expect(lossSell.autopsy?.infoWarfareClues.length).toBeGreaterThanOrEqual(1);
    expect(lossSell.autopsy?.infoWarfareClues[0].truth).toBe("PAID_PR");

    // 3. Simulate price gain -> sell at a profit -> MUST NEVER trigger Loss Autopsy
    const gainSim = {
      ...buyRes.state,
      currentDay: 5,
      companies: {
        ...buyRes.state.companies,
        HYPR: {
          ...buyRes.state.companies["HYPR"],
          priceCents: Math.round(buyRes.state.companies["HYPR"].priceCents * 1.4),
        },
      },
    };
    const profitSell = sellShares(gainSim, "HYPR", 10);
    expect(profitSell.ok).toBe(true);
    expect(profitSell.autopsy).toBeUndefined();
    expect(profitSell.state.portfolio.lossAutopsies.length).toBe(0);
  });
});
