"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Compass,
  Coins,
  Download,
  GraduationCap,
  HardDrive,
  Keyboard,
  Map,
  Receipt,
  RefreshCw,
  Repeat,
  Shield,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { GameMode } from "@/engine/academy";
import { CURRENCY_CONFIGS, SUPPORTED_CURRENCIES, type CurrencyCode } from "@/engine/currency";
import { TAX_REGIMES_BY_CURRENCY } from "@/engine/taxes";
import { getScenarioConfig } from "@/engine/scenariosAndScorecard";
import type { ClockMode, ScenarioId, TaxConfig } from "@/engine/types";
import { BrandMark } from "./BrandMark";

interface SettingsModalProps {
  gameMode: GameMode;
  scenarioId?: ScenarioId;
  calendarLabel: string;
  clockMode: ClockMode;
  maxOfflineDaysCap: number | null;
  paceMultiplier: 0.5 | 1 | 2;
  currency: CurrencyCode;
  taxConfig: TaxConfig;
  autoDrip: boolean;
  lastSavedAtMs: number | null;
  onUpdateClock: (clockMode: ClockMode, maxOfflineDaysCap: number | null) => void;
  onUpdatePace: (pace: 0.5 | 1 | 2) => void;
  onUpdateCurrency: (currency: CurrencyCode) => void;
  onToggleTaxes: (enabled: boolean) => void;
  onToggleAutoDrip: (enabled: boolean) => void;
  onSwitchMode: (targetMode: GameMode) => void;
  onExportSave: () => void;
  onImportSave: (rawJson: string) => string | null;
  onClearAllData: () => Promise<void>;
  onReplayTour: () => void;
  onClose: () => void;
}

const CAP_OPTIONS: { label: string; value: number | null }[] = [
  { label: "15 Days", value: 15 },
  { label: "60 Days", value: 60 },
  { label: "120 Days", value: 120 },
  { label: "Uncapped", value: null },
];

const PACE_OPTIONS: { label: string; value: 0.5 | 1 | 2 }[] = [
  { label: "Patient (24s/d)", value: 0.5 },
  { label: "Standard (12s/d)", value: 1 },
  { label: "Fast (6s/d)", value: 2 },
];

export function SettingsModal({
  gameMode,
  scenarioId = "STANDARD",
  calendarLabel,
  clockMode,
  maxOfflineDaysCap,
  paceMultiplier,
  currency,
  taxConfig,
  autoDrip,
  lastSavedAtMs,
  onUpdateClock,
  onUpdatePace,
  onUpdateCurrency,
  onToggleTaxes,
  onToggleAutoDrip,
  onSwitchMode,
  onExportSave,
  onImportSave,
  onClearAllData,
  onReplayTour,
  onClose,
}: SettingsModalProps) {
  const [ioStatus, setIoStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleExportClick = () => {
    onExportSave();
    setIoStatus({ kind: "ok", text: "Exported .json save backup to your device." });
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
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

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearAllData();
    } finally {
      setClearing(false);
      setConfirmingClear(false);
    }
  };

  const oppositeMode: GameMode = gameMode === "ACADEMY" ? "SANDBOX" : "ACADEMY";
  const scenarioCfg = getScenarioConfig(scenarioId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto overscroll-contain rounded-lg border border-white/[0.1] bg-[#0F141D] p-4 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <BrandMark className="h-6 w-6 shrink-0" />
              <span className="text-xs font-semibold tracking-tight text-[#C2CBD8]">
                FolioPulse
              </span>
            </div>
            <h2
              id="settings-modal-title"
              className="mt-1.5 text-lg font-semibold tracking-tight text-white"
            >
              Settings
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded p-1.5 text-[#8B95A5] transition-colors hover:bg-surface hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Mode & Session */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium uppercase tracking-wider text-[#8B95A5]">
              Active Session
            </span>
            <span className="font-mono text-[11px] text-[#9AA5B4]">{calendarLabel}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-surface/60 px-3.5 py-3">
            <div className="flex items-center gap-2 text-xs text-white">
              {gameMode === "ACADEMY" ? (
                <GraduationCap className="h-4 w-4 text-accent" />
              ) : (
                <Compass className="h-4 w-4 text-accent" />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                  <span>{gameMode === "ACADEMY" ? "Academy Mode" : "Sandbox Mode"}</span>
                  {scenarioId !== "STANDARD" && (
                    <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                      {scenarioCfg.name}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8B95A5]">
                  {gameMode === "ACADEMY"
                    ? "Guided missions toward 3× Net Worth"
                    : "Open-ended market with custom rules"}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSwitchMode(oppositeMode)}
              className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Switch to {oppositeMode === "ACADEMY" ? "Academy" : "Sandbox"}
            </button>
          </div>
        </div>

        {/* 2. Clock & Simulation Pace (live settings) */}
        <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Clock className="h-3.5 w-3.5 text-accent" />
            Market Clock &amp; Pace
          </div>

          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Clock behavior">
            <button
              type="button"
              aria-pressed={clockMode === "ACTIVE_ONLY"}
              onClick={() => onUpdateClock("ACTIVE_ONLY", maxOfflineDaysCap)}
              className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                clockMode === "ACTIVE_ONLY"
                  ? "border-accent/60 bg-elevated text-white"
                  : "border-white/[0.08] bg-surface/50 text-[#9AA5B4] hover:text-white"
              }`}
            >
              <div className="font-semibold">Active-Only</div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Time only moves while the app is open.
              </div>
            </button>
            <button
              type="button"
              aria-pressed={clockMode === "AFK_LIVING"}
              onClick={() => onUpdateClock("AFK_LIVING", maxOfflineDaysCap ?? 60)}
              className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                clockMode === "AFK_LIVING"
                  ? "border-accent/60 bg-elevated text-white"
                  : "border-white/[0.08] bg-surface/50 text-[#9AA5B4] hover:text-white"
              }`}
            >
              <div className="font-semibold">Living Market (AFK)</div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Continues while away up to your offline cap.
              </div>
            </button>
          </div>

          {clockMode === "AFK_LIVING" && (
            <div className="rounded-md border border-white/[0.07] bg-surface/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C2CBD8]">
                <Shield className="h-3.5 w-3.5 text-accent" />
                Max Offline Cap
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={maxOfflineDaysCap === opt.value}
                    onClick={() => onUpdateClock("AFK_LIVING", opt.value)}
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

          <div>
            <div className="text-[11px] text-[#8B95A5]">1× Base Tick Pace</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PACE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={paceMultiplier === opt.value}
                  onClick={() => onUpdatePace(opt.value)}
                  className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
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

        {/* 3. Display Currency (Realistic FX Scaling) */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <Coins className="h-3.5 w-3.5 text-accent" />
              Display Currency
            </div>
            <span className="font-mono text-[11px] text-[#8B95A5]">
              {currency === "USD"
                ? "Base 1.00 USD"
                : `1 USD = ${CURRENCY_CONFIGS[currency].symbol}${CURRENCY_CONFIGS[currency].ratePerUsd}`}
            </span>
          </div>
          <div
            className="grid grid-cols-5 gap-1.5"
            role="radiogroup"
            aria-label="Display currency"
          >
            {SUPPORTED_CURRENCIES.map((code) => {
              const cfg = CURRENCY_CONFIGS[code];
              const active = currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdateCurrency(code)}
                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-2 font-mono text-xs transition-colors ${
                    active
                      ? "border-accent bg-accent/15 font-semibold text-accent"
                      : "border-white/[0.08] bg-surface/60 text-[#9AA5B4] hover:border-white/20 hover:text-white"
                  }`}
                >
                  <span className="text-sm">{cfg.symbol}</span>
                  <span className="mt-0.5 text-[10px]">{cfg.code}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#8B95A5]">
            Applies realistic FX scaling ({CURRENCY_CONFIGS[currency].name}) across all prices,
            filings, and portfolio totals without altering simulation math.
          </p>
        </div>

        {/* 3b. Realistic Taxes & Trade Friction */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <Receipt className="h-3.5 w-3.5 text-accent" />
              Realistic Taxes &amp; Levies
            </div>
            <span className="font-mono text-[11px] text-[#8B95A5]">
              {TAX_REGIMES_BY_CURRENCY[currency].label}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/[0.08] bg-surface/60 px-3.5 py-2.5">
            <div className="text-xs">
              <div className="font-semibold text-white">
                {taxConfig.enabled ? "Enabled (Realistic)" : "Disabled (Tax-Free)"}
              </div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Applies STCG/LTCG on gains, 0.10% levy, dividend withholding &amp; loss carryforward.
              </div>
            </div>
            <div
              className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-canvas p-0.5"
              role="group"
              aria-label="Realistic taxes toggle"
            >
              <button
                type="button"
                aria-pressed={taxConfig.enabled}
                onClick={() => onToggleTaxes(true)}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  taxConfig.enabled
                    ? "bg-accent text-[#081018]"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                On
              </button>
              <button
                type="button"
                aria-pressed={!taxConfig.enabled}
                onClick={() => onToggleTaxes(false)}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  !taxConfig.enabled
                    ? "bg-elevated text-white"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                Off
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px] tabular-nums">
            <div className="rounded border border-white/[0.06] bg-surface/40 px-2 py-1.5">
              <div className="text-[10px] text-[#8B95A5]">STCG (&lt;1y)</div>
              <div className="mt-0.5 text-white">{(taxConfig.stcgRateBps / 100).toFixed(1)}%</div>
            </div>
            <div className="rounded border border-white/[0.06] bg-surface/40 px-2 py-1.5">
              <div className="text-[10px] text-[#8B95A5]">LTCG (≥1y)</div>
              <div className="mt-0.5 text-gain">{(taxConfig.ltcgRateBps / 100).toFixed(1)}%</div>
            </div>
            <div className="rounded border border-white/[0.06] bg-surface/40 px-2 py-1.5">
              <div className="text-[10px] text-[#8B95A5]">Levy</div>
              <div className="mt-0.5 text-white">
                {(taxConfig.transactionLevyBps / 100).toFixed(2)}%
              </div>
            </div>
            <div className="rounded border border-white/[0.06] bg-surface/40 px-2 py-1.5">
              <div className="text-[10px] text-[#8B95A5]">Div Tax</div>
              <div className="mt-0.5 text-white">
                {(taxConfig.dividendTaxBps / 100).toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* 3c. Auto-DRIP (Automatic Dividend Reinvestment) */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Repeat className="h-3.5 w-3.5 text-accent" />
            Auto-DRIP (Dividend Reinvestment)
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/[0.08] bg-surface/60 px-3.5 py-2.5">
            <div className="text-xs">
              <div className="font-semibold text-white">
                {autoDrip ? "Enabled (Auto-Compound)" : "Disabled (Cash Payouts)"}
              </div>
              <div className="mt-0.5 text-[11px] text-[#8B95A5]">
                Automatically reinvests quarterly net dividends into whole shares with 0% levy;
                leftover cash goes to Cash Reserve.
              </div>
            </div>
            <div
              className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-canvas p-0.5"
              role="group"
              aria-label="Auto-DRIP toggle"
            >
              <button
                type="button"
                aria-pressed={autoDrip}
                onClick={() => onToggleAutoDrip(true)}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  autoDrip
                    ? "bg-accent text-[#081018]"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                On
              </button>
              <button
                type="button"
                aria-pressed={!autoDrip}
                onClick={() => onToggleAutoDrip(false)}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  !autoDrip
                    ? "bg-elevated text-white"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                Off
              </button>
            </div>
          </div>
        </div>

        {/* 4. Local Save Data (Export / Import / Clear) */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <HardDrive className="h-3.5 w-3.5 text-accent" />
              Save Data &amp; Reset
            </div>
            {lastSavedAtMs && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-gain">
                <CheckCircle2 className="h-3 w-3" />
                Auto-saved locally
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportClick}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-surface px-3 py-1.5 text-xs text-[#EDF2F7] transition-colors hover:bg-elevated"
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              Export Save (.json)
            </button>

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

            {!confirmingClear ? (
              <button
                type="button"
                onClick={() => setConfirmingClear(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-loss/35 bg-loss/10 px-3 py-1.5 text-xs text-loss transition-colors hover:bg-loss/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Data
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-loss/40 bg-loss/10 px-2.5 py-1.5 text-xs">
                <span className="text-loss">Erase local save?</span>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={handleConfirmClear}
                  className="rounded bg-loss px-2 py-0.5 font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {clearing ? "Clearing..." : "Confirm"}
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setConfirmingClear(false)}
                  className="rounded border border-white/15 px-2 py-0.5 text-[#C2CBD8] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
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

        {/* 4b. Desktop Keyboard Shortcuts */}
        <div className="mt-4 hidden space-y-2 border-t border-white/[0.08] pt-4 sm:block">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Keyboard className="h-3.5 w-3.5 text-accent" />
            Desktop Keyboard Shortcuts
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#B4BECC]">
            {[
              { keys: "Space", desc: "Play / Pause clock" },
              { keys: ". or N", desc: "Advance +1 trading day" },
              { keys: "/", desc: "Focus company search" },
              { keys: "1 / 2 / 3", desc: "Trade / Filings / Portfolio" },
              { keys: "S", desc: "Open Settings" },
              { keys: "Esc", desc: "Close active modal" },
            ].map((sc) => (
              <div
                key={sc.keys}
                className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-surface/40 px-2.5 py-1.5"
              >
                <span className="text-[#9AA5B4]">{sc.desc}</span>
                <kbd className="rounded border border-white/[0.14] bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-white">
                  {sc.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        {/* 5. Help & Interface Tour */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onReplayTour}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-surface px-3 py-1.5 text-xs text-[#EDF2F7] transition-colors hover:bg-elevated"
          >
            <Map className="h-3.5 w-3.5 text-accent" />
            Replay Interface Tour
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-[#081018] transition-opacity hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
