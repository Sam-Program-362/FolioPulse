import { describe, expect, it } from "vitest";
import {
  buyShares,
  CRASH_COURSE_LESSONS,
  createInitialSimulation,
  DESK_TOUR_STEPS,
  evaluateAcademyProgress,
  sellShares,
  stepTradingDay,
} from "../index";

describe("Phase 4: Academy Mode Missions & Curriculum", () => {
  it("provides 4 concise Crash Course lessons and 4 Desk Tour steps", () => {
    expect(CRASH_COURSE_LESSONS.length).toBe(4);
    expect(DESK_TOUR_STEPS.length).toBe(4);
  });

  it("tracks progressive Academy milestones through 3x Net Worth graduation", () => {
    let sim = createInitialSimulation({
      seed: 20261229,
      startingCashCents: 1_000_000, // $10,000
      nowTimestampMs: 1_767_000_000_000,
    });

    // Initial state: 0/6 completed
    const p0 = evaluateAcademyProgress(sim, { hasInspectedFilings: false });
    expect(p0.completedCount).toBe(0);
    expect(p0.activeMission?.id).toBe("INSPECT_FILING");
    expect(p0.isGraduated).toBe(false);
    expect(p0.graduationTargetCents).toBe(3_000_000);

    // Step 1: Inspect filings
    const p1 = evaluateAcademyProgress(sim, { hasInspectedFilings: true });
    expect(p1.completedCount).toBe(1);
    expect(p1.activeMission?.id).toBe("FIRST_INVESTMENT");

    // Step 2: Buy first stock (VLTG - ENERGY)
    const b1 = buyShares(sim, "VLTG", 5);
    expect(b1.ok).toBe(true);
    sim = b1.state;
    const p2 = evaluateAcademyProgress(sim, { hasInspectedFilings: true });
    expect(p2.completedCount).toBe(2);
    expect(p2.activeMission?.id).toBe("DIVERSIFY_TWO_SECTORS");

    // Step 3: Buy second sector (STRX - TECH)
    const b2 = buyShares(sim, "STRX", 2);
    expect(b2.ok).toBe(true);
    sim = b2.state;
    const p3 = evaluateAcademyProgress(sim, { hasInspectedFilings: true });
    expect(p3.completedCount).toBe(3);
    expect(p3.activeMission?.id).toBe("FIRST_CLOSED_TRADE");

    // Step 4: Sell 1 share of VLTG -> completes FIRST_CLOSED_TRADE while keeping 2 sectors active
    const s1 = sellShares(sim, "VLTG", 1);
    expect(s1.ok).toBe(true);
    sim = s1.state;
    const p4 = evaluateAcademyProgress(sim, { hasInspectedFilings: true });
    expect(p4.completedCount).toBe(4);
    expect(p4.activeMission?.id).toBe("SURVIVE_QUARTER");

    // Step 5: Advance to Day 60
    for (let i = 0; i < 60; i++) {
      sim = stepTradingDay(sim).state;
    }
    const p5 = evaluateAcademyProgress(sim, { hasInspectedFilings: true });
    expect(p5.missions.find((m) => m.id === "SURVIVE_QUARTER")?.completed).toBe(true);

    // Step 6: Simulate reaching 3x Net Worth ($30,000) -> Graduation!
    const graduatedSim = {
      ...sim,
      portfolio: {
        ...sim.portfolio,
        cashCents: 3_100_000,
      },
    };
    const p6 = evaluateAcademyProgress(graduatedSim, { hasInspectedFilings: true });
    expect(p6.isGraduated).toBe(true);
    expect(p6.completedCount).toBe(6);
    expect(p6.activeMission).toBeNull();
  });
});
