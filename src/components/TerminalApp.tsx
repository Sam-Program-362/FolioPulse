"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Clock,
  Filter,
  Compass,
  FileText,
  Globe,
  GraduationCap,
  Pause,
  Search,
  Settings,
  Star,
  StepForward,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  applyAfkCatchUp,
  buyEtfShares,
  buyShares,
  calcAnnualDividendYieldPct,
  cancelLimitOrder,
  createInitialSimulation,
  createTaxConfigForCurrency,
  evaluateAcademyProgress,
  formatBaseMoney,
  getCalendarDate,
  getNextEarningsCountdown,
  getPortfolioSummary,
  getScenarioConfig,
  getScreenerMetricBadge,
  matchesScreenerPreset,
  placeLimitOrder,
  resolveTaxConfig,
  SCREENER_PRESETS,
  SECTOR_LABELS,
  sellEtfShares,
  sellShares,
  setAutoDrip,
  setPositionThesis,
  stepTradingDay,
  toggleWatchlistTicker,
} from "@/engine";
import type { GameMode } from "@/engine/academy";
import type { CurrencyCode } from "@/engine/currency";
import type {
  AfkBriefing,
  ClockMode,
  ClockSpeed,
  MacroPhase,
  ScreenerPresetId,
  SectorId,
  SimulationState,
} from "@/engine/types";
import {
  clearSavedSession,
  loadSessionFromDevice,
  parseAndValidateSession,
  SAVE_SCHEMA_VERSION,
  saveSessionToDevice,
  serializeSession,
  type SavedSessionPayload,
} from "@/lib/persistence";
import { BrandMark } from "./BrandMark";
import { PortfolioView } from "./PortfolioView";
import { PriceChart } from "./PriceChart";
import { QuarterlyFilings } from "./QuarterlyFilings";
import { SettingsModal } from "./SettingsModal";
import { TradePanel } from "./TradePanel";
import { AcademyMissionBar } from "./AcademyMissionBar";
import { AfkBriefingModal } from "./AfkBriefingModal";
import { CrashCourseModal } from "./CrashCourseModal";
import { DeskTourModal } from "./DeskTourModal";
import { OnboardingModal, type SessionLaunchConfig } from "./OnboardingModal";
import { WireBrowser } from "./WireBrowser";

type MobileTab = "portfolio" | "market" | "desk" | "wire";
type NonDeskTab = Exclude<MobileTab, "desk">;
type DeskSubTab = "trade" | "filings" | "portfolio";
type WatchlistFilter = "ALL" | "PINNED" | SectorId;

const NON_DESK_LABELS: Record<NonDeskTab, string> = {
  market: "Market",
  wire: "Wire",
  portfolio: "Portfolio",
};

const MACRO_LABELS: Record<MacroPhase, { label: string; tone: string }> = {
  EXPANSION: { label: "Expansion", tone: "text-gain" },
  BOOM: { label: "Boom", tone: "text-accent" },
  SLOWDOWN: { label: "Slowdown", tone: "text-warn" },
  RECESSION: { label: "Recession", tone: "text-loss" },
  RECOVERY: { label: "Recovery", tone: "text-gain" },
};

const SECTOR_PILLS: { id: WatchlistFilter; shortLabel: string }[] = [
  { id: "ALL", shortLabel: "All" },
  { id: "PINNED", shortLabel: "Pinned" },
  { id: "TECH", shortLabel: "Tech" },
  { id: "ENERGY", shortLabel: "Energy" },
  { id: "CONSUMER", shortLabel: "Consumer" },
  { id: "HEALTHCARE", shortLabel: "Health" },
  { id: "FINANCE", shortLabel: "Finance" },
  { id: "STARTUPS", shortLabel: "Startups" },
];

const DESK_TABS: { id: DeskSubTab; label: string }[] = [
  { id: "trade", label: "Trade & Position" },
  { id: "filings", label: "Quarterly Filings" },
  { id: "portfolio", label: "Portfolio & Ledger" },
];

// Active-play tick intervals (ms per in-game trading day):
// 1x = 12s (lively yet tests patience), 2x = 6s, 4x = 2.5s
const SPEED_INTERVAL_MS: Record<Exclude<ClockSpeed, 0>, number> = {
  1: 12_000,
  2: 6_000,
  4: 2_500,
};

export function TerminalApp() {
  const [sim, setSim] = useState<SimulationState>(() =>
    createInitialSimulation({
      seed: 20261229,
      nowTimestampMs: 1_767_000_000_000,
    })
  );
  // Keep a ref synced to latest simulation state so trade handlers & ticks
  // execute purely outside state updaters (safe under React 18 batching & StrictMode).
  const simRef = useRef<SimulationState>(sim);
  simRef.current = sim;

  const [selectedTicker, setSelectedTicker] = useState<string>("VLTG");
  const [mobileTab, setMobileTab] = useState<MobileTab>("portfolio");
  const [lastNonDeskTab, setLastNonDeskTab] = useState<NonDeskTab>("market");
  const mobileTabRef = useRef<MobileTab>(mobileTab);
  mobileTabRef.current = mobileTab;
  const lastNonDeskTabRef = useRef<NonDeskTab>(lastNonDeskTab);
  lastNonDeskTabRef.current = lastNonDeskTab;

  const [deskTab, setDeskTab] = useState<DeskSubTab>("trade");
  const [sectorFilter, setSectorFilter] = useState<WatchlistFilter>("ALL");
  const [screenerPreset, setScreenerPreset] = useState<ScreenerPresetId>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [speed, setSpeed] = useState<ClockSpeed>(0);
  const [gameMode, setGameMode] = useState<GameMode>("ACADEMY");
  const [pendingModeSelect, setPendingModeSelect] = useState<GameMode>("ACADEMY");
  const [paceMultiplier, setPaceMultiplier] = useState<0.5 | 1 | 2>(1);
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [onboardingPhase, setOnboardingPhase] = useState<
    "MODE_SELECT" | "CRASH_COURSE" | "DESK_TOUR" | "DONE"
  >("MODE_SELECT");
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [isFirstLaunch, setIsFirstLaunch] = useState<boolean>(true);
  const [hasInspectedFilings, setHasInspectedFilings] = useState<boolean>(false);
  const [afkBriefing, setAfkBriefing] = useState<AfkBriefing | null>(null);
  const [lastSavedAtMs, setLastSavedAtMs] = useState<number | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const buildSavePayload = useCallback(
    (overrideSim?: SimulationState): SavedSessionPayload => {
      const targetSim = overrideSim ?? simRef.current;
      return {
        version: SAVE_SCHEMA_VERSION,
        savedAtMs: Date.now(),
        gameMode,
        paceMultiplier,
        hasInspectedFilings,
        selectedTicker,
        currency,
        sim: targetSim,
      };
    },
    [gameMode, paceMultiplier, hasInspectedFilings, selectedTicker, currency]
  );

  // Hydrate saved local-first session on mount (IndexedDB -> localStorage fallback)
  useEffect(() => {
    let cancelled = false;
    loadSessionFromDevice().then((loaded) => {
      if (cancelled || hasHydratedRef.current) return;
      hasHydratedRef.current = true;
      if (!loaded) return;

      const loadedCurrency = loaded.currency ?? "USD";
      let hydratedSim = loaded.sim.taxConfig
        ? loaded.sim
        : { ...loaded.sim, taxConfig: createTaxConfigForCurrency(loadedCurrency, true) };
      let loadedBriefing: AfkBriefing | null = null;
      if (hydratedSim.clock.mode === "AFK_LIVING") {
        const res = applyAfkCatchUp(hydratedSim, Date.now());
        hydratedSim = res.state;
        if (res.briefing.daysSimulated > 0) {
          loadedBriefing = res.briefing;
        }
      }

      simRef.current = hydratedSim;
      setSim(hydratedSim);
      setGameMode(loaded.gameMode);
      setPendingModeSelect(loaded.gameMode);
      setPaceMultiplier(loaded.paceMultiplier);
      setHasInspectedFilings(loaded.hasInspectedFilings);
      setSelectedTicker(loaded.selectedTicker);
      setCurrency(loaded.currency ?? "USD");
      setLastSavedAtMs(loaded.savedAtMs);
      setIsFirstLaunch(false);
      setOnboardingPhase("DONE");
      if (loadedBriefing) {
        setSpeed(0);
        setAfkBriefing(loadedBriefing);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save active session to IndexedDB (debounced 300ms)
  useEffect(() => {
    if (!hasHydratedRef.current || isFirstLaunch) return;
    const timer = window.setTimeout(() => {
      const payload = buildSavePayload(simRef.current);
      saveSessionToDevice(payload).then((ok) => {
        if (ok) setLastSavedAtMs(payload.savedAtMs);
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [sim, gameMode, paceMultiplier, hasInspectedFilings, selectedTicker, currency, isFirstLaunch, buildSavePayload]);

  // Mobile system back-gesture handler: keep back navigation inside the app when leaving Desk
  useEffect(() => {
    const onPopState = () => {
      if (mobileTabRef.current === "desk") {
        setMobileTab(lastNonDeskTabRef.current);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const advanceOneDay = useCallback(() => {
    const prev = simRef.current;
    const res = stepTradingDay(prev);
    simRef.current = res.state;
    setSim(res.state);

    if (res.bankruptTickers.length > 0 && prev.clock.autoPauseOnMajorEvent) {
      setSpeed(0);
    }
  }, []);

  useEffect(() => {
    if (speed === 0 || onboardingPhase !== "DONE" || settingsOpen || afkBriefing !== null) return;
    const ms = Math.round(SPEED_INTERVAL_MS[speed] / paceMultiplier);
    const timer = window.setInterval(advanceOneDay, ms);
    return () => window.clearInterval(timer);
  }, [speed, paceMultiplier, onboardingPhase, settingsOpen, afkBriefing, advanceOneDay]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        const curr = simRef.current;
        const stamped: SimulationState = {
          ...curr,
          clock: { ...curr.clock, lastActiveTimestampMs: Date.now() },
        };
        simRef.current = stamped;
        setSim(stamped);
        if (hasHydratedRef.current && !isFirstLaunch) {
          void saveSessionToDevice(buildSavePayload(stamped));
        }
      } else if (document.visibilityState === "visible") {
        const curr = simRef.current;
        if (
          curr.clock.mode === "AFK_LIVING" &&
          onboardingPhase === "DONE" &&
          !settingsOpen &&
          afkBriefing === null
        ) {
          const { state: caughtUp, briefing } = applyAfkCatchUp(curr, Date.now());
          simRef.current = caughtUp;
          setSim(caughtUp);
          if (briefing.daysSimulated > 0) {
            setSpeed(0);
            setAfkBriefing(briefing);
          }
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [onboardingPhase, settingsOpen, afkBriefing, isFirstLaunch, buildSavePayload]);

  const summary = useMemo(() => getPortfolioSummary(sim), [sim]);
  const academyProgress = useMemo(
    () => evaluateAcademyProgress(sim, { hasInspectedFilings, currency }),
    [sim, hasInspectedFilings, currency]
  );

  const handleLaunchSession = useCallback(
    (config: SessionLaunchConfig) => {
      const nextSim = createInitialSimulation({
        seed: isFirstLaunch ? 20261229 : ((Date.now() & 0x7fffffff) || 20261229),
        startingCashCents: config.startingCashCents,
        clock: {
          mode: config.clockMode,
          maxOfflineDaysCap: config.maxOfflineDaysCap,
        },
        taxConfig: createTaxConfigForCurrency(config.currency, true),
        scenarioId: config.scenarioId,
        nowTimestampMs: Date.now(),
      });
      hasHydratedRef.current = true;
      simRef.current = nextSim;
      setSim(nextSim);
      setGameMode(config.mode);
      setPendingModeSelect(config.mode);
      setPaceMultiplier(config.paceMultiplier);
      setCurrency(config.currency);
      setSelectedTicker("VLTG");
      setDeskTab("trade");
      setSpeed(0);
      setHasInspectedFilings(false);
      setAfkBriefing(null);
      setSettingsOpen(false);
      setIsFirstLaunch(false);
      if (config.startCrashCourse) {
        setOnboardingPhase("CRASH_COURSE");
      } else if (config.startDeskTour) {
        setOnboardingPhase("DESK_TOUR");
      } else {
        setOnboardingPhase("DONE");
      }
    },
    [isFirstLaunch]
  );

  const handleUpdateClock = useCallback(
    (clockMode: ClockMode, maxOfflineDaysCap: number | null) => {
      const curr = simRef.current;
      const updated: SimulationState = {
        ...curr,
        clock: {
          ...curr.clock,
          mode: clockMode,
          maxOfflineDaysCap: clockMode === "AFK_LIVING" ? maxOfflineDaysCap : 60,
          lastActiveTimestampMs: Date.now(),
        },
      };
      simRef.current = updated;
      setSim(updated);
    },
    []
  );

  const handleUpdatePace = useCallback((pace: 0.5 | 1 | 2) => {
    setPaceMultiplier(pace);
  }, []);

  const handleUpdateCurrency = useCallback((nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    const curr = simRef.current;
    const enabled = resolveTaxConfig(curr.taxConfig).enabled;
    const updated: SimulationState = {
      ...curr,
      taxConfig: createTaxConfigForCurrency(nextCurrency, enabled),
    };
    simRef.current = updated;
    setSim(updated);
  }, []);

  const handleToggleTaxes = useCallback(
    (enabled: boolean) => {
      const curr = simRef.current;
      const updated: SimulationState = {
        ...curr,
        taxConfig: createTaxConfigForCurrency(currency, enabled),
      };
      simRef.current = updated;
      setSim(updated);
    },
    [currency]
  );

  const handleToggleAutoDrip = useCallback((enabled: boolean) => {
    const updated = setAutoDrip(simRef.current, enabled);
    simRef.current = updated;
    setSim(updated);
  }, []);

  const handleSwitchMode = useCallback((targetMode: GameMode) => {
    setSpeed(0);
    setSettingsOpen(false);
    setPendingModeSelect(targetMode);
    setOnboardingPhase("MODE_SELECT");
  }, []);

  const handleClearAllData = useCallback(async () => {
    await clearSavedSession();
    const fresh = createInitialSimulation({
      seed: 20261229,
      nowTimestampMs: Date.now(),
    });
    hasHydratedRef.current = true;
    simRef.current = fresh;
    setSim(fresh);
    setGameMode("ACADEMY");
    setPendingModeSelect("ACADEMY");
    setPaceMultiplier(1);
    setCurrency("USD");
    setSelectedTicker("VLTG");
    setMobileTab("portfolio");
    setDeskTab("trade");
    setSpeed(0);
    setHasInspectedFilings(false);
    setAfkBriefing(null);
    setLastSavedAtMs(null);
    setSettingsOpen(false);
    setIsFirstLaunch(true);
    setOnboardingPhase("MODE_SELECT");
  }, []);

  const handleReplayTour = useCallback(() => {
    setSpeed(0);
    setSettingsOpen(false);
    setOnboardingPhase("DESK_TOUR");
  }, []);

  const handleExportSave = useCallback(() => {
    const payload = buildSavePayload(simRef.current);
    const json = serializeSession(payload);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const calInfo = getCalendarDate(simRef.current.currentDay);
    a.href = url;
    a.download = `foliopulse-save-y${calInfo.year}q${calInfo.quarter}d${calInfo.dayOfQuarter}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [buildSavePayload]);

  const handleImportSave = useCallback((rawJson: string): string | null => {
    const res = parseAndValidateSession(rawJson);
    if (!res.ok) {
      return res.error;
    }
    const loaded = res.data;
    const loadedCurrency = loaded.currency ?? "USD";
    const hydratedSim = loaded.sim.taxConfig
      ? loaded.sim
      : { ...loaded.sim, taxConfig: createTaxConfigForCurrency(loadedCurrency, true) };
    hasHydratedRef.current = true;
    simRef.current = hydratedSim;
    setSim(hydratedSim);
    setGameMode(loaded.gameMode);
    setPendingModeSelect(loaded.gameMode);
    setPaceMultiplier(loaded.paceMultiplier);
    setHasInspectedFilings(loaded.hasInspectedFilings);
    setSelectedTicker(loaded.selectedTicker);
    setCurrency(loaded.currency ?? "USD");
    setSpeed(0);
    setAfkBriefing(null);
    setSettingsOpen(false);
    setIsFirstLaunch(false);
    setOnboardingPhase("DONE");
    const savedAtMs = Date.now();
    void saveSessionToDevice({ ...loaded, savedAtMs }).then((ok) => {
      if (ok) setLastSavedAtMs(savedAtMs);
    });
    return null;
  }, []);

  const handleSimulateAfk = useCallback(() => {
    const curr = simRef.current;
    const simulatedNow = curr.clock.lastActiveTimestampMs + 12 * 60 * 60 * 1000;
    const { state: caughtUp, briefing } = applyAfkCatchUp(curr, simulatedNow);
    simRef.current = caughtUp;
    setSim(caughtUp);
    if (briefing.daysSimulated > 0) {
      setSpeed(0);
      setAfkBriefing(briefing);
    }
  }, []);

  const cal = useMemo(() => getCalendarDate(sim.currentDay), [sim.currentDay]);
  const earningsCountdown = useMemo(() => getNextEarningsCountdown(sim.currentDay), [sim.currentDay]);
  const activeCompany = sim.companies[selectedTicker] ?? sim.companies[sim.companyOrder[0]];
  const latestReport = activeCompany.quarterlyReports[activeCompany.quarterlyReports.length - 1];
  const activeCompanyYieldPct = useMemo(() => calcAnnualDividendYieldPct(activeCompany), [activeCompany]);
  const pinnedWatchlist = sim.watchlist ?? [];

  const dayChangePct =
    activeCompany.status === "ACTIVE" && activeCompany.prevDayPriceCents > 0
      ? ((activeCompany.priceCents - activeCompany.prevDayPriceCents) /
          activeCompany.prevDayPriceCents) *
        100
      : 0;

  const filteredTickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pinnedSet = new Set(sim.watchlist ?? []);
    return sim.companyOrder.filter((ticker) => {
      const co = sim.companies[ticker];
      if (!co) return false;
      if (sectorFilter === "PINNED" && !pinnedSet.has(ticker)) return false;
      if (sectorFilter !== "ALL" && sectorFilter !== "PINNED" && co.sector !== sectorFilter) {
        return false;
      }
      if (screenerPreset !== "ALL" && !matchesScreenerPreset(co, screenerPreset)) {
        return false;
      }
      if (!q) return true;
      return (
        co.ticker.toLowerCase().includes(q) ||
        co.name.toLowerCase().includes(q) ||
        SECTOR_LABELS[co.sector].toLowerCase().includes(q)
      );
    });
  }, [sim.companyOrder, sim.companies, sim.watchlist, sectorFilter, screenerPreset, searchQuery]);

  const handleBuy = useCallback((ticker: string, shares: number): string | null => {
    const prev = simRef.current;
    const res = buyShares(prev, ticker, shares);
    if (!res.ok) {
      return res.error ?? "Order failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    return null;
  }, []);

  const handleSell = useCallback((ticker: string, shares: number): string | null => {
    const prev = simRef.current;
    const res = sellShares(prev, ticker, shares);
    if (!res.ok) {
      return res.error ?? "Order failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    return null;
  }, []);

  const handleBuyEtf = useCallback((shares: number): string | null => {
    const res = buyEtfShares(simRef.current, shares);
    if (!res.ok) {
      return res.error ?? "ETF order failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    return null;
  }, []);

  const handleSellEtf = useCallback((shares: number): string | null => {
    const res = sellEtfShares(simRef.current, shares);
    if (!res.ok) {
      return res.error ?? "ETF sell failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    return null;
  }, []);

  const handlePlaceLimitOrder = useCallback(
    (params: {
      ticker: string;
      side: "BUY" | "SELL";
      shares: number;
      limitPriceCents: number;
    }): string | null => {
      const res = placeLimitOrder(simRef.current, params);
      if (!res.ok) {
        return res.error ?? "Could not place limit order.";
      }
      simRef.current = res.state;
      setSim(res.state);
      return null;
    },
    []
  );

  const handleCancelLimitOrder = useCallback((orderId: string) => {
    const updated = cancelLimitOrder(simRef.current, orderId);
    simRef.current = updated;
    setSim(updated);
  }, []);

  const handleSaveThesis = useCallback((ticker: string, note: string) => {
    const updated = setPositionThesis(simRef.current, ticker, note);
    simRef.current = updated;
    setSim(updated);
  }, []);

  const handleToggleWatchlist = useCallback((ticker: string) => {
    const updated = toggleWatchlistTicker(simRef.current, ticker);
    simRef.current = updated;
    setSim(updated);
  }, []);

  const openDeskTab = useCallback((tab: DeskSubTab) => {
    setDeskTab(tab);
    if (tab === "filings") {
      setHasInspectedFilings(true);
    }
  }, []);

  const navigateMobileTab = (nextTab: MobileTab) => {
    if (nextTab !== "desk") {
      setLastNonDeskTab(nextTab);
    } else if (
      typeof window !== "undefined" &&
      window.innerWidth < 1024 &&
      mobileTabRef.current !== "desk" &&
      window.location.hash !== "#desk"
    ) {
      window.history.pushState({ fpTab: "desk" }, "", "#desk");
    }
    setMobileTab(nextTab);
  };

  const selectCompany = (ticker: string, openFilings = false) => {
    setSelectedTicker(ticker);
    if (openFilings) {
      openDeskTab("filings");
    }
    if (mobileTabRef.current !== "desk") {
      setLastNonDeskTab(mobileTabRef.current);
      if (
        typeof window !== "undefined" &&
        window.innerWidth < 1024 &&
        window.location.hash !== "#desk"
      ) {
        window.history.pushState({ fpTab: "desk" }, "", "#desk");
      }
    }
    setMobileTab("desk");
  };

  const handleMobileBackFromDesk = () => {
    const target = lastNonDeskTabRef.current;
    setMobileTab(target);
    if (typeof window !== "undefined" && window.location.hash === "#desk") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  };

  const handleDeskTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = DESK_TABS[(idx + 1) % DESK_TABS.length];
      openDeskTab(next.id);
      document.getElementById(`desk-tab-${next.id}`)?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = DESK_TABS[(idx - 1 + DESK_TABS.length) % DESK_TABS.length];
      openDeskTab(prevTab.id);
      document.getElementById(`desk-tab-${prevTab.id}`)?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      openDeskTab(DESK_TABS[0].id);
      document.getElementById(`desk-tab-${DESK_TABS[0].id}`)?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      const last = DESK_TABS[DESK_TABS.length - 1];
      openDeskTab(last.id);
      document.getElementById(`desk-tab-${last.id}`)?.focus();
    }
  };

  const openSettings = useCallback(() => {
    setSpeed(0);
    setSettingsOpen(true);
  }, []);

  // Desktop keyboard shortcuts (safely ignored inside form fields or while modals are open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (onboardingPhase !== "DONE" || settingsOpen || afkBriefing !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        e.key === " " &&
        target &&
        (target.tagName === "BUTTON" ||
          target.tagName === "A" ||
          target.getAttribute("role") === "button" ||
          target.getAttribute("role") === "tab" ||
          target.getAttribute("role") === "radio")
      ) {
        return;
      }

      if (e.key === " ") {
        e.preventDefault();
        setSpeed((prev) => (prev === 0 ? 1 : 0));
      } else if (e.key === "." || e.key === "n" || e.key === "N") {
        e.preventDefault();
        advanceOneDay();
      } else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "1") {
        e.preventDefault();
        openDeskTab("trade");
      } else if (e.key === "2") {
        e.preventDefault();
        openDeskTab("filings");
      } else if (e.key === "3") {
        e.preventDefault();
        openDeskTab("portfolio");
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        openSettings();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onboardingPhase, settingsOpen, afkBriefing, advanceOneDay, openDeskTab, openSettings]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-[#EDF2F7]">
      {/* Compact Top Terminal Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-1.5 px-2.5 sm:gap-3 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <BrandMark className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
              <span className="whitespace-nowrap text-[13px] font-semibold tracking-tight text-white sm:text-base">
                FolioPulse
              </span>
            </div>
            <button
              type="button"
              onClick={openSettings}
              title="Open Settings to switch mode or manage saves"
              className="hidden items-center gap-1.5 border-l border-white/[0.08] pl-3 text-xs text-[#9AA5B4] transition-colors hover:text-white md:inline-flex"
            >
              {gameMode === "ACADEMY" ? (
                <GraduationCap className="h-3.5 w-3.5 text-accent" />
              ) : (
                <Compass className="h-3.5 w-3.5 text-accent" />
              )}
              <span>{gameMode === "ACADEMY" ? "Academy Mode" : "Sandbox Mode"}</span>
            </button>
            <span className="hidden items-center gap-1.5 border-l border-white/[0.08] pl-3 text-xs lg:inline-flex">
              <span className="text-[#8B95A5]">Macro:</span>
              <span className={`font-medium ${MACRO_LABELS[sim.macroPhase].tone}`}>
                {MACRO_LABELS[sim.macroPhase].label}
              </span>
            </span>
            {sim.scenarioId && sim.scenarioId !== "STANDARD" && (
              <span className="hidden items-center rounded bg-accent/15 px-2 py-0.5 font-mono text-[10px] font-medium text-accent xl:inline-flex">
                {getScenarioConfig(sim.scenarioId).shortLabel} Challenge
              </span>
            )}
          </div>

          {/* Clock, Speed Controls & Unified Settings */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            <div className="whitespace-nowrap text-right font-mono tabular-nums">
              <div className="text-[10px] text-[#EDF2F7] sm:text-xs">
                Y{cal.year} Q{cal.quarter} D{cal.dayOfQuarter}
              </div>
              <div className="hidden text-[11px] text-[#8B95A5] sm:block">
                Rate {(sim.interestRateBps / 100).toFixed(2)}%
              </div>
            </div>

            <div
              className="flex items-center rounded-md border border-white/[0.08] bg-surface p-0.5"
              role="group"
              aria-label="Simulation speed controls"
            >
              {(
                [
                  { spd: 0, label: "Pause", shortLabel: "Pause" },
                  { spd: 1, label: "1× speed", shortLabel: "1×" },
                  { spd: 2, label: "2× speed", shortLabel: "2×" },
                  { spd: 4, label: "4× speed", shortLabel: "4×" },
                ] as const
              ).map(({ spd, label, shortLabel }) => {
                const active = speed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSpeed(spd)}
                    aria-label={label}
                    className={`flex min-h-[34px] min-w-[28px] items-center justify-center gap-1 rounded px-1.5 font-mono text-[11px] transition-colors sm:min-h-[30px] sm:px-2 ${
                      active
                        ? "bg-accent font-semibold text-[#081018]"
                        : "text-[#8B95A5] hover:text-white"
                    }`}
                  >
                    {spd === 0 ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span className="hidden sm:inline">Pause</span>
                      </>
                    ) : (
                      <span>{shortLabel}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={advanceOneDay}
              title="Advance 1 trading day"
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-surface px-2 font-mono text-[11px] text-[#EDF2F7] transition-colors hover:bg-elevated sm:min-h-[32px] sm:px-2.5"
            >
              <StepForward className="h-3 w-3 text-accent" />
              <span>+1d</span>
            </button>

            {sim.clock.mode === "AFK_LIVING" && (
              <button
                type="button"
                onClick={handleSimulateAfk}
                title="Simulate 12 hours away in Living Market (AFK) mode"
                className="hidden min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-accent/35 bg-accent/10 px-2 font-mono text-[11px] text-accent transition-colors hover:bg-accent/20 sm:inline-flex"
              >
                <Clock className="h-3 w-3" />
                <span>+12h AFK</span>
              </button>
            )}

            <button
              type="button"
              onClick={openSettings}
              aria-label="Settings"
              title="Settings"
              className="inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-surface px-2 text-xs text-[#C2CBD8] transition-colors hover:bg-elevated hover:text-white sm:min-h-[32px] sm:px-2.5"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {gameMode === "ACADEMY" && onboardingPhase === "DONE" && (
        <AcademyMissionBar progress={academyProgress} />
      )}

      {/* Main Responsive Workspace */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col pb-20 lg:grid lg:grid-cols-12 lg:pb-0">
        {/* LEFT RAIL: Net Worth + 24-Company Market Watchlist */}
        <aside
          className={`border-white/[0.07] lg:col-span-3 lg:flex lg:max-h-[calc(100vh-3.5rem)] lg:flex-col lg:border-r ${
            mobileTab === "portfolio" || mobileTab === "market" ? "flex flex-col" : "hidden"
          }`}
        >
          {/* Net Worth Hero Strip */}
          <div
            className={`border-b border-white/[0.07] px-5 py-4 ${
              mobileTab === "market" ? "hidden lg:block" : "block"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
                Total Net Worth
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  summary.totalReturnPct >= 0 ? "text-gain" : "text-loss"
                }`}
              >
                {summary.totalReturnPct >= 0 ? "+" : ""}
                {summary.totalReturnPct.toFixed(2)}%
              </span>
            </div>
            <div className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white tabular-nums">
              {formatBaseMoney(summary.totalNetWorthCents, false, currency)}
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-3 text-xs">
              <div>
                <div className="text-[#8B95A5]">Cash Reserve</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(summary.cashCents, false, currency)}
                </div>
              </div>
              <div>
                <div className="text-[#8B95A5]">Invested Equity</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(summary.investedValueCents, false, currency)}
                </div>
              </div>
            </div>

            {/* FPX 24 Market Benchmark & Alpha Strip */}
            <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 font-mono text-[11px] tabular-nums">
              <span className="text-[#8B95A5]">
                FPX 24{" "}
                <span className={summary.benchmarkReturnPct >= 0 ? "text-gain" : "text-loss"}>
                  {summary.benchmarkReturnPct >= 0 ? "+" : ""}
                  {summary.benchmarkReturnPct.toFixed(2)}%
                </span>
              </span>
              <span className={summary.alphaPct >= 0 ? "text-accent" : "text-warn"}>
                Alpha {summary.alphaPct >= 0 ? "+" : ""}
                {summary.alphaPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {/* Mobile-Only Portfolio Summary when on Portfolio Tab */}
          {mobileTab === "portfolio" && (
            <div className="px-5 py-5 lg:hidden">
              <PortfolioView
                sim={sim}
                summary={summary}
                onSelectTicker={selectCompany}
                onBuyEtf={handleBuyEtf}
                onSellEtf={handleSellEtf}
                onCancelLimitOrder={handleCancelLimitOrder}
                currency={currency}
              />
            </div>
          )}

          {/* Market Watchlist (Always visible on Desktop; Mobile on Market tab) */}
          <div
            className={`flex flex-1 flex-col overflow-hidden ${
              mobileTab === "portfolio" ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="space-y-2 border-b border-white/[0.07] px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8B95A5]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 24 tickers or sectors..."
                  aria-label="Search companies"
                  className="w-full rounded-md border border-white/[0.08] bg-surface py-1.5 pl-8 pr-3 text-xs text-white placeholder-[#7A8494] focus:border-accent focus:outline-none"
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Sector filter"
              >
                {SECTOR_PILLS.map((sec) => {
                  const active = sectorFilter === sec.id;
                  const label =
                    sec.id === "PINNED" && pinnedWatchlist.length > 0
                      ? `Pinned (${pinnedWatchlist.length})`
                      : sec.shortLabel;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSectorFilter(sec.id)}
                      className={`rounded px-2 py-0.5 text-[11px] transition-colors ${
                        active
                          ? "bg-elevated font-medium text-white"
                          : "text-[#8B95A5] hover:text-[#EDF2F7]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Fundamental Screener Presets */}
              <div className="border-t border-white/[0.06] pt-2">
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-[#7A8494]">
                  <span className="inline-flex items-center gap-1">
                    <Filter className="h-2.5 w-2.5 text-accent" />
                    Screener
                  </span>
                  {screenerPreset !== "ALL" && (
                    <span className="font-mono text-accent">{filteredTickers.length} match</span>
                  )}
                </div>
                <div
                  className="flex flex-wrap items-center gap-1"
                  role="group"
                  aria-label="Fundamental screener filter"
                >
                  {SCREENER_PRESETS.map((preset) => {
                    const active = screenerPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        title={preset.description}
                        onClick={() => setScreenerPreset(preset.id)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                          active
                            ? "bg-accent/20 font-semibold text-accent"
                            : "bg-surface/60 text-[#8B95A5] hover:text-[#EDF2F7]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
              {filteredTickers.map((ticker) => {
                const co = sim.companies[ticker];
                const isSelected = co.ticker === activeCompany.ticker;
                const isPinned = pinnedWatchlist.includes(ticker);
                const held = sim.portfolio.positions[ticker];
                const screenerBadge = getScreenerMetricBadge(co, screenerPreset);
                const chg =
                  co.status === "ACTIVE" && co.prevDayPriceCents > 0
                    ? ((co.priceCents - co.prevDayPriceCents) / co.prevDayPriceCents) * 100
                    : 0;
                const pos = chg >= 0;

                return (
                  <div
                    key={ticker}
                    className={`flex w-full items-center transition-colors ${
                      isSelected ? "bg-surface" : "hover:bg-surface/40"
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={isPinned ? `Unpin ${co.ticker}` : `Pin ${co.ticker}`}
                      aria-pressed={isPinned}
                      onClick={() => handleToggleWatchlist(ticker)}
                      className="flex shrink-0 items-center justify-center py-2.5 pl-3 pr-1.5 text-[#6E7888] transition-colors hover:text-accent"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isPinned ? "fill-accent text-accent" : ""
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => selectCompany(ticker)}
                      className="flex min-w-0 flex-1 items-center justify-between py-2.5 pl-1 pr-4 text-left"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-white">
                            {co.ticker}
                          </span>
                          {held && (
                            <span className="font-mono text-[10px] text-accent">
                              {held.shares}sh
                            </span>
                          )}
                          {screenerBadge && (
                            <span className="rounded bg-accent/15 px-1 py-0.5 font-mono text-[9px] text-accent">
                              {screenerBadge}
                            </span>
                          )}
                          {co.status === "BANKRUPT" && (
                            <span className="font-mono text-[10px] text-loss">BANKRUPT</span>
                          )}
                        </div>
                        <div className="truncate text-xs text-[#9AA5B4]">{co.name}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-sm text-white">
                          {formatBaseMoney(co.priceCents, false, currency)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            co.status === "BANKRUPT"
                              ? "text-loss"
                              : pos
                              ? "text-gain"
                              : "text-loss"
                          }`}
                        >
                          {co.status === "BANKRUPT"
                            ? "Halted"
                            : `${pos ? "+" : ""}${chg.toFixed(2)}%`}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}

              {filteredTickers.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-[#8B95A5]">
                  {sectorFilter === "PINNED" && pinnedWatchlist.length === 0
                    ? "No pinned tickers yet. Tap the star beside any company to pin it here."
                    : screenerPreset !== "ALL"
                    ? "No companies match the active screener & sector filters."
                    : `No companies match "${searchQuery}".`}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER DESK: Active Company Chart, Fundamentals, Trade, Filings & Portfolio */}
        <section
          className={`px-4 py-4 sm:px-6 lg:col-span-5 lg:block lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto lg:px-6 ${
            mobileTab === "desk" ? "block" : "hidden"
          }`}
        >
          {/* Subtle Mobile Back Navigation */}
          <div className="mb-2.5 lg:hidden">
            <button
              type="button"
              onClick={handleMobileBackFromDesk}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9AA5B4] transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-accent" />
              <span>Back to {NON_DESK_LABELS[lastNonDeskTab]}</span>
            </button>
          </div>

          {/* Company Header (Side-by-side title + price for clean above-the-fold density) */}
          <div className="border-b border-white/[0.07] pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-white sm:text-xl">
                    {activeCompany.name}
                  </h1>
                  <span className="shrink-0 font-mono text-xs text-[#8B95A5]">
                    {activeCompany.ticker}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#8B95A5]">
                  {SECTOR_LABELS[activeCompany.sector]} · Founded {activeCompany.foundedYear}
                </p>
                {activeCompany.status === "ACTIVE" && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[#C2CBD8]">
                      <Calendar className="h-2.5 w-2.5 text-accent" />
                      Earnings in {earningsCountdown.daysRemaining}d ({earningsCountdown.nextQuarterLabel})
                    </span>
                    {activeCompanyYieldPct > 0 && (
                      <span className="rounded bg-gain/10 px-1.5 py-0.5 text-gain">
                        Ex-Div in {earningsCountdown.daysRemaining}d · {activeCompanyYieldPct.toFixed(1)}% yield
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 text-right font-mono tabular-nums">
                <div className="text-xl font-semibold text-white sm:text-2xl">
                  {formatBaseMoney(activeCompany.priceCents, false, currency)}
                </div>
                <div
                  className={`mt-0.5 inline-flex items-center gap-1 text-xs ${
                    activeCompany.status === "BANKRUPT"
                      ? "text-loss"
                      : dayChangePct >= 0
                      ? "text-gain"
                      : "text-loss"
                  }`}
                >
                  {activeCompany.status === "BANKRUPT" ? (
                    <span>Bankrupt</span>
                  ) : (
                    <>
                      {dayChangePct >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {dayChangePct >= 0 ? "+" : ""}
                        {dayChangePct.toFixed(2)}%
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A3AEBE]">
              {activeCompany.tagline}
            </p>
          </div>

          {/* Interactive Price Chart */}
          <div className="mt-4">
            <PriceChart
              key={activeCompany.ticker}
              ticker={activeCompany.ticker}
              priceHistory={activeCompany.priceHistory}
              isBankrupt={activeCompany.status === "BANKRUPT"}
              currency={currency}
            />
          </div>

          {/* Hairline Fundamental Strip */}
          {latestReport && (
            <div className="mt-4 grid grid-cols-2 gap-y-2.5 border-y border-white/[0.07] py-3 sm:grid-cols-4 sm:divide-x sm:divide-white/[0.07]">
              <div className="sm:pr-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">P/E Ratio</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-white tabular-nums">
                  {latestReport.peRatio !== null ? `${latestReport.peRatio.toFixed(1)}x` : "N/A"}
                </div>
              </div>
              <div className="sm:px-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Debt / Eq</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                    latestReport.debtToEquity >= 1.8 ? "text-warn" : "text-white"
                  }`}
                >
                  {latestReport.debtToEquity.toFixed(2)}x
                </div>
              </div>
              <div className="sm:px-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Rev YoY</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                    latestReport.revenueGrowthYoYPct >= 0 ? "text-gain" : "text-loss"
                  }`}
                >
                  {latestReport.revenueGrowthYoYPct >= 0 ? "+" : ""}
                  {latestReport.revenueGrowthYoYPct.toFixed(1)}%
                </div>
              </div>
              <div className="sm:pl-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Div / Sh</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-white tabular-nums">
                  {latestReport.dividendPerShareCents > 0
                    ? formatBaseMoney(latestReport.dividendPerShareCents, false, currency)
                    : "None"}
                </div>
              </div>
            </div>
          )}

          {/* Desk Sub-Tabs: Trade | Quarterly Filings | Portfolio */}
          <div className="mt-4 border-b border-white/[0.08]">
            <div
              className="flex items-center gap-6"
              role="tablist"
              aria-label="Company desk sections"
            >
              {DESK_TABS.map((tab, idx) => {
                const active = deskTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`desk-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls={`desk-panel-${tab.id}`}
                    onClick={() => openDeskTab(tab.id)}
                    onKeyDown={(e) => handleDeskTabKeyDown(e, idx)}
                    className={`border-b-2 pb-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-accent text-white"
                        : "border-transparent text-[#8B95A5] hover:text-[#EDF2F7]"
                    }`}
                  >
                    {tab.label}
                    {tab.id === "portfolio" && sim.portfolio.lossAutopsies.length > 0 && (
                      <span className="ml-1.5 rounded bg-warn/20 px-1.5 py-0.5 font-mono text-[10px] text-warn">
                        {sim.portfolio.lossAutopsies.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id={`desk-panel-${deskTab}`}
            role="tabpanel"
            aria-labelledby={`desk-tab-${deskTab}`}
            className="mt-4"
          >
            {deskTab === "trade" && (
              <TradePanel
                key={activeCompany.ticker}
                company={activeCompany}
                position={sim.portfolio.positions[activeCompany.ticker]}
                cashCents={sim.portfolio.cashCents}
                currentDay={sim.currentDay}
                taxConfig={sim.taxConfig}
                taxLossCarryforwardCents={sim.portfolio.taxLossCarryforwardCents ?? 0}
                limitOrders={sim.portfolio.limitOrders ?? []}
                onBuy={handleBuy}
                onSell={handleSell}
                onPlaceLimitOrder={handlePlaceLimitOrder}
                onCancelLimitOrder={handleCancelLimitOrder}
                onSaveThesis={handleSaveThesis}
                currency={currency}
              />
            )}
            {deskTab === "filings" && <QuarterlyFilings company={activeCompany} currency={currency} />}
            {deskTab === "portfolio" && (
              <PortfolioView
                sim={sim}
                summary={summary}
                onSelectTicker={selectCompany}
                onBuyEtf={handleBuyEtf}
                onSellEtf={handleSellEtf}
                onCancelLimitOrder={handleCancelLimitOrder}
                currency={currency}
              />
            )}
          </div>
        </section>

        {/* RIGHT RAIL: In-Game Internet & Information Warfare Browser */}
        <aside
          className={`border-white/[0.07] lg:col-span-4 lg:flex lg:max-h-[calc(100vh-3.5rem)] lg:flex-col lg:border-l ${
            mobileTab === "wire" ? "flex flex-col" : "hidden"
          }`}
        >
          <WireBrowser
            wireItems={sim.wireItems}
            currentDay={sim.currentDay}
            selectedTicker={activeCompany.ticker}
            onInspectTicker={selectCompany}
            currency={currency}
            activeStoryArcs={sim.activeStoryArcs ?? []}
          />
        </aside>
      </main>

      {/* Mobile Native-Style Bottom Navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/[0.08] bg-canvas/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: "portfolio", label: "Portfolio", icon: Briefcase },
              { id: "market", label: "Market", icon: TrendingUp },
              { id: "desk", label: "Desk", icon: FileText },
              { id: "wire", label: "Wire", icon: Globe },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => navigateMobileTab(id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                  active ? "text-accent" : "text-[#8B95A5]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Guided Overlays */}
      {onboardingPhase === "MODE_SELECT" && (
        <OnboardingModal
          isFirstLaunch={isFirstLaunch}
          initialMode={pendingModeSelect}
          initialClockMode={sim.clock.mode}
          initialMaxOfflineDaysCap={sim.clock.maxOfflineDaysCap}
          initialPaceMultiplier={paceMultiplier}
          initialCurrency={currency}
          initialScenarioId={sim.scenarioId ?? "STANDARD"}
          onStart={handleLaunchSession}
          onImportSave={handleImportSave}
          onClose={isFirstLaunch ? undefined : () => setOnboardingPhase("DONE")}
        />
      )}
      {settingsOpen && (
        <SettingsModal
          gameMode={gameMode}
          scenarioId={sim.scenarioId ?? "STANDARD"}
          calendarLabel={`Y${cal.year} Q${cal.quarter} D${cal.dayOfQuarter}`}
          clockMode={sim.clock.mode}
          maxOfflineDaysCap={sim.clock.maxOfflineDaysCap}
          paceMultiplier={paceMultiplier}
          currency={currency}
          taxConfig={resolveTaxConfig(sim.taxConfig)}
          autoDrip={Boolean(sim.portfolio.autoDrip)}
          lastSavedAtMs={lastSavedAtMs}
          onUpdateClock={handleUpdateClock}
          onUpdatePace={handleUpdatePace}
          onUpdateCurrency={handleUpdateCurrency}
          onToggleTaxes={handleToggleTaxes}
          onToggleAutoDrip={handleToggleAutoDrip}
          onSwitchMode={handleSwitchMode}
          onExportSave={handleExportSave}
          onImportSave={handleImportSave}
          onClearAllData={handleClearAllData}
          onReplayTour={handleReplayTour}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {onboardingPhase === "CRASH_COURSE" && (
        <CrashCourseModal
          onComplete={() => setOnboardingPhase("DESK_TOUR")}
          onSkip={() => setOnboardingPhase("DESK_TOUR")}
        />
      )}
      {onboardingPhase === "DESK_TOUR" && (
        <DeskTourModal onFinish={() => setOnboardingPhase("DONE")} />
      )}
      {afkBriefing && (
        <AfkBriefingModal briefing={afkBriefing} onDismiss={() => setAfkBriefing(null)} currency={currency} />
      )}
    </div>
  );
}
