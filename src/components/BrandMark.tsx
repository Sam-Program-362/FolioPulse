"use client";

import { useId } from "react";

interface BrandMarkProps {
  className?: string;
}

/**
 * Custom architectural Folded Folio + Pulse Ridge brand mark for FolioPulse.
 * Uses React useId() so multiple inline instances on the same page never collide SVG gradient IDs.
 */
export function BrandMark({ className = "h-7 w-7" }: BrandMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `fp-bg-${uid}`;
  const leftId = `fp-left-${uid}`;
  const rightId = `fp-right-${uid}`;
  const cyanId = `fp-cyan-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={bgId} cx="50%" cy="24%" r="80%">
          <stop offset="0%" stopColor="#202B3D" />
          <stop offset="52%" stopColor="#111723" />
          <stop offset="100%" stopColor="#080B10" />
        </radialGradient>
        <linearGradient id={leftId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#D2DCE8" />
        </linearGradient>
        <linearGradient id={rightId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#AEBFD4" />
          <stop offset="100%" stopColor="#5E718A" />
        </linearGradient>
        <linearGradient id={cyanId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="52%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill={`url(#${bgId})`} />
      <path
        d="M474 348 L754 250 C776 242 796 258 796 280 L796 638 C796 656 784 670 766 676 L474 776 Z"
        fill={`url(#${rightId})`}
      />
      <path
        d="M228 368 C228 348 242 330 262 324 L492 252 C512 246 530 260 530 282 L530 742 C530 762 512 778 492 772 L262 702 C242 696 228 678 228 658 Z"
        fill={`url(#${leftId})`}
      />
      <path
        d="M302 560 L414 462 L494 520 L724 304"
        fill="none"
        stroke="#0B0E14"
        strokeWidth="76"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.62"
      />
      <path
        d="M302 560 L414 462 L494 520 L724 304"
        fill="none"
        stroke={`url(#${cyanId})`}
        strokeWidth="46"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="724" cy="304" r="28" fill="#E0F2FE" />
    </svg>
  );
}
