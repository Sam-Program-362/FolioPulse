"use client";

import { useEffect, useRef, useState } from "react";
import {
  Clock,
  Coins,
  Compass,
  Flame,
  GraduationCap,
  Map,
  Shield,
  Sliders,
  Upload,
  X,
} from "lucide-react";
import { CURRENCY_CONFIGS, formatBaseMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from "@/engine/currency";
import { MARKET_SCENARIOS } from "@/engine/scenariosAndScorecard";
import type { ClockMode, ScenarioId } from "@/engine/types";
import type { GameMode } from "@/engine/academy";
import { BrandMark } from "./BrandMark";

export interface SessionLaunchConfig {
  mode: GameMode;
  clockMode: ClockMode;
  maxOfflineDaysCap: number | null;
  paceMultiplier: 0.5 | 1 | 2;
  /** undefined = random $8,000-$15,000 */
  startingCashCents?: number;
  startCrashCourse: boolean;
  startDeskTour: boolean;
  currency: CurrencyCode;
  scenarioId: ScenarioId;
}

interface OnboardingModalProps {
  isFirstLaunch: boolean;
  initialMode: GameMode;
  initialClockMode?: ClockMode;
  initialMaxOfflineDaysCap?: number | null;
  initialPaceMultiplier?: 0.5 | 1 | 2;
  initialCurrency?: CurrencyCode;
  initialScenarioId?: ScenarioId;
  onStart: (config: SessionLaunchConfig) => void;
  onImportSave?: (rawJson: string) => string | null;
  onClose?: () => void;
}

const CAP_OPTIONS: { label: string; value: number | null; note: string }[] = [
  { label: "15 Days", value: 15, note: "Light catch-up" },
  { label: "60 Days (Default)", value: 60, note: "Max 1 quarter" },
  { label: "120 Days", value: 120, note: "Max 2 quarters" },
  { label: "Uncapped", value: null, note: "Hardcore realism" },
];

const CAPITAL_OPTIONS: { label: string; value: number | undefined }[] = [
  { label: "Random ($8k–$15k)", value: undefined },
  { label: "$5,000", value: 500_000 },
  { label: "$10,000", value: 1_000_000 },
  { label: "$25,000", value: 2_500_000 },
];

const PACE_OPTIONS: { label: string; value: 0.5 | 1 | 2 }[] = [
  { label: "Patient (24s/day)", value: 0.5 },
  { label: "Standard (12s/day)", value: 1 },
  { label: "Fast (6s/day)", value: 2 },
];

export function OnboardingModal({
  isFirstLaunch,
  initialMode,
  initialClockMode = "ACTIVE_ONLY",
  initialMaxOfflineDaysCap = 60,
  initialPaceMultiplier = 1,
  initialCurrency = "USD",
  initialScenarioId = "STANDARD",
  onStart,
  onImportSave,
  onClose,
}: OnboardingModalProps) {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [clockMode, setClockMode] = useState<ClockMode>(initialClockMode);
  const [maxOfflineDaysCap, setMaxOfflineDaysCap] = useState<number | null>(
    initialMaxOfflineDaysCap
  );
  const [paceMultiplier, setPaceMultiplier] = useState<0.5 | 1 | 2>(initialPaceMultiplier);
  const [startingCashCents, setStartingCashCents] = useState<number | undefined>(undefined);
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [scenarioId, setScenarioId] = useState<ScenarioId>(initialScenarioId);
  const [includeSandboxTour, setIncludeSandboxTour] = useState<boolean>(isFirstLaunch);
  const [ioStatus, setIoStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (isFirstLaunch || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFirstLaunch, onClose]);

  const handleLaunch = (skipCourse = false) => {
    onStart({
      mode: selectedMode,
      clockMode,
      maxOfflineDaysCap: clockMode === "AFK_LIVING" ? maxOfflineDaysCap : 60,
      paceMultiplier: selectedMode === "SANDBOX" ? paceMultiplier : 1,
      startingCashCents: selectedMode === "SANDBOX" ? startingCashCents : undefined,
      startCrashCourse: selectedMode === "ACADEMY" && !skipCourse,
      startDeskTour: selectedMode === "SANDBOX" ? includeSandboxTour : false,
      currency,
      scenarioId,
    });
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onImportSave) return;
    if (file.size > 5 * 1024 * 1024) {
      setIoStatus({ kind: "err", text: "Save file exceeds the 5 MB safety limit." });
      return;
    }
    try {
      const text = await file.text();
      const err = onImportSave(text);
      if (err) {
        setIoStatus({ kind: "err", text: err });
      } else {
        setIoStatus({ kind: "ok", text: "Save imported successfully." });
      }
    } catch {
      setIoStatus({ kind: "err", text: "Could not read the selected file." });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-lg border border-white/[0.1] bg-[#0F141D] p-4 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <BrandMark className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
              <span className="text-sm font-semibold tracking-tight text-white">FolioPulse</span>
            </div>
            <h2
              id="onboarding-title"
              className="mt-1.5 text-base font-semibold tracking-tight text-white sm:text-xl"
            >
              {isFirstLaunch ? "Choose How You Want to Play" : "Start New Session"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#9AA5B4]">
              A fictional fundamental-investing simulator. Research filings, filter out Paid PR and
              rumors, and grow your portfolio over compressed market quarters.
            </p>
          </div>

          {!isFirstLaunch && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close session setup"
              className="rounded p-1.5 text-[#8B95A5] hover:bg-surface hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Mode Comparison: Academy vs Sandbox */}
        <div
          className="mt-3.5 grid gap-2.5 sm:mt-4 sm:grid-cols-2 sm:gap-3"
          role="radiogroup"
          aria-label="Game mode selection"
        >
          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === "ACADEMY"}
            onClick={() => setSelectedMode("ACADEMY")}
            className={`rounded-md border p-3.5 text-left transition-colors sm:p-4 ${
              selectedMode === "ACADEMY"
                ? "border-accent bg-accent/10"
                : "border-white/[0.08] bg-surface/60 hover:border-white/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                <GraduationCap className="h-4 w-4 text-accent" />
                Academy Mode
              </span>
              <span className="rounded bg-accent/20 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                Recommended
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#B4BECC]">
              Best if you&apos;re new to investing. Includes a skippable 4-card crash course, a
              guided desk tour, progressive missions, and Loss Autopsies culminating in a{" "}
              <span className="font-mono text-white">3× Net Worth</span> graduation goal.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === "SANDBOX"}
            onClick={() => setSelectedMode("SANDBOX")}
            className={`rounded-md border p-3.5 text-left transition-colors sm:p-4 ${
              selectedMode === "SANDBOX"
                ? "border-accent bg-accent/10"
                : "border-white/[0.08] bg-surface/60 hover:border-white/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                <Compass className="h-4 w-4 text-[#C2CBD8]" />
                Sandbox Mode
              </span>
              <span className="font-mono text-[10px] text-[#8B95A5]">Open-Ended</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#B4BECC]">
              Pure open-ended market with zero missions or guardrails. Customize your starting
              capital, time pace, and offline AFK rules freely.
            </p>
          </button>
        </div>

        {/* Market Challenge Scenario (Both Modes) */}
        <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <Flame className="h-3.5 w-3.5 text-accent" />
              Market Challenge Scenario
            </div>
            <span className="font-mono text-[10px] text-[#8B95A5]">
              {MARKET_SCENARIOS.find((s) => s.id === scenarioId)?.shortLabel}
            </span>
          </div>
          <div
            className="grid gap-2 sm:grid-cols-2"
            role="radiogroup"
            aria-label="Market challenge scenario"
          >
            {MARKET_SCENARIOS.map((sc) => {
              const active = scenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setScenarioId(sc.id)}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? "border-accent/60 bg-elevated text-white"
                      : "border-white/[0.08] bg-surface/50 text-[#9AA5B4] hover:border-white/20 hover:text-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{sc.name}</span>
                    {sc.id !== "STANDARD" && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[9px] font-medium text-accent">
                        Challenge
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[#8B95A5]">
                    {sc.tagline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Cycle Preference (Both Modes) */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-3.5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Clock className="h-3.5 w-3.5 text-accent" />
            Market Clock Behavior
          </div>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Clock behavior">
            <button
              type="button"
              aria-pressed={clockMode === "ACTIVE_ONLY"}
              onClick={() => setClockMode("ACTIVE_ONLY")}
              className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                clockMode === "ACTIVE_ONLY"
                  ? "border-accent/60 bg-elevated text-white"
                  : "border-white/[0.08] bg-surface/50 text-[#9AA5B4] hover:text-white"
              }`}
            >
              <div className="font-semibold">Active-Only (Default)</div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Time only moves while the app is open. Nothing happens while you&apos;re away.
              </div>
            </button>
            <button
              type="button"
              aria-pressed={clockMode === "AFK_LIVING"}
              onClick={() => setClockMode("AFK_LIVING")}
              className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                clockMode === "AFK_LIVING"
                  ? "border-accent/60 bg-elevated text-white"
                  : "border-white/[0.08] bg-surface/50 text-[#9AA5B4] hover:text-white"
              }`}
            >
              <div className="font-semibold">Living Market (AFK)</div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Market continues while you&apos;re away (with a safe cap) and briefs you on return.
              </div>
            </button>
          </div>

          {clockMode === "AFK_LIVING" && (
            <div className="rounded-md border border-white/[0.07] bg-surface/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C2CBD8]">
                <Shield className="h-3.5 w-3.5 text-accent" />
                Max Offline Cap (protects your portfolio if you leave for days)
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={maxOfflineDaysCap === opt.value}
                    onClick={() => setMaxOfflineDaysCap(opt.value)}
                    className={`rounded border px-2.5 py-1 text-[11px] transition-colors ${
                      maxOfflineDaysCap === opt.value
                        ? "border-accent bg-accent/15 font-medium text-accent"
                        : "border-white/[0.08] bg-canvas text-[#8B95A5] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Display Currency (Both Modes) */}
        <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <Coins className="h-3.5 w-3.5 text-accent" />
              Display Currency
            </div>
            <span className="font-mono text-[11px] text-[#8B95A5]">
              {CURRENCY_CONFIGS[currency].name}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Display currency">
            {SUPPORTED_CURRENCIES.map((code) => {
              const cfg = CURRENCY_CONFIGS[code];
              const active = currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCurrency(code)}
                  className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    active
                      ? "border-accent bg-accent/15 font-semibold text-accent"
                      : "border-white/[0.08] bg-surface text-[#8B95A5] hover:text-white"
                  }`}
                >
                  {cfg.symbol} {cfg.code}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sandbox-Only Customization */}
        {selectedMode === "SANDBOX" && (
          <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-3.5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <Sliders className="h-3.5 w-3.5 text-accent" />
              Sandbox Customization
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-[11px] text-[#8B95A5]">Starting Capital</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CAPITAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value ?? "random"}
                      type="button"
                      aria-pressed={startingCashCents === opt.value}
                      onClick={() => setStartingCashCents(opt.value)}
                      className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors ${
                        startingCashCents === opt.value
                          ? "border-accent bg-accent/15 text-accent"
                          : "border-white/[0.08] bg-surface text-[#8B95A5] hover:text-white"
                      }`}
                    >
                      {opt.value === undefined ? (scenarioId === "DIVIDEND_RETIREMENT" ? `Scenario Default (${formatBaseMoney(2_500_000, true, currency)})` : `Random (${formatBaseMoney(800_000, true, currency)}–${formatBaseMoney(1_500_000, true, currency)})`) : formatBaseMoney(opt.value, false, currency)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8B95A5]">1× Time Pace</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {PACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={paceMultiplier === opt.value}
                      onClick={() => setPaceMultiplier(opt.value)}
                      className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors ${
                        paceMultiplier === opt.value
                          ? "border-accent bg-accent/15 text-accent"
                          : "border-white/[0.08] bg-surface text-[#8B95A5] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-white/[0.07] bg-surface/50 px-3 py-2 text-xs text-[#C2CBD8]">
              <input
                type="checkbox"
                checked={includeSandboxTour}
                onChange={(e) => setIncludeSandboxTour(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-white/20 bg-canvas accent-[#38BDF8]"
              />
              <Map className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span>Show quick 4-step interface tour on launch (skippable anytime)</span>
            </label>
          </div>
        )}

        {/* First-Launch Save Restore */}
        {isFirstLaunch && onImportSave && (
          <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#8B95A5]">
                Returning from another device?
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelected}
                className="hidden"
                aria-label="Import FolioPulse JSON save file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-surface px-3 py-1.5 text-xs text-[#EDF2F7] transition-colors hover:bg-elevated"
              >
                <Upload className="h-3.5 w-3.5 text-accent" />
                Import Save (.json)
              </button>
            </div>
            {ioStatus && (
              <p
                role="status"
                className={`text-xs ${ioStatus.kind === "ok" ? "text-gain" : "text-loss"}`}
              >
                {ioStatus.text}
              </p>
            )}
          </div>
        )}

        {/* Primary Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
          {selectedMode === "ACADEMY" ? (
            <button
              type="button"
              onClick={() => handleLaunch(true)}
              className="text-xs text-[#8B95A5] hover:text-white"
            >
              Skip Crash Course &amp; Enter Terminal
            </button>
          ) : (
            <span className="text-[11px] text-[#8B95A5]">
              You can switch modes or replay the tour anytime in Settings.
            </span>
          )}

          <button
            type="button"
            onClick={() => handleLaunch(false)}
            className="rounded-md bg-accent px-5 py-2 text-xs font-semibold text-[#081018] transition-opacity hover:opacity-90 sm:text-sm"
          >
            {selectedMode === "ACADEMY"
              ? "Start Academy Mode"
              : "Launch Sandbox Market"}
          </button>
        </div>
      </div>
    </div>
  );
}
