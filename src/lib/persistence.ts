import type { GameMode } from "@/engine/academy";
import { isValidCurrencyCode, type CurrencyCode } from "@/engine/currency";
import type { MacroPhase, ScenarioId, SectorId, SimulationState } from "@/engine/types";

export const SAVE_SCHEMA_VERSION = 1 as const;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_JSON_DEPTH = 12;
const MIN_VALID_TIMESTAMP_MS = 1_577_836_800_000; // 2020-01-01T00:00:00Z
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
  currency?: CurrencyCode;
  sim: SimulationState;
}

const VALID_MACRO_PHASES = new Set<MacroPhase>([
  "EXPANSION",
  "BOOM",
  "SLOWDOWN",
  "RECESSION",
  "RECOVERY",
]);

const VALID_SECTORS = new Set<SectorId>([
  "TECH",
  "ENERGY",
  "CONSUMER",
  "HEALTHCARE",
  "FINANCE",
  "STARTUPS",
]);

const VALID_SPEEDS = new Set([0, 1, 2, 4]);
const VALID_TX_TYPES = new Set(["BUY", "SELL", "DIVIDEND", "BANKRUPTCY_WIPEOUT"]);
const VALID_WIRE_CHANNELS = new Set(["FILING", "NEWS", "SOCIAL", "FORUM"]);
const VALID_WIRE_TRUTHS = new Set([
  "FACTUAL",
  "PAID_PR",
  "FAKE_RUMOR",
  "REAL_LEAK",
  "DELAYED_DISCLOSURE",
]);

const VALID_WIRE_CATEGORIES = new Set([
  "SECTOR_CATALYST",
  "STORY_ARC",
  "EARNINGS_CALENDAR",
  "MACRO",
  "INFO_WARFARE",
]);

const VALID_SCENARIO_IDS = new Set<ScenarioId>([
  "STANDARD",
  "RECESSION_CRUNCH",
  "HYPE_BUBBLE",
  "DIVIDEND_RETIREMENT",
]);

const VALID_ARC_KINDS = new Set([
  "PRODUCT_LAUNCH",
  "SUPPLY_SHOCK",
  "DEBT_CRUNCH",
  "CLINICAL_TRIAL",
  "REGULATORY_REVIEW",
  "CONTRACT_WIN",
]);

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  if (typeof val !== "object" || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function isFiniteInt(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val) && Number.isInteger(val);
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

function inspectJsonSafety(
  val: unknown,
  depth = 0
): "ok" | "dangerous_key" | "depth_exceeded" {
  if (depth > MAX_JSON_DEPTH) return "depth_exceeded";
  if (typeof val !== "object" || val === null) return "ok";
  if (Array.isArray(val)) {
    for (const item of val) {
      const res = inspectJsonSafety(item, depth + 1);
      if (res !== "ok") return res;
    }
    return "ok";
  }
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) return "dangerous_key";
    const res = inspectJsonSafety((val as Record<string, unknown>)[key], depth + 1);
    if (res !== "ok") return res;
  }
  return "ok";
}

function isValidClue(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isFiniteInt(val.day) &&
    typeof val.sourceName === "string" &&
    typeof val.channel === "string" &&
    VALID_WIRE_CHANNELS.has(val.channel) &&
    typeof val.truth === "string" &&
    VALID_WIRE_TRUTHS.has(val.truth) &&
    typeof val.headline === "string" &&
    typeof val.takeaway === "string"
  );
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
  const byteLength = new TextEncoder().encode(raw).length;
  if (byteLength > MAX_IMPORT_BYTES) {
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

  const safety = inspectJsonSafety(parsed);
  if (safety === "dangerous_key") {
    return { ok: false, error: "Save file rejected: contains disallowed prototype keys." };
  }
  if (safety === "depth_exceeded") {
    return { ok: false, error: "Save file rejected: nesting depth exceeds safety limit." };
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

  if (!isFiniteNum(parsed.savedAtMs) || parsed.savedAtMs < MIN_VALID_TIMESTAMP_MS) {
    return { ok: false, error: "Invalid savedAtMs timestamp in save file." };
  }

  const sim = parsed.sim;
  if (!isPlainRecord(sim)) {
    return { ok: false, error: "Missing simulation state in save file." };
  }

  if (!isFiniteInt(sim.currentDay) || sim.currentDay < 1) {
    return { ok: false, error: "Invalid simulation currentDay." };
  }
  if (!isFiniteNum(sim.seed) || !isFiniteNum(sim.rngState)) {
    return { ok: false, error: "Invalid simulation RNG state." };
  }
  if (
    !isFiniteInt(sim.macroDaysRemaining) ||
    sim.macroDaysRemaining < 0 ||
    !isFiniteInt(sim.interestRateBps) ||
    !isFiniteInt(sim.nextTxSeq) ||
    sim.nextTxSeq < 1 ||
    !isFiniteInt(sim.nextWireSeq) ||
    sim.nextWireSeq < 1
  ) {
    return { ok: false, error: "Invalid simulation counters in save file." };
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
      co.ticker !== ticker ||
      typeof co.name !== "string" ||
      typeof co.sector !== "string" ||
      !VALID_SECTORS.has(co.sector as SectorId) ||
      (co.status !== "ACTIVE" && co.status !== "BANKRUPT") ||
      !isFiniteInt(co.priceCents) ||
      co.priceCents < 0 ||
      !isFiniteInt(co.prevDayPriceCents) ||
      !isFiniteInt(co.intrinsicValueCents) ||
      !isFiniteNum(co.sentimentScore) ||
      !isFiniteNum(co.hypeScore) ||
      !isPlainRecord(co.hidden) ||
      !Array.isArray(co.quarterlyReports) ||
      co.quarterlyReports.length === 0 ||
      !co.quarterlyReports.every((r) => isPlainRecord(r)) ||
      !Array.isArray(co.priceHistory) ||
      !co.priceHistory.every((p) => isFiniteInt(p) && p >= 0)
    ) {
      return { ok: false, error: `Corrupted company record for ${ticker}.` };
    }
  }

  if (!isPlainRecord(sim.portfolio)) {
    return { ok: false, error: "Missing portfolio in save file." };
  }
  const pf = sim.portfolio;
  if (
    !isFiniteInt(pf.cashCents) ||
    pf.cashCents < 0 ||
    !isFiniteInt(pf.startingCashCents) ||
    pf.startingCashCents <= 0 ||
    !isPlainRecord(pf.positions) ||
    !Array.isArray(pf.transactions) ||
    !Array.isArray(pf.lossAutopsies) ||
    !Array.isArray(pf.netWorthHistory) ||
    !pf.netWorthHistory.every((n) => isFiniteInt(n) && n >= 0) ||
    (pf.totalTaxesPaidCents !== undefined && (!isFiniteInt(pf.totalTaxesPaidCents) || pf.totalTaxesPaidCents < 0)) ||
    (pf.taxLossCarryforwardCents !== undefined && (!isFiniteInt(pf.taxLossCarryforwardCents) || pf.taxLossCarryforwardCents < 0)) ||
    (pf.autoDrip !== undefined && typeof pf.autoDrip !== "boolean")
  ) {
    return { ok: false, error: "Corrupted portfolio balances or ledger in save file." };
  }

  // Validate every position entry
  for (const [posKey, posVal] of Object.entries(pf.positions)) {
    if (
      !Object.hasOwn(sim.companies, posKey) ||
      !isPlainRecord(posVal) ||
      posVal.ticker !== posKey ||
      !isFiniteInt(posVal.shares) ||
      posVal.shares <= 0 ||
      !isFiniteInt(posVal.avgCostBasisCents) ||
      posVal.avgCostBasisCents < 0 ||
      !isFiniteInt(posVal.totalInvestedCents) ||
      posVal.totalInvestedCents < 0 ||
      !isFiniteInt(posVal.realizedPnlCents) ||
      !isFiniteInt(posVal.dividendsReceivedCents) ||
      !isFiniteInt(posVal.entryDay) ||
      posVal.entryDay < 1 ||
      !Array.isArray(posVal.entryRedFlags) ||
      !posVal.entryRedFlags.every((f) => typeof f === "string") ||
      (posVal.encounteredWireClues !== undefined &&
        (!Array.isArray(posVal.encounteredWireClues) ||
          !posVal.encounteredWireClues.every(isValidClue))) ||
      (posVal.thesisNote !== undefined &&
        (typeof posVal.thesisNote !== "string" || posVal.thesisNote.length > 500))
    ) {
      return { ok: false, error: `Corrupted position record for ${posKey}.` };
    }
  }

  // Validate transactions & autopsies element shapes
  for (const tx of pf.transactions) {
    if (
      !isPlainRecord(tx) ||
      typeof tx.id !== "string" ||
      !isFiniteInt(tx.day) ||
      typeof tx.type !== "string" ||
      !VALID_TX_TYPES.has(tx.type) ||
      typeof tx.ticker !== "string" ||
      !isFiniteInt(tx.shares) ||
      !isFiniteInt(tx.priceCents) ||
      !isFiniteInt(tx.totalCents) ||
      (tx.feeCents !== undefined && (!isFiniteInt(tx.feeCents) || tx.feeCents < 0)) ||
      (tx.taxCents !== undefined && (!isFiniteInt(tx.taxCents) || tx.taxCents < 0)) ||
      (tx.lossOffsetUsedCents !== undefined && (!isFiniteInt(tx.lossOffsetUsedCents) || tx.lossOffsetUsedCents < 0)) ||
      (tx.taxTerm !== undefined && tx.taxTerm !== "STCG" && tx.taxTerm !== "LTCG") ||
      (tx.dripShares !== undefined && (!isFiniteInt(tx.dripShares) || tx.dripShares < 0))
    ) {
      return { ok: false, error: "Corrupted transaction ledger entry in save file." };
    }
  }

  for (const au of pf.lossAutopsies) {
    if (
      !isPlainRecord(au) ||
      typeof au.id !== "string" ||
      !isFiniteInt(au.day) ||
      typeof au.ticker !== "string" ||
      (au.cause !== "REALIZED_LOSS" && au.cause !== "BANKRUPTCY") ||
      typeof au.summary !== "string" ||
      !Array.isArray(au.entryRedFlags) ||
      !Array.isArray(au.exitRedFlags) ||
      !Array.isArray(au.infoWarfareClues) ||
      (au.thesisNote !== undefined && (typeof au.thesisNote !== "string" || au.thesisNote.length > 500))
    ) {
      return { ok: false, error: "Corrupted Loss Autopsy entry in save file." };
    }
  }

  // Validate optional limitOrders & etfPosition
  if (pf.limitOrders !== undefined) {
    if (!Array.isArray(pf.limitOrders) || pf.limitOrders.length > 20) {
      return { ok: false, error: "Invalid limitOrders array in save file." };
    }
    for (const ord of pf.limitOrders) {
      if (
        !isPlainRecord(ord) ||
        typeof ord.id !== "string" ||
        typeof ord.ticker !== "string" ||
        (ord.side !== "BUY" && ord.side !== "SELL") ||
        !isFiniteInt(ord.shares) ||
        ord.shares <= 0 ||
        !isFiniteInt(ord.limitPriceCents) ||
        ord.limitPriceCents < 1 ||
        !isFiniteInt(ord.createdDay) ||
        ord.createdDay < 1
      ) {
        return { ok: false, error: "Corrupted limit order entry in save file." };
      }
    }
  }

  if (pf.etfPosition !== undefined && pf.etfPosition !== null) {
    const etf = pf.etfPosition;
    if (
      !isPlainRecord(etf) ||
      !isFiniteInt(etf.shares) ||
      etf.shares <= 0 ||
      !isFiniteInt(etf.avgCostBasisCents) ||
      etf.avgCostBasisCents < 0 ||
      !isFiniteInt(etf.totalInvestedCents) ||
      etf.totalInvestedCents < 0 ||
      !isFiniteInt(etf.realizedPnlCents) ||
      !isFiniteInt(etf.entryDay) ||
      etf.entryDay < 1
    ) {
      return { ok: false, error: "Corrupted ETF position in save file." };
    }
  }

  if (sim.benchmark !== undefined) {
    const bm = sim.benchmark;
    if (
      !isPlainRecord(bm) ||
      bm.ticker !== "FPX24" ||
      !isFiniteInt(bm.baseAveragePriceCents) ||
      bm.baseAveragePriceCents < 1 ||
      !isFiniteInt(bm.priceCents) ||
      bm.priceCents < 1 ||
      !isFiniteInt(bm.prevDayPriceCents) ||
      bm.prevDayPriceCents < 1 ||
      !Array.isArray(bm.priceHistory) ||
      !bm.priceHistory.every((n) => isFiniteInt(n) && n >= 1)
    ) {
      return { ok: false, error: "Corrupted FPX24 benchmark state in save file." };
    }
  }

  if (
    sim.watchlist !== undefined &&
    (!Array.isArray(sim.watchlist) || !sim.watchlist.every((t) => typeof t === "string"))
  ) {
    return { ok: false, error: "Invalid watchlist in save file." };
  }

  if (sim.nextOrderSeq !== undefined && (!isFiniteInt(sim.nextOrderSeq) || sim.nextOrderSeq < 1)) {
    return { ok: false, error: "Invalid limit order counter in save file." };
  }

  if (sim.corporateActions !== undefined) {
    const validTypes = new Set(["BUYBACK", "DIVIDEND_HIKE", "DIVIDEND_CUT", "STOCK_SPLIT"]);
    if (!Array.isArray(sim.corporateActions) || sim.corporateActions.length > 80) {
      return { ok: false, error: "Invalid corporate actions list in save file." };
    }
    for (const ev of sim.corporateActions) {
      if (
        !isPlainRecord(ev) ||
        typeof ev.id !== "string" ||
        !isFiniteInt(ev.day) ||
        ev.day < 1 ||
        typeof ev.ticker !== "string" ||
        !validTypes.has(ev.type as string) ||
        typeof ev.summary !== "string" ||
        (ev.detailValue !== undefined && !isFiniteNum(ev.detailValue))
      ) {
        return { ok: false, error: "Corrupted corporate action record in save file." };
      }
    }
  }

  if (
    sim.scenarioId !== undefined &&
    (typeof sim.scenarioId !== "string" || !VALID_SCENARIO_IDS.has(sim.scenarioId as ScenarioId))
  ) {
    return { ok: false, error: "Invalid scenarioId in save file." };
  }

  if (
    sim.nextCorporateActionSeq !== undefined &&
    (!isFiniteInt(sim.nextCorporateActionSeq) || sim.nextCorporateActionSeq < 1)
  ) {
    return { ok: false, error: "Invalid corporate action counter in save file." };
  }

  // Validate clock thoroughly (prevents epoch-0 AFK DoS loops)
  if (!isPlainRecord(sim.clock)) {
    return { ok: false, error: "Missing clock configuration in save file." };
  }
  const clk = sim.clock;
  if (
    (clk.mode !== "ACTIVE_ONLY" && clk.mode !== "AFK_LIVING") ||
    !VALID_SPEEDS.has(clk.speed as number) ||
    !isFiniteNum(clk.secondsPerDay) ||
    clk.secondsPerDay <= 0 ||
    !isFiniteNum(clk.afkDaysPerRealHour) ||
    clk.afkDaysPerRealHour <= 0 ||
    clk.afkDaysPerRealHour > 24 ||
    (clk.maxOfflineDaysCap !== null &&
      (!isFiniteInt(clk.maxOfflineDaysCap) ||
        clk.maxOfflineDaysCap < 1 ||
        clk.maxOfflineDaysCap > 3650)) ||
    typeof clk.autoPauseOnMajorEvent !== "boolean" ||
    !isFiniteNum(clk.lastActiveTimestampMs) ||
    clk.lastActiveTimestampMs < MIN_VALID_TIMESTAMP_MS
  ) {
    return { ok: false, error: "Invalid clock configuration in save file." };
  }

  if (sim.taxConfig !== undefined) {
    if (
      !isPlainRecord(sim.taxConfig) ||
      typeof sim.taxConfig.enabled !== "boolean" ||
      !isFiniteInt(sim.taxConfig.transactionLevyBps) ||
      sim.taxConfig.transactionLevyBps < 0 ||
      sim.taxConfig.transactionLevyBps > 1000 ||
      !isFiniteInt(sim.taxConfig.stcgRateBps) ||
      sim.taxConfig.stcgRateBps < 0 ||
      sim.taxConfig.stcgRateBps > 6000 ||
      !isFiniteInt(sim.taxConfig.ltcgRateBps) ||
      sim.taxConfig.ltcgRateBps < 0 ||
      sim.taxConfig.ltcgRateBps > 6000 ||
      !isFiniteInt(sim.taxConfig.dividendTaxBps) ||
      sim.taxConfig.dividendTaxBps < 0 ||
      sim.taxConfig.dividendTaxBps > 6000 ||
      !isFiniteInt(sim.taxConfig.longTermHoldDays) ||
      sim.taxConfig.longTermHoldDays < 1 ||
      sim.taxConfig.longTermHoldDays > 2400
    ) {
      return { ok: false, error: "Invalid tax configuration in save file." };
    }
  }

  if (!Array.isArray(sim.wireItems)) {
    return { ok: false, error: "Invalid wireItems array in save file." };
  }
  for (const w of sim.wireItems) {
    if (
      !isPlainRecord(w) ||
      typeof w.id !== "string" ||
      !isFiniteInt(w.day) ||
      typeof w.channel !== "string" ||
      !VALID_WIRE_CHANNELS.has(w.channel) ||
      typeof w.truth !== "string" ||
      !VALID_WIRE_TRUTHS.has(w.truth) ||
      typeof w.headline !== "string" ||
      typeof w.body !== "string" ||
      (w.templateId !== undefined && typeof w.templateId !== "string") ||
      (w.arcId !== undefined && typeof w.arcId !== "string") ||
      (w.arcBeat !== undefined && (!isFiniteInt(w.arcBeat) || w.arcBeat < 1 || w.arcBeat > 5)) ||
      (w.arcTotalBeats !== undefined && (!isFiniteInt(w.arcTotalBeats) || w.arcTotalBeats < 1 || w.arcTotalBeats > 5)) ||
      (w.category !== undefined && (typeof w.category !== "string" || !VALID_WIRE_CATEGORIES.has(w.category))) ||
      (w.moneyTokens !== undefined &&
        (!isPlainRecord(w.moneyTokens) ||
          !Object.values(w.moneyTokens).every((v) => isFiniteInt(v))))
    ) {
      return { ok: false, error: "Corrupted wire feed entry in save file." };
    }
  }

  if (sim.nextArcSeq !== undefined && (!isFiniteInt(sim.nextArcSeq) || sim.nextArcSeq < 1)) {
    return { ok: false, error: "Invalid story arc counter in save file." };
  }

  if (sim.activeStoryArcs !== undefined) {
    if (!Array.isArray(sim.activeStoryArcs)) {
      return { ok: false, error: "Invalid activeStoryArcs array in save file." };
    }
    for (const arc of sim.activeStoryArcs) {
      if (
        !isPlainRecord(arc) ||
        typeof arc.id !== "string" ||
        typeof arc.kind !== "string" ||
        !VALID_ARC_KINDS.has(arc.kind) ||
        typeof arc.ticker !== "string" ||
        typeof arc.sector !== "string" ||
        !VALID_SECTORS.has(arc.sector as SectorId) ||
        !isFiniteInt(arc.startDay) ||
        arc.startDay < 1 ||
        !isFiniteInt(arc.nextBeatDay) ||
        arc.nextBeatDay < 1 ||
        !isFiniteInt(arc.currentBeat) ||
        arc.currentBeat < 1 ||
        (arc.totalBeats !== 2 && arc.totalBeats !== 3) ||
        (arc.outcome !== "POSITIVE" && arc.outcome !== "NEGATIVE")
      ) {
        return { ok: false, error: "Corrupted story arc entry in save file." };
      }
    }
  }

  let currency: CurrencyCode = "USD";
  if (parsed.currency !== undefined) {
    if (!isValidCurrencyCode(parsed.currency)) {
      return { ok: false, error: "Invalid currency code in save file." };
    }
    currency = parsed.currency;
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
      currency,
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
