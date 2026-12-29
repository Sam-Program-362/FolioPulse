"use client";

import { useState } from "react";
import { Award, CheckCircle2, ChevronDown, Circle, GraduationCap } from "lucide-react";
import type { AcademyProgress } from "@/engine/academy";

interface AcademyMissionBarProps {
  progress: AcademyProgress;
}

export function AcademyMissionBar({ progress }: AcademyMissionBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-b border-white/[0.07] bg-surface/70">
      <div className="mx-auto max-w-[1440px] px-3 sm:px-4 lg:px-6">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="academy-mission-list"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 py-2 text-left text-xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            {progress.isGraduated ? (
              <Award className="h-4 w-4 shrink-0 text-gain" />
            ) : (
              <GraduationCap className="h-4 w-4 shrink-0 text-accent" />
            )}
            <span className="shrink-0 font-mono text-[11px] font-semibold text-accent tabular-nums">
              {progress.completedCount}/{progress.totalCount}
            </span>
            <span className="truncate font-medium text-white">
              {progress.isGraduated
                ? "Academy Graduated! You reached 3× Net Worth."
                : `Mission ${progress.activeMission?.step}: ${progress.activeMission?.title}`}
            </span>
            {!progress.isGraduated && progress.activeMission && (
              <span className="hidden truncate text-[#8B95A5] md:inline">
                — {progress.activeMission.description}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[#8B95A5] tabular-nums">
            {!progress.isGraduated && progress.activeMission && (
              <span className="hidden sm:inline">{progress.activeMission.progressLabel}</span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        {expanded && (
          <div
            id="academy-mission-list"
            className="grid gap-2 border-t border-white/[0.06] py-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {progress.missions.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                  m.completed
                    ? "border-gain/25 bg-gain/5"
                    : progress.activeMission?.id === m.id
                    ? "border-accent/40 bg-accent/5"
                    : "border-white/[0.06] bg-canvas/50"
                }`}
              >
                {m.completed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gain" />
                ) : (
                  <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B95A5]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-white">
                      {m.step}. {m.title}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[#8B95A5] tabular-nums">
                      {m.progressLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#9AA5B4]">{m.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
