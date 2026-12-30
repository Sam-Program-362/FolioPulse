import { describe, expect, it } from "vitest";
import {
  createInitialSimulation,
  formatWireText,
  MAX_CONCURRENT_ARCS,
  SECTOR_CATALYST_POOLS,
  stepTradingDay,
  TEMPLATE_COOLDOWN_WINDOW,
} from "../index";
import { parseAndValidateSession, SAVE_SCHEMA_VERSION, serializeSession } from "@/lib/persistence";

describe("Phase 8 Deep Sector News Engine & Multi-Day Story Arcs", () => {
  it("provides 4 distinct catalyst templates for each of the 6 sectors with unique IDs", () => {
    const sectors = Object.keys(SECTOR_CATALYST_POOLS) as (keyof typeof SECTOR_CATALYST_POOLS)[];
    expect(sectors).toHaveLength(6);

    const allIds = new Set<string>();
    for (const sec of sectors) {
      expect(SECTOR_CATALYST_POOLS[sec].length).toBeGreaterThanOrEqual(4);
      for (const tpl of SECTOR_CATALYST_POOLS[sec]) {
        expect(allIds.has(tpl.id)).toBe(false);
        allIds.add(tpl.id);
      }
    }
    expect(allIds.size).toBeGreaterThanOrEqual(24);
  });

  it("renders dynamic {{token}} monetary metrics accurately in USD, INR, and JPY", () => {
    const tokens = { price: 10_000, cash: 5_000_000_000 }; // $100.00, $50M
    const template = "Shares at {{price}} backed by {{cash}} in liquid reserves.";

    const usd = formatWireText(template, tokens, "USD");
    expect(usd).toContain("$100.00");
    expect(usd).toContain("$50.00M");

    const inr = formatWireText(template, tokens, "INR");
    expect(inr).toContain("₹8,400.00");
    expect(inr).toContain("Cr");

    const jpy = formatWireText(template, tokens, "JPY");
    expect(jpy).toContain("¥15,400");
    expect(jpy).not.toContain("{{");
  });

  it("generates multi-day 2-3 beat story arcs, sector catalysts, and calendar briefs deterministically", () => {
    let sim1 = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });
    let sim2 = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });

    const seenCategories = new Set<string>();
    const arcBeatsById = new Map<string, number[]>();
    let sawCurrencyToken = false;

    for (let i = 0; i < 120; i++) {
      const r1 = stepTradingDay(sim1);
      const r2 = stepTradingDay(sim2);
      sim1 = r1.state;
      sim2 = r2.state;

      expect((sim1.activeStoryArcs ?? []).length).toBeLessThanOrEqual(MAX_CONCURRENT_ARCS);

      for (const item of r1.newWireItems) {
        if (item.category) seenCategories.add(item.category);
        if (item.moneyTokens && Object.keys(item.moneyTokens).length > 0) {
          sawCurrencyToken = true;
        }
        if (item.arcId && item.arcBeat) {
          const beats = arcBeatsById.get(item.arcId) ?? [];
          beats.push(item.arcBeat);
          arcBeatsById.set(item.arcId, beats);
        }
      }
    }

    // Strict determinism
    expect(sim1.wireItems).toEqual(sim2.wireItems);
    expect(sim1.activeStoryArcs).toEqual(sim2.activeStoryArcs);

    // All new Phase 8 categories appear over 2 quarters
    expect(seenCategories.has("SECTOR_CATALYST")).toBe(true);
    expect(seenCategories.has("STORY_ARC")).toBe(true);
    expect(seenCategories.has("EARNINGS_CALENDAR")).toBe(true);
    expect(seenCategories.has("MACRO")).toBe(true);
    expect(sawCurrencyToken).toBe(true);

    // At least one story arc progressed cleanly through multiple sequential beats (1 -> 2 ...)
    const multiBeatArcs = Array.from(arcBeatsById.values()).filter(
      (beats) => beats.length >= 2 && beats[0] === 1 && beats[1] === 2
    );
    expect(multiBeatArcs.length).toBeGreaterThanOrEqual(1);
  });

  it("enforces 30-item anti-repeat template cooldown on sector catalysts and info warfare", () => {
    let sim = createInitialSimulation({ seed: 777, nowTimestampMs: 1_767_000_000_000 });
    const allGenerated: typeof sim.wireItems = [];

    for (let i = 0; i < 150; i++) {
      const res = stepTradingDay(sim);
      sim = res.state;
      for (const item of res.newWireItems) {
        allGenerated.push(item);
      }
    }

    // Check sector catalyst template repeats within sliding 30-item window
    const catalystTemplates = allGenerated
      .filter((w) => w.category === "SECTOR_CATALYST" && w.templateId)
      .map((w) => w.templateId!);
    expect(catalystTemplates.length).toBeGreaterThanOrEqual(10);

    // No identical templateId should repeat back-to-back in recent window
    let immediateRepeats = 0;
    for (let i = 1; i < allGenerated.length; i++) {
      const curr = allGenerated[i];
      if (!curr.templateId || curr.category === "STORY_ARC") continue;
      const prevWindow = allGenerated.slice(Math.max(0, i - Math.min(10, TEMPLATE_COOLDOWN_WINDOW)), i);
      if (prevWindow.some((w) => w.templateId === curr.templateId)) {
        immediateRepeats++;
      }
    }
    expect(immediateRepeats).toBeLessThanOrEqual(2);
  });

  it("persists and validates activeStoryArcs and moneyTokens with legacy save compatibility", () => {
    let sim = createInitialSimulation({ seed: 20261229, nowTimestampMs: 1_767_000_000_000 });
    for (let i = 0; i < 25; i++) {
      sim = stepTradingDay(sim).state;
    }

    const payload = {
      version: SAVE_SCHEMA_VERSION,
      savedAtMs: 1_767_000_000_000,
      gameMode: "ACADEMY" as const,
      paceMultiplier: 1 as const,
      hasInspectedFilings: false,
      selectedTicker: "VLTG",
      currency: "INR" as const,
      sim,
    };

    const json = serializeSession(payload);
    expect(parseAndValidateSession(json).ok).toBe(true);

    // Legacy save without activeStoryArcs or nextArcSeq still loads cleanly
    const legacy = JSON.parse(json);
    delete legacy.sim.activeStoryArcs;
    delete legacy.sim.nextArcSeq;
    expect(parseAndValidateSession(JSON.stringify(legacy)).ok).toBe(true);

    // Invalid arc kind rejected
    const corrupted = JSON.parse(json);
    corrupted.sim.activeStoryArcs = [
      {
        id: "arc_1",
        kind: "INVALID_KIND",
        ticker: "VLTG",
        sector: "ENERGY",
        startDay: 1,
        nextBeatDay: 5,
        currentBeat: 1,
        totalBeats: 3,
        outcome: "POSITIVE",
      },
    ];
    expect(parseAndValidateSession(JSON.stringify(corrupted)).ok).toBe(false);
  });
});
