import type { GameMode } from "@/engine/academy";
import type { MacroPhase, SimulationState } from "@/engine/types";

export const SAVE_SCHEMA_VERSION = 1 as const;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const IDB_NAME = "foliopulse_db";
const IDB_STORE = "sessions";
const IDB_KEY = "active";
const LS_FALLBACK_KEY = "foliopulse_session_v1";

export interface SavedSessionPayload {
  version: typeof SAVE_SCHEMA_VERSION;
  savedAtMs: number;
  gameMode: GameMode;
  paceMultiplier: 0.5 | 1 | 2;
  hasInspectedFilings: boolean;
  selectedTicker: string;
  sim: SimulationState;
}

const VALID_MACRO_PHASES = new Set<MacroPhase>([
  "EXPANSION",
  "BOOM",
  "SLOWDOWN",
  "RECESSION",
  "RECOVERY",
]);

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  if (typeof val !== "object" || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function containsDangerousKey(val: unknown, depth = 0): boolean {
  if (depth > 12 || typeof val !== "object" || val === null) return false;
  if (Array.isArray(val)) {
    for (const item of val) {
      if (containsDangerousKey(item, depth + 1)) return true;
    }
    return false;
  }
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (containsDangerousKey((val as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

export function serializeSession(payload: SavedSessionPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateSession(
  raw: string
): { ok: true; data: SavedSessionPayload } | { ok: false; error: string } {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, error: "Save file is empty." };
  }
  if (raw.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: "Save file exceeds the 5 MB safety limit." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Invalid JSON format. Please select a FolioPulse .json save file." };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: "Save file root must be a JSON object." };
  }

  if (containsDangerousKey(parsed)) {
    return { ok: false, error: "Save file rejected: contains disallowed prototype keys." };
  }

  if (parsed.version !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported save version (${String(parsed.version ?? "unknown")}). Expected v${SAVE_SCHEMA_VERSION}.`,
    };
  }

  const gameMode = parsed.gameMode;
  if (gameMode !== "ACADEMY" && gameMode !== "SANDBOX") {
    return { ok: false, error: "Invalid gameMode in save file." };
  }

  const paceMultiplier = parsed.paceMultiplier;
  if (paceMultiplier !== 0.5 && paceMultiplier !== 1 && paceMultiplier !== 2) {
    return { ok: false, error: "Invalid paceMultiplier in save file." };
  }

  if (typeof parsed.hasInspectedFilings !== "boolean") {
    return { ok: false, error: "Invalid hasInspectedFilings flag in save file." };
  }

  if (typeof parsed.savedAtMs !== "number" || !Number.isFinite(parsed.savedAtMs)) {
    return { ok: false, error: "Invalid savedAtMs timestamp in save file." };
  }

  const sim = parsed.sim;
  if (!isPlainRecord(sim)) {
    return { ok: false, error: "Missing simulation state in save file." };
  }

  if (
    typeof sim.currentDay !== "number" ||
    !Number.isInteger(sim.currentDay) ||
    sim.currentDay < 1
  ) {
    return { ok: false, error: "Invalid simulation currentDay." };
  }

  if (typeof sim.seed !== "number" || !Number.isFinite(sim.seed)) {
    return { ok: false, error: "Invalid simulation seed." };
  }

  if (typeof sim.rngState !== "number" || !Number.isFinite(sim.rngState)) {
    return { ok: false, error: "Invalid simulation RNG state." };
  }

  if (typeof sim.macroPhase !== "string" || !VALID_MACRO_PHASES.has(sim.macroPhase as MacroPhase)) {
    return { ok: false, error: "Invalid macroPhase in save file." };
  }

  if (!Array.isArray(sim.companyOrder) || sim.companyOrder.length === 0) {
    return { ok: false, error: "Save file has no companies." };
  }

  if (!isPlainRecord(sim.companies)) {
    return { ok: false, error: "Invalid companies map in save file." };
  }

  for (const ticker of sim.companyOrder) {
    if (typeof ticker !== "string" || !Object.hasOwn(sim.companies, ticker)) {
      return { ok: false, error: `Company data missing for ticker ${String(ticker)}.` };
    }
    const co = sim.companies[ticker];
    if (
      !isPlainRecord(co) ||
      typeof co.ticker !== "string" ||
      typeof co.name !== "string" ||
      typeof co.priceCents !== "number" ||
      !Number.isFinite(co.priceCents) ||
      !Array.isArray(co.quarterlyReports) ||
      !Array.isArray(co.priceHistory)
    ) {
      return { ok: false, error: `Corrupted company record for ${ticker}.` };
    }
  }

  if (!isPlainRecord(sim.portfolio)) {
    return { ok: false, error: "Missing portfolio in save file." };
  }
  const pf = sim.portfolio;
  if (
    typeof pf.cashCents !== "number" ||
    !Number.isFinite(pf.cashCents) ||
    pf.cashCents < 0 ||
    typeof pf.startingCashCents !== "number" ||
    !Number.isFinite(pf.startingCashCents) ||
    pf.startingCashCents <= 0 ||
    !isPlainRecord(pf.positions) ||
    !Array.isArray(pf.transactions) ||
    !Array.isArray(pf.lossAutopsies) ||
    !Array.isArray(pf.netWorthHistory)
  ) {
    return { ok: false, error: "Corrupted portfolio balances or ledger in save file." };
  }

  if (!isPlainRecord(sim.clock)) {
    return { ok: false, error: "Missing clock configuration in save file." };
  }
  if (sim.clock.mode !== "ACTIVE_ONLY" && sim.clock.mode !== "AFK_LIVING") {
    return { ok: false, error: "Invalid clock mode in save file." };
  }

  if (!Array.isArray(sim.wireItems)) {
    return { ok: false, error: "Invalid wireItems array in save file." };
  }

  const rawTicker = typeof parsed.selectedTicker === "string" ? parsed.selectedTicker : "";
  const validTicker = (sim.companyOrder as string[]).includes(rawTicker)
    ? rawTicker
    : (sim.companyOrder as string[])[0];

  return {
    ok: true,
    data: {
      version: SAVE_SCHEMA_VERSION,
      savedAtMs: parsed.savedAtMs,
      gameMode,
      paceMultiplier,
      hasInspectedFilings: parsed.hasInspectedFilings,
      selectedTicker: validTicker,
      sim: sim as unknown as SimulationState,
    },
  };
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSessionToDevice(payload: SavedSessionPayload): Promise<boolean> {
  const json = serializeSession(payload);
  let saved = false;

  const db = await openDb();
  if (db) {
    saved = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(json, IDB_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      } catch {
        db.close();
        resolve(false);
      }
    });
  }

  if (!saved && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FALLBACK_KEY, json);
      saved = true;
    } catch {
      // Storage quota exceeded or disabled
    }
  }
  return saved;
}

export async function loadSessionFromDevice(): Promise<SavedSessionPayload | null> {
  let raw: string | null = null;

  const db = await openDb();
  if (db) {
    raw = await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => {
          db.close();
          resolve(typeof req.result === "string" ? req.result : null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
  }

  if (!raw && typeof window !== "undefined") {
    try {
      raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    } catch {
      raw = null;
    }
  }

  if (!raw) return null;
  const validated = parseAndValidateSession(raw);
  return validated.ok ? validated.data : null;
}

export async function clearSavedSession(): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(IDB_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(LS_FALLBACK_KEY);
    } catch {
      // ignore
    }
  }
}
