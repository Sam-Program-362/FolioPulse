import { createInitialCompanies } from "./companies";
import { toBaseCents } from "./currency";
import { seedInitialWire } from "./infoWarfare";
import { createInitialBenchmark } from "./investingTools";
import { nextInt, normalizeSeed } from "./rng";
import { DEFAULT_TAX_CONFIG } from "./taxes";
import { applyScenarioToUniverse, getScenarioConfig } from "./scenariosAndScorecard";
import { DEFAULT_CLOCK_CONFIG } from "./timeEngine";
import type { ClockConfig, ScenarioId, SimulationState, TaxConfig } from "./types";

export interface InitSimulationOptions {
  seed?: number;
  /** Optional explicit starting cash in cents; if omitted, randomized between $8,000 and $15,000 */
  startingCashCents?: number;
  clock?: Partial<Omit<ClockConfig, "lastActiveTimestampMs">>;
  taxConfig?: Partial<TaxConfig>;
  scenarioId?: ScenarioId;
  nowTimestampMs?: number;
}

export function createInitialSimulation(options: InitSimulationOptions = {}): SimulationState {
  const seed = normalizeSeed(options.seed ?? 20261229);
  let rng = seed;

  const scenarioId: ScenarioId = options.scenarioId ?? "STANDARD";
  const scenarioCfg = getScenarioConfig(scenarioId);

  let startingCashCents: number;
  if (
    typeof options.startingCashCents === "number" &&
    Number.isFinite(options.startingCashCents) &&
    options.startingCashCents > 0
  ) {
    startingCashCents = Math.round(options.startingCashCents);
  } else if (scenarioCfg.defaultStartingCashCents) {
    startingCashCents = scenarioCfg.defaultStartingCashCents;
  } else {
    // Randomize starting capital in clean $500 increments between $8,000 and $15,000
    const step = nextInt(rng, 16, 30);
    rng = step.nextState;
    startingCashCents = toBaseCents(step.value * 500);
  }

  const universe = createInitialCompanies(rng);
  rng = universe.rngState;

  const scen = applyScenarioToUniverse(
    universe.companies,
    universe.companyOrder,
    scenarioId,
    rng
  );
  rng = scen.rngState;

  const initialWire = seedInitialWire(scen.companies, universe.companyOrder, rng);
  rng = initialWire.rngState;

  const nowMs = options.nowTimestampMs ?? Date.now();

  return {
    seed,
    rngState: rng,
    currentDay: 1,
    macroPhase: scen.macroPhase,
    macroDaysRemaining: scen.macroDaysRemaining,
    interestRateBps: scen.interestRateBps,
    companies: scen.companies,
    companyOrder: universe.companyOrder,
    portfolio: {
      startingCashCents,
      cashCents: startingCashCents,
      positions: {},
      transactions: [],
      lossAutopsies: [],
      netWorthHistory: [startingCashCents],
      totalTaxesPaidCents: 0,
      taxLossCarryforwardCents: 0,
      limitOrders: [],
      etfPosition: null,
      autoDrip: scenarioCfg.defaultAutoDrip ?? false,
    },
    clock: {
      ...DEFAULT_CLOCK_CONFIG,
      ...options.clock,
      lastActiveTimestampMs: nowMs,
    },
    taxConfig: {
      ...DEFAULT_TAX_CONFIG,
      ...options.taxConfig,
    },
    wireItems: initialWire.items,
    activeStoryArcs: [],
    benchmark: createInitialBenchmark(scen.companies, universe.companyOrder),
    watchlist: [],
    corporateActions: [],
    scenarioId,
    nextTxSeq: 1,
    nextWireSeq: initialWire.nextWireSeq,
    nextArcSeq: 1,
    nextOrderSeq: 1,
    nextCorporateActionSeq: 1,
  };
}

export * from "./types";
export * from "./currency";
export * from "./rng";
export * from "./companies";
export * from "./portfolio";
export * from "./marketEngine";
export * from "./timeEngine";
export * from "./infoWarfare";
export * from "./academy";
export * from "./taxes";
export * from "./newsArcs";
export * from "./investingTools";
export * from "./screener";
export * from "./corporateActions";
export * from "./scenariosAndScorecard";
