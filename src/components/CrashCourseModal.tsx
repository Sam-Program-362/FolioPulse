"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2 } from "lucide-react";
import { CRASH_COURSE_LESSONS } from "@/engine/academy";

interface CrashCourseModalProps {
  onComplete: () => void;
  onSkip: () => void;
}

export function CrashCourseModal({ onComplete, onSkip }: CrashCourseModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const lesson = CRASH_COURSE_LESSONS[stepIdx];
  const isLast = stepIdx === CRASH_COURSE_LESSONS.length - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSkip]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crash-course-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-white/[0.1] bg-[#0F141D] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-accent">
            <BookOpen className="h-4 w-4" />
            <span>
              Academy Crash Course · Lesson {lesson.step} of {CRASH_COURSE_LESSONS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="text-xs text-[#8B95A5] hover:text-white"
          >
            Skip course
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {CRASH_COURSE_LESSONS.map((l, idx) => (
            <div
              key={l.id}
              className={`h-1 rounded-full ${
                idx <= stepIdx ? "bg-accent" : "bg-white/[0.08]"
              }`}
            />
          ))}
        </div>

        <h2
          id="crash-course-title"
          className="mt-5 text-lg font-semibold tracking-tight text-white"
        >
          {lesson.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#B4BECC]">{lesson.summary}</p>

        <ul className="mt-4 space-y-2.5 border-y border-white/[0.07] py-4">
          {lesson.takeaways.map((point, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D2DAE6]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-surface px-3 py-1.5 text-xs text-[#C2CBD8] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onComplete();
              } else {
                setStepIdx((i) => i + 1);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-[#081018] hover:opacity-90"
          >
            {isLast ? "Continue to Desk Tour" : "Next Lesson"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
