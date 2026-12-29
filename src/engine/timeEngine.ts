import { stepTradingDay } from "./marketEngine";
import { getPortfolioSummary } from "./portfolio";
import type { AfkBriefing, AfkMover, ClockConfig, SimulationState } from "./types";

export const DEFAULT_CLOCK_CONFIG: Omit<ClockConfig, "lastActiveTimestampMs"> = {
  mode: "ACTIVE_ONLY",
  speed: 1,
  secondsPerDay: 60,
  afkDaysPerRealHour: 2.5, // 24 real hours = 60 trading days (1 full in-game quarter)
  maxOfflineDaysCap: 60, // Safe default cap: max 1 in-game quarter while AFK
  autoPauseOnMajorEvent: true,
};

export function calculateAfkDays(
  elapsedMs: number,
  clock: ClockConfig
): { daysToSimulate: number; wasCapped: boolean } {
  if (clock.mode !== "AFK_LIVING" || !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return { daysToSimulate: 0, wasCapped: false };
  }
  const elapsedHours = elapsedMs / (1000 * 60 * 60);
  const rawDays = Math.floor(elapsedHours * Math.max(0, clock.afkDaysPerRealHour));
  if (rawDays <= 0) {
    return { daysToSimulate: 0, wasCapped: false };
  }
  if (clock.maxOfflineDaysCap !== null && rawDays > clock.maxOfflineDaysCap) {
    return { daysToSimulate: clock.maxOfflineDaysCap, wasCapped: true };
  }
  return { daysToSimulate: rawDays, wasCapped: false };
}

export function applyAfkCatchUp(
  state: SimulationState,
  nowTimestampMs: number
): { state: SimulationState; briefing: AfkBriefing } {
  const elapsedMs = Math.max(0, nowTimestampMs - state.clock.lastActiveTimestampMs);
  const { daysToSimulate, wasCapped } = calculateAfkDays(elapsedMs, state.clock);

  const startSummary = getPortfolioSummary(state);
  const startDay = state.currentDay;

  if (daysToSimulate === 0) {
    const nextState: SimulationState = {
      ...state,
      clock: {
        ...state.clock,
        lastActiveTimestampMs: Math.max(state.clock.lastActiveTimestampMs, nowTimestampMs),
      },
    };
    return {
      state: nextState,
      briefing: {
        daysSimulated: 0,
        wasCapped: false,
        capDaysApplied: state.clock.maxOfflineDaysCap,
        startDay,
        endDay: startDay,
        startNetWorthCents: startSummary.totalNetWorthCents,
        endNetWorthCents: startSummary.totalNetWorthCents,
        netWorthDeltaCents: 0,
        dividendsEarnedCents: 0,
        earningsReleasedCount: 0,
        bankruptcies: [],
        topGainer: null,
        topLoser: null,
      },
    };
  }

  const startPrices: Record<string, number> = {};
  for (const ticker of state.companyOrder) {
    const co = state.companies[ticker];
    if (co && co.status === "ACTIVE" && co.priceCents > 0) {
      startPrices[ticker] = co.priceCents;
    }
  }

  let current = state;
  let dividendsEarnedCents = 0;
  let earningsReleasedCount = 0;
  const bankruptcies: string[] = [];

  for (let i = 0; i < daysToSimulate; i++) {
    const step = stepTradingDay(current);
    current = step.state;
    dividendsEarnedCents += step.dividendsPaidCents;
    earningsReleasedCount += step.earningsPublishedTickers.length;
    if (step.bankruptTickers.length > 0) {
      bankruptcies.push(...step.bankruptTickers);
    }
  }

  let topGainer: AfkMover | null = null;
  let topLoser: AfkMover | null = null;
  for (const [ticker, oldPrice] of Object.entries(startPrices)) {
    const co = current.companies[ticker];
    if (!co) continue;
    const changePct = Number((((co.priceCents - oldPrice) / oldPrice) * 100).toFixed(2));
    if (!topGainer || changePct > topGainer.changePct) {
      topGainer = { ticker, name: co.name, changePct };
    }
    if (!topLoser || changePct < topLoser.changePct) {
      topLoser = { ticker, name: co.name, changePct };
    }
  }

  const endSummary = getPortfolioSummary(current);
  const finalState: SimulationState = {
    ...current,
    clock: {
      ...current.clock,
      lastActiveTimestampMs: Math.max(state.clock.lastActiveTimestampMs, nowTimestampMs),
    },
  };

  return {
    state: finalState,
    briefing: {
      daysSimulated: daysToSimulate,
      wasCapped,
      capDaysApplied: wasCapped ? state.clock.maxOfflineDaysCap : null,
      startDay,
      endDay: finalState.currentDay,
      startNetWorthCents: startSummary.totalNetWorthCents,
      endNetWorthCents: endSummary.totalNetWorthCents,
      netWorthDeltaCents: endSummary.totalNetWorthCents - startSummary.totalNetWorthCents,
      dividendsEarnedCents,
      earningsReleasedCount,
      bankruptcies,
      topGainer,
      topLoser,
    },
  };
}
