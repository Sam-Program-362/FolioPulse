"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Compass, MapPin } from "lucide-react";
import { DESK_TOUR_STEPS } from "@/engine/academy";

interface DeskTourModalProps {
  onFinish: () => void;
}

export function DeskTourModal({ onFinish }: DeskTourModalProps) {
  const [idx, setIdx] = useState(0);
  const current = DESK_TOUR_STEPS[idx];
  const isLast = idx === DESK_TOUR_STEPS.length - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFinish();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onFinish]);

  return (
    <div
      className="fixed bottom-16 right-4 z-40 w-[calc(100%-2rem)] max-w-md rounded-lg border border-accent/40 bg-[#0F141D] p-4 shadow-2xl lg:bottom-6 lg:right-6"
      role="dialog"
      aria-labelledby="desk-tour-title"
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-accent">
          <Compass className="h-3.5 w-3.5" />
          Desk Tour · {current.step} / {DESK_TOUR_STEPS.length}
        </span>
        <button
          type="button"
          onClick={onFinish}
          className="text-[#8B95A5] hover:text-white"
        >
          Skip tour
        </button>
      </div>

      <h3 id="desk-tour-title" className="mt-2 text-sm font-semibold text-white">
        {current.title}
      </h3>
      <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#8B95A5]">
        <MapPin className="h-3 w-3 text-accent" />
        {current.targetArea}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[#C2CBD8]">{current.body}</p>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          {DESK_TOUR_STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`h-1.5 w-4 rounded-full ${
                i === idx ? "bg-accent" : i < idx ? "bg-accent/40" : "bg-white/10"
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isLast) {
              onFinish();
            } else {
              setIdx((v) => v + 1);
            }
          }}
          className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-[#081018] hover:opacity-90"
        >
          {isLast ? "Start Investing" : "Next"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
