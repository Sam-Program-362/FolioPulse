import { describe, expect, it } from "vitest";
import {
  buyEtfShares,
  buyShares,
  createInitialSimulation,
  evaluateInvestorScorecard,
  MARKET_SCENARIOS,
  setPositionThesis,
  stepTradingDay,
} from "../index";
import {
  parseAndValidateSession,
  SAVE_SCHEMA_VERSION,
  serializeSession,
} from "../../lib/persistence";

describe("Phase 11: Curated Market Challenge Scenarios", () => {
  it("exposes all 4 curated scenarios and preserves STANDARD default", () => {
    expect(MARKET_SCENARIOS.map((s) => s.id)).toEqual([
      "STANDARD",
      "RECESSION_CRUNCH",
      "HYPE_BUBBLE",
      "DIVIDEND_RETIREMENT",
    ]);

    const sim = createInitialSimulation({ seed: 11111, nowTimestampMs: 1_767_000_000_000 });
    expect(sim.scenarioId).toBe("STANDARD");
    expect(sim.macroPhase).toBe("EXPANSION");
    expect(sim.interestRateBps).toBe(400);
    expect(sim.benchmark?.priceCents).toBe(10_000);
  });

  it("RECESSION_CRUNCH starts in RECESSION with 6.75% rate and discounted valuations", () => {
    const standard = createInitialSimulation({
      seed: 22222,
      scenarioId: "STANDARD",
      nowTimestampMs: 1_767_000_000_000,
    });
    const recession = createInitialSimulation({
      seed: 22222,
      scenarioId: "RECESSION_CRUNCH",
      nowTimestampMs: 1_767_000_000_000,
    });

    expect(recession.macroPhase).toBe("RECESSION");
    expect(recession.interestRateBps).toBe(675);
    expect(recession.benchmark?.priceCents).toBe(10_000);

    const stdAvg =
      standard.companyOrder.reduce((sum, t) => sum + standard.companies[t].priceCents, 0) /
      standard.companyOrder.length;
    const recAvg =
      recession.companyOrder.reduce((sum, t) => sum + recession.companies[t].priceCents, 0) /
      recession.companyOrder.length;
    expect(recAvg).toBeLessThan(stdAvg * 0.9);
  });

  it("HYPE_BUBBLE starts in BOOM with elevated hype on HYPE_TRAP & HIGH_BETA_STARTUP stocks", () => {
    const standard = createInitialSimulation({
      seed: 33333,
      scenarioId: "STANDARD",
      nowTimestampMs: 1_767_000_000_000,
    });
    const bubble = createInitialSimulation({
      seed: 33333,
      scenarioId: "HYPE_BUBBLE",
      nowTimestampMs: 1_767_000_000_000,
    });

    expect(bubble.macroPhase).toBe("BOOM");
    expect(bubble.interestRateBps).toBe(275);

    const speculative = bubble.companyOrder.filter((t) => {
      const a = bubble.companies[t].archetype;
      return a === "HYPE_TRAP" || a === "HIGH_BETA_STARTUP";
    });
    expect(speculative.length).toBeGreaterThan(0);

    for (const t of speculative) {
      expect(bubble.companies[t].hypeScore).toBeGreaterThan(standard.companies[t].hypeScore);
      expect(bubble.companies[t].priceCents).toBeGreaterThan(standard.companies[t].priceCents);
    }
  });

  it("DIVIDEND_RETIREMENT starts with $25,000 default capital and cash payouts (autoDrip off)", () => {
    const divSim = createInitialSimulation({
      seed: 44444,
      scenarioId: "DIVIDEND_RETIREMENT",
      nowTimestampMs: 1_767_000_000_000,
    });
    expect(divSim.portfolio.startingCashCents).toBe(2_500_000);
    expect(divSim.portfolio.cashCents).toBe(2_500_000);
    expect(divSim.portfolio.autoDrip).toBe(false);
    expect(divSim.interestRateBps).toBe(425);
  });
});

describe("Phase 11: Investor Style Scorecard & Persistence", () => {
  it("scores a Day 1 idle portfolio as Cautious Allocator with 4 bounded pillars", () => {
    const sim = createInitialSimulation({ seed: 55555, nowTimestampMs: 1_767_000_000_000 });
    const card = evaluateInvestorScorecard(sim);

    expect(card.archetype).toBe("Cautious Allocator");
    expect(card.pillars).toHaveLength(4);
    for (const p of card.pillars) {
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(100);
    }
    expect(card.coachingTip.length).toBeGreaterThan(10);
  });

  it("classifies an ETF-heavy portfolio as Index Disciplinarian with high diversification", () => {
    let sim = createInitialSimulation({
      seed: 66666,
      startingCashCents: 1_000_000,
      nowTimestampMs: 1_767_000_000_000,
    });
    const etfRes = buyEtfShares(sim, 60);
    expect(etfRes.ok).toBe(true);
    sim = etfRes.state;

    const card = evaluateInvestorScorecard(sim);
    expect(card.archetype).toBe("Index Disciplinarian");
    const divPillar = card.pillars.find((p) => p.id === "diversification")!;
    expect(divPillar.score).toBeGreaterThanOrEqual(80);
  });

  it("rewards patient clean-filing holds with thesis notes as Patient Compounder", () => {
    let sim = createInitialSimulation({
      seed: 77777,
      startingCashCents: 1_000_000,
      nowTimestampMs: 1_767_000_000_000,
    });

    // Pick 3 clean-filing companies from distinct sectors
    const cleanTickers: string[] = [];
    const seenSectors = new Set<string>();
    for (const t of sim.companyOrder) {
      const co = sim.companies[t];
      const latest = co.quarterlyReports[co.quarterlyReports.length - 1];
      if (latest.redFlags.length === 0 && !seenSectors.has(co.sector)) {
        cleanTickers.push(t);
        seenSectors.add(co.sector);
      }
      if (cleanTickers.length === 3) break;
    }
    expect(cleanTickers.length).toBeGreaterThanOrEqual(2);

    for (const t of cleanTickers) {
      const r = buyShares(sim, t, 5);
      expect(r.ok).toBe(true);
      sim = setPositionThesis(r.state, t, "Clean balance sheet and steady margin profile.");
    }

    // Hold patiently for 75 trading days
    for (let i = 0; i < 75; i++) {
      sim = stepTradingDay(sim).state;
    }

    const card = evaluateInvestorScorecard(sim);
    expect(["Patient Compounder", "Dividend Harvester"]).toContain(card.archetype);
    expect(["S", "A"]).toContain(card.grade);
  });

  it("persists scenarioId in JSON save files and rejects invalid scenarioId", () => {
    const sim = createInitialSimulation({
      seed: 88888,
      scenarioId: "HYPE_BUBBLE",
      nowTimestampMs: 1_767_000_000_000,
    });
    const raw = serializeSession({
      version: SAVE_SCHEMA_VERSION,
      savedAtMs: 1_767_000_000_000,
      gameMode: "SANDBOX",
      paceMultiplier: 1,
      hasInspectedFilings: true,
      selectedTicker: sim.companyOrder[0],
      currency: "USD",
      sim,
    });

    const parsed = parseAndValidateSession(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.sim.scenarioId).toBe("HYPE_BUBBLE");
    }

    // Legacy save without scenarioId must still load cleanly
    const legacyObj = JSON.parse(raw);
    delete legacyObj.sim.scenarioId;
    const legacyRes = parseAndValidateSession(JSON.stringify(legacyObj));
    expect(legacyRes.ok).toBe(true);

    // Invalid scenarioId must be rejected
    const badObj = JSON.parse(raw);
    badObj.sim.scenarioId = "INVALID_SCENARIO";
    const badRes = parseAndValidateSession(JSON.stringify(badObj));
    expect(badRes.ok).toBe(false);
  });
});
