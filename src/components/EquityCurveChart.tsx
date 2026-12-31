"use client";

import { useMemo, useState } from "react";
import { FPX_INITIAL_PRICE_CENTS } from "@/engine/investingTools";

type CurveRange = "30D" | "90D" | "ALL";

interface EquityCurveChartProps {
  netWorthHistory: number[];
  startingCashCents: number;
  benchmarkHistory: number[];
}

export function EquityCurveChart({
  netWorthHistory,
  startingCashCents,
  benchmarkHistory,
}: EquityCurveChartProps) {
  const [range, setRange] = useState<CurveRange>("ALL");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const portBase = Math.max(1, startingCashCents);
    const benchBase = Math.max(1, benchmarkHistory[0] ?? FPX_INITIAL_PRICE_CENTS);
    const len = Math.max(1, Math.min(netWorthHistory.length, benchmarkHistory.length));
    const portSlice = netWorthHistory.slice(-len);
    const benchSlice = benchmarkHistory.slice(-len);

    const limit = range === "30D" ? 30 : range === "90D" ? 90 : len;
    const pVis = portSlice.slice(-limit);
    const bVis = benchSlice.slice(-limit);

    // Normalize relative to the start of the full session so values match headline Net Worth & FPX 24 %
    return pVis.map((nw, i) => {
      const bm = bVis[i] ?? benchBase;
      const portPct = ((nw - portBase) / portBase) * 100;
      const benchPct = ((bm - benchBase) / benchBase) * 100;
      return { portPct, benchPct, alphaPct: portPct - benchPct };
    });
  }, [netWorthHistory, startingCashCents, benchmarkHistory, range]);

  const { minPct, maxPct, zeroY, portPath, benchPath, coords } = useMemo(() => {
    if (series.length === 0) {
      return { minPct: 0, maxPct: 0, zeroY: 64, portPath: "", benchPath: "", coords: [] };
    }
    const allVals = series.flatMap((s) => [s.portPct, s.benchPct, 0]);
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const pad = Math.max(1.5, (rawMax - rawMin) * 0.15);
    const min = rawMin - pad;
    const max = rawMax + pad;
    const span = max - min || 1;

    const width = 520;
    const height = 128;
    const yFor = (val: number) => height - 10 - ((val - min) / span) * (height - 20);

    const pts = series.map((s, i) => {
      const x = series.length === 1 ? width / 2 : (i / (series.length - 1)) * width;
      return {
        x,
        portY: yFor(s.portPct),
        benchY: yFor(s.benchPct),
        ...s,
      };
    });

    const pPath =
      pts.length > 1
        ? pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.portY.toFixed(1)}`).join(" ")
        : "";
    const bPath =
      pts.length > 1
        ? pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.benchY.toFixed(1)}`).join(" ")
        : "";

    return {
      minPct: rawMin,
      maxPct: rawMax,
      zeroY: yFor(0),
      portPath: pPath,
      benchPath: bPath,
      coords: pts,
    };
  }, [series]);

  const active =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < coords.length
      ? coords[hoverIdx]
      : coords[coords.length - 1];

  const updateScrub = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0 || coords.length === 0) return;
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(rel * (coords.length - 1)));
  };

  return (
    <div className="rounded-md border border-white/[0.08] bg-surface/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#8B95A5]">
            Portfolio vs FPX 24 Equity Curve
          </div>
          {active && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="h-2 w-2 rounded-full bg-accent" />
                You {active.portPct >= 0 ? "+" : ""}
                {active.portPct.toFixed(2)}%
              </span>
              <span className="inline-flex items-center gap-1.5 text-warn">
                <span className="h-0.5 w-3 bg-warn" />
                FPX 24 {active.benchPct >= 0 ? "+" : ""}
                {active.benchPct.toFixed(2)}%
              </span>
              <span className={active.alphaPct >= 0 ? "text-gain" : "text-loss"}>
                Alpha {active.alphaPct >= 0 ? "+" : ""}
                {active.alphaPct.toFixed(2)}%
              </span>
            </div>
          )}
        </div>

        <div
          className="flex items-center rounded border border-white/[0.08] bg-canvas p-0.5"
          role="group"
          aria-label="Equity curve range"
        >
          {(["30D", "90D", "ALL"] as CurveRange[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => {
                setRange(r);
                setHoverIdx(null);
              }}
              className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                range === r ? "bg-elevated text-white" : "text-[#8B95A5] hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5">
        <svg
          viewBox="0 0 520 128"
          className="h-28 w-full touch-pan-y select-none overflow-visible"
          role="img"
          aria-label="Dual-line portfolio versus FPX 24 return chart"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => updateScrub(e.clientX, e.currentTarget.getBoundingClientRect())}
          onTouchMove={(e) => {
            const t = e.touches[0];
            if (t) updateScrub(t.clientX, e.currentTarget.getBoundingClientRect());
          }}
          onTouchEnd={() => setHoverIdx(null)}
        >
          {/* Zero baseline */}
          <line
            x1="0"
            y1={zeroY.toFixed(1)}
            x2="520"
            y2={zeroY.toFixed(1)}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* FPX 24 Benchmark (dashed amber) */}
          {benchPath && (
            <path
              d={benchPath}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.75"
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Player Portfolio (solid cyan accent) */}
          {portPath && (
            <path
              d={portPath}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Single-day dots if only 1 point exists */}
          {coords.length === 1 && active && (
            <>
              <circle cx={active.x} cy={active.benchY} r="3.5" fill="#F59E0B" />
              <circle cx={active.x} cy={active.portY} r="4" fill="#38BDF8" />
            </>
          )}

          {/* Active hover crosshair */}
          {hoverIdx !== null && active && (
            <>
              <line
                x1={active.x}
                y1="4"
                x2={active.x}
                y2="124"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle cx={active.x} cy={active.benchY} r="3.5" fill="#F59E0B" stroke="#0B0E14" strokeWidth="1.5" />
              <circle cx={active.x} cy={active.portY} r="4" fill="#38BDF8" stroke="#0B0E14" strokeWidth="1.5" />
            </>
          )}
        </svg>

        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#8B95A5] tabular-nums">
          <span>Low {minPct.toFixed(1)}%</span>
          <span>{coords.length} trading {coords.length === 1 ? "day" : "days"}</span>
          <span>High {maxPct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}
