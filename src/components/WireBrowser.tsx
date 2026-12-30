"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  FileText,
  GitBranch,
  Globe,
  MessageSquare,
  Newspaper,
  Search,
  Sparkles,
} from "lucide-react";
import { SECTOR_LABELS } from "@/engine/companies";
import type { CurrencyCode } from "@/engine/currency";
import { formatWireText } from "@/engine/newsArcs";
import type { ActiveStoryArc, StoryArcKind, WireChannel, WireItem } from "@/engine/types";

interface WireBrowserProps {
  wireItems: WireItem[];
  currentDay: number;
  selectedTicker: string;
  onInspectTicker: (ticker: string, openFilings?: boolean) => void;
  currency?: CurrencyCode;
  activeStoryArcs?: readonly ActiveStoryArc[];
}

type ChannelFilter = "ALL" | WireChannel;

const ARC_KIND_LABELS: Record<StoryArcKind, string> = {
  PRODUCT_LAUNCH: "Product Launch",
  SUPPLY_SHOCK: "Supply Shock",
  DEBT_CRUNCH: "Credit Watch",
  CLINICAL_TRIAL: "Clinical Trial",
  REGULATORY_REVIEW: "Compliance Review",
  CONTRACT_WIN: "Contract Tender",
};

const CHANNEL_META: Record<
  WireChannel,
  { label: string; badge: string; tone: string; icon: typeof FileText }
> = {
  FILING: {
    label: "Filings",
    badge: "Official Filing",
    tone: "text-accent",
    icon: FileText,
  },
  NEWS: {
    label: "News",
    badge: "News Desk",
    tone: "text-[#C2CBD8]",
    icon: Newspaper,
  },
  SOCIAL: {
    label: "Social",
    badge: "Social Feed",
    tone: "text-warn",
    icon: Sparkles,
  },
  FORUM: {
    label: "Forum",
    badge: "Forum Thread",
    tone: "text-[#A78BFA]",
    icon: MessageSquare,
  },
};

const CHANNEL_FILTERS: { id: ChannelFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "FILING", label: "Filings" },
  { id: "NEWS", label: "News" },
  { id: "SOCIAL", label: "Social" },
  { id: "FORUM", label: "Forum" },
];

export function WireBrowser({
  wireItems,
  currentDay,
  selectedTicker,
  onInspectTicker,
  currency = "USD",
  activeStoryArcs = [],
}: WireBrowserProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("ALL");
  const [onlySelectedTicker, setOnlySelectedTicker] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedId, setExpandedId] = useState<string | null>(wireItems[0]?.id ?? null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wireItems.filter((item) => {
      if (channelFilter !== "ALL" && item.channel !== channelFilter) return false;
      if (onlySelectedTicker && item.ticker !== selectedTicker) return false;
      if (!q) return true;
      const headline = formatWireText(item.headline, item.moneyTokens, currency).toLowerCase();
      const body = formatWireText(item.body, item.moneyTokens, currency).toLowerCase();
      return (
        headline.includes(q) ||
        body.includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.sourceHandle.toLowerCase().includes(q) ||
        (item.ticker?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [wireItems, channelFilter, onlySelectedTicker, selectedTicker, searchQuery, currency]);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold tracking-tight text-white">The Wire</h2>
          <span className="text-[11px] text-[#8B95A5]">· In-Game Internet</span>
        </div>
        <span className="font-mono text-[11px] text-[#8B95A5] tabular-nums">
          Day {currentDay}
        </span>
      </div>

      {/* Research Controls: Search + Channel Filters + Active Ticker Toggle */}
      <div className="space-y-2 border-b border-white/[0.07] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8B95A5]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filings, news, rumors..."
              aria-label="Search The Wire"
              className="w-full rounded-md border border-white/[0.08] bg-surface py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-[#7A8494] focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="button"
            aria-pressed={onlySelectedTicker}
            onClick={() => setOnlySelectedTicker((v) => !v)}
            className={`shrink-0 rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
              onlySelectedTicker
                ? "border-accent/60 bg-accent/15 text-accent"
                : "border-white/[0.08] bg-surface text-[#8B95A5] hover:text-white"
            }`}
          >
            ${selectedTicker}
          </button>
        </div>

        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Wire channel filter"
        >
          {CHANNEL_FILTERS.map((ch) => {
            const active = channelFilter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                aria-pressed={active}
                onClick={() => setChannelFilter(ch.id)}
                className={`rounded px-2 py-0.5 text-[11px] transition-colors ${
                  active
                    ? "bg-elevated font-medium text-white"
                    : "text-[#8B95A5] hover:text-[#EDF2F7]"
                }`}
              >
                {ch.label}
              </button>
            );
          })}
        </div>

        {activeStoryArcs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#8B95A5]">
              <GitBranch className="h-3 w-3 text-accent" />
              Developing
            </span>
            {activeStoryArcs.map((arc) => (
              <button
                key={arc.id}
                type="button"
                onClick={() => onInspectTicker(arc.ticker, false)}
                className="inline-flex items-center gap-1 rounded border border-accent/25 bg-accent/10 px-2 py-0.5 font-mono text-[10px] text-accent transition-colors hover:bg-accent/20"
              >
                <span>${arc.ticker}</span>
                <span className="text-[#C2CBD8]">{ARC_KIND_LABELS[arc.kind]}</span>
                <span>
                  ({arc.currentBeat}/{arc.totalBeats})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Feed Stream */}
      <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
        {filteredItems.map((item) => {
          const meta = CHANNEL_META[item.channel];
          const Icon = meta.icon;
          const isExpanded = expandedId === item.id;
          const renderedHeadline = formatWireText(item.headline, item.moneyTokens, currency);
          const renderedBody = formatWireText(item.body, item.moneyTokens, currency);

          return (
            <article key={item.id} className="px-4 py-3.5 transition-colors hover:bg-surface/40 sm:px-5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Icon className={`h-3 w-3 shrink-0 ${meta.tone}`} />
                  <span className={`font-medium ${meta.tone}`}>{meta.badge}</span>
                  <span className="truncate text-[#8B95A5]">· {item.sourceHandle}</span>
                  {item.arcId && item.arcBeat && item.arcTotalBeats && (
                    <span className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                      <GitBranch className="h-2.5 w-2.5" />
                      Arc {item.arcBeat}/{item.arcTotalBeats}
                    </span>
                  )}
                  {item.category === "SECTOR_CATALYST" && item.sector && (
                    <span className="rounded border border-white/[0.08] bg-surface px-1.5 py-0.5 text-[10px] text-[#9AA5B4]">
                      {SECTOR_LABELS[item.sector]}
                    </span>
                  )}
                  {item.category === "EARNINGS_CALENDAR" && (
                    <span className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-surface px-1.5 py-0.5 text-[10px] text-[#C2CBD8]">
                      <Calendar className="h-2.5 w-2.5 text-accent" />
                      Calendar
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[#8B95A5] tabular-nums">
                  Day {item.day}
                </span>
              </div>

              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`wire-body-${item.id}`}
                onClick={() => setExpandedId(isExpanded ? null : item.id)}
                className="mt-1.5 flex w-full items-start justify-between gap-2 text-left"
              >
                <span className="text-xs font-medium leading-snug text-[#EDF2F7]">
                  {renderedHeadline}
                </span>
                <ChevronDown
                  className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B95A5] transition-transform ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isExpanded && (
                <div
                  id={`wire-body-${item.id}`}
                  className="mt-2 space-y-2.5 border-l-2 border-white/[0.08] pl-3"
                >
                  <p className="text-xs leading-relaxed text-[#B4BECC]">{renderedBody}</p>
                  {item.channel !== "FILING" && item.ticker && (
                    <p className="text-[11px] text-[#8B95A5]">
                      Tip: Always verify claims against official Quarterly Filings before buying.
                    </p>
                  )}
                </div>
              )}

              {item.ticker && (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onInspectTicker(item.ticker!, false)}
                    className="inline-flex items-center gap-0.5 font-mono text-accent hover:underline"
                  >
                    ${item.ticker} Desk
                    <ChevronRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectTicker(item.ticker!, true)}
                    className="inline-flex items-center gap-1 text-[#9AA5B4] hover:text-white"
                  >
                    <FileText className="h-3 w-3" />
                    Cross-check filings
                  </button>
                </div>
              )}
            </article>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="px-5 py-10 text-center text-xs text-[#8B95A5]">
            No wire items match your current filter.
          </div>
        )}
      </div>
    </div>
  );
}
