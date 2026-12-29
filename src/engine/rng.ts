/**
 * Deterministic serializable PRNG (Mulberry32) so simulations are 100% reproducible
 * across IndexedDB saves, replays, and unit tests.
 */

export interface RngStep {
  value: number;
  nextState: number;
}

export function normalizeSeed(seed: number): number {
  const s = Math.floor(Math.abs(seed)) >>> 0;
  return s === 0 ? 0x6d2b79f5 : s;
}

/** Returns uniform float in [0, 1) plus the next integer RNG state. */
export function nextUniform(state: number): RngStep {
  const nextState = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function nextRange(state: number, min: number, max: number): RngStep {
  const step = nextUniform(state);
  return {
    value: min + step.value * (max - min),
    nextState: step.nextState,
  };
}

export function nextInt(state: number, minInclusive: number, maxInclusive: number): RngStep {
  const step = nextUniform(state);
  const span = maxInclusive - minInclusive + 1;
  return {
    value: minInclusive + Math.floor(step.value * span),
    nextState: step.nextState,
  };
}

/** Box-Muller transform returning an approximately N(0, 1) normal variate clamped to [-3.5, 3.5]. */
export function nextNormal(state: number): RngStep {
  const u1Step = nextUniform(state);
  const u2Step = nextUniform(u1Step.nextState);
  const u1 = Math.max(u1Step.value, 1e-7);
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2Step.value);
  const clamped = Math.max(-3.5, Math.min(3.5, z));
  return { value: clamped, nextState: u2Step.nextState };
}
