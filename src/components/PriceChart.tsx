"use client";

import { useId, useMemo, useState } from "react";
import { formatBaseMoney, type CurrencyCode } from "@/engine/currency";

type ChartRange = "30D" | "90D" | "ALL";

interface PriceChartProps {
  ticker: string;
  priceHistory: number[];
  isBankrupt: boolean;
  currency?: CurrencyCode;
}

export function PriceChart({ ticker, priceHistory, isBankrupt, currency = "USD" }: PriceChartProps) {
  const [range, setRange] = useState<ChartRange>("30D");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();

  const visiblePoints = useMemo(() => {
    if (priceHistory.length === 0) return [0];
    if (range === "30D") return priceHistory.slice(-30);
    if (range === "90D") return priceHistory.slice(-90);
    return priceHistory;
  }, [priceHistory, range]);

  const first = visiblePoints[0] ?? 0;
  const last = visiblePoints[visiblePoints.length - 1] ?? 0;
  const isPositive = !isBankrupt && last >= first;
  const rangePct = first > 0 ? ((last - first) / first) * 100 : 0;

  const { minVal, maxVal, pathD, areaD, coords } = useMemo(() => {
    const rawMin = Math.min(...visiblePoints);
    const rawMax = Math.max(...visiblePoints);
    const pad = Math.max(50, Math.round((rawMax - rawMin) * 0.12));
    const min = Math.max(0, rawMin - pad);
    const max = rawMax + pad;
    const span = max - min || 1;

    const width = 560;
    const height = 160;
    const pts = visiblePoints.map((val, idx) => {
      const x =
        visiblePoints.length === 1
          ? width / 2
          : (idx / (visiblePoints.length - 1)) * width;
      const y = height - 12 - ((val - min) / span) * (height - 24);
      return { x, y, val };
    });

    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const area =
      pts.length > 0
        ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${height} L${pts[0].x.toFixed(1)},${height} Z`
        : "";

    return { minVal: rawMin, maxVal: rawMax, pathD: line, areaD: area, coords: pts };
  }, [visiblePoints]);

  const activePoint =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < coords.length
      ? coords[hoverIdx]
      : null;

  const strokeColor = isBankrupt ? "#EF4444" : isPositive ? "#22C55E" : "#EF4444";

  const updateScrubIndex = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0 || coords.length === 0) return;
    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(relX * (coords.length - 1)));
  };

  return (
    <div className="rounded-lg bg-surface p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono text-[#EDF2F7] tabular-nums">
            {activePoint ? formatBaseMoney(activePoint.val, false, currency) : formatBaseMoney(last, false, currency)}
          </span>
          <span
            className={`font-mono tabular-nums ${
              isBankrupt ? "text-loss" : isPositive ? "text-gain" : "text-loss"
            }`}
          >
            {isBankrupt
              ? "Insolvent ($0.00)"
              : `${rangePct >= 0 ? "+" : ""}${rangePct.toFixed(2)}% (${range})`}
          </span>
        </div>

        <div
          className="flex items-center rounded border border-white/[0.08] bg-canvas p-0.5"
          role="group"
          aria-label="Chart range selector"
        >
          {(["30D", "90D", "ALL"] as ChartRange[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => {
                setRange(r);
                setHoverIdx(null);
              }}
              className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors ${
                range === r
                  ? "bg-elevated text-white"
                  : "text-[#8B95A5] hover:text-[#EDF2F7]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox="0 0 560 160"
          className="h-36 w-full touch-pan-y select-none overflow-visible"
          role="img"
          aria-label={`${ticker} ${range} price chart`}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) =>
            updateScrubIndex(e.clientX, e.currentTarget.getBoundingClientRect())
          }
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (touch) {
              updateScrubIndex(touch.clientX, e.currentTarget.getBoundingClientRect());
            }
          }}
          onTouchEnd={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide lines */}
          <line x1="0" y1="18" x2="560" y2="18" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          <line x1="0" y1="80" x2="560" y2="80" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          <line x1="0" y1="142" x2="560" y2="142" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />

          {areaD && <path d={areaD} fill={`url(#${gradId})`} />}
          {pathD && (
            <path
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {activePoint && (
            <>
              <line
                x1={activePoint.x}
                y1="6"
                x2={activePoint.x}
                y2="154"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4"
                fill={strokeColor}
                stroke="#0B0E14"
                strokeWidth="2"
              />
            </>
          )}
        </svg>

        <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[#8B95A5] tabular-nums">
          <span>Low {formatBaseMoney(minVal, false, currency)}</span>
          <span>{visiblePoints.length} trading days</span>
          <span>High {formatBaseMoney(maxVal, false, currency)}</span>
        </div>
      </div>
    </div>
  );
}
