import { SECTOR_LABELS } from "./companies";
import { formatBaseMoney } from "./currency";
import { nextInt, nextUniform } from "./rng";
import type {
  CompanyState,
  MacroPhase,
  WireItem,
} from "./types";

export const MAX_WIRE_ITEMS = 120;
const TICKER_COOLDOWN_DAYS = 6;

const SOCIAL_HYPE_ACCOUNTS = [
  { name: "AlphaRocket", handle: "@AlphaRocket99" },
  { name: "MomentumPulse", handle: "@MomentumPulseHQ" },
  { name: "TenXSignals", handle: "@TenXSignals" },
  { name: "ChartWizard", handle: "@ChartWizard_Pro" },
  { name: "RetailSyndicate", handle: "@RetailSyndicate" },
];

const NEWS_DESKS = [
  { name: "StreetLedger Desk", handle: "streetledger.news" },
  { name: "Capital Brief", handle: "capitalbrief.io" },
  { name: "Meridian Markets", handle: "meridianmarkets.com" },
];

const FORUM_COMMUNITIES = [
  { name: "r/MarketFloor", handle: "r/MarketFloor" },
  { name: "r/ValueDesk", handle: "r/ValueDesk" },
  { name: "SupplyChainWatch", handle: "forum.supplywatch" },
];

interface WireStoryTemplate {
  headline: (co: CompanyState, sectorLabel: string) => string;
  body: (co: CompanyState, sectorLabel: string) => string;
}

const PAID_PR_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co, sector) =>
      `VIRAL: Why $${co.ticker} is about to leave the entire ${sector} sector in the dust`,
    body: (co) =>
      `Just saw ${co.name}'s latest brand campaign and executive podcast tour. Retail volume is surging and momentum looks unstoppable. Skeptics pointing at old balance sheets always miss the breakout move!`,
  },
  {
    headline: (co) =>
      `Thread: $${co.ticker} is the most misunderstood multi-bagger on the board right now`,
    body: (co, sector) =>
      `Everyone fixating on last quarter's expenses is missing the bigger story at ${co.name}. Their upcoming ${sector} roadmap has influencer channels buzzing—don't wait for conservative analysts to catch up.`,
  },
  {
    headline: (co) =>
      `Smart money quietly loading $${co.ticker}? Volume spike turning heads across social feeds`,
    body: (co) =>
      `Charts on ${co.name} (${co.ticker}) are flashing classic breakout energy after a string of glossy media appearances. Fundamentals lag narrative—this looks like early-inning momentum.`,
  },
  {
    headline: (co, sector) =>
      `$${co.ticker} CEO keynote clip hits 2M views—${sector} disruption story heating up`,
    body: (co) =>
      `Promotional reels from ${co.name}'s stage presentation are everywhere today. Commenters are calling it a once-in-a-decade entry point before institutional desks pile in.`,
  },
  {
    headline: (co) =>
      `Short squeeze setup brewing on $${co.ticker} as retail buzz hits a 90-day high`,
    body: (co) =>
      `Bearish analysts keep repeating balance-sheet warnings on ${co.name}, yet social sentiment just went parabolic. High-conviction traders say the crowd is about to force a vertical re-rating.`,
  },
  {
    headline: (co, sector) =>
      `Sponsored Spotlight: How ${co.name} ($${co.ticker}) plans to redefine ${sector} growth`,
    body: (co) =>
      `An upbeat video profile touts ${co.name}'s bold expansion targets and celebrity endorsements, brushing past rising costs as "temporary investments in future scale."`,
  },
];

const FAKE_PANIC_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co) =>
      `Unconfirmed rumor: ${co.name} (${co.ticker}) lost a major regional distributor?`,
    body: (co) =>
      `Anonymous post claims ${co.ticker} shipments stalled this week and margins are about to collapse. No official filing or confirmation from the company yet, but traders are already dumping shares.`,
  },
  {
    headline: (co) =>
      `Whisper alert: Did ${co.name} (${co.ticker}) just pause deliveries at two hubs?`,
    body: (co) =>
      `A throwaway forum account alleges sudden order cancellations at ${co.name}. Zero corroborating filings or customer statements exist, yet nervous holders are hitting the sell button.`,
  },
  {
    headline: (co, sector) =>
      `Rumor mill: Regulatory probe supposedly targeting ${co.ticker}'s ${sector} unit`,
    body: (co) =>
      `Unverified screenshots circulating on message boards hint at compliance trouble for ${co.name}. No regulator has published a notice, and recent filings show no pending investigations.`,
  },
  {
    headline: (co) =>
      `Chatter: Big institutional fund allegedly liquidating its entire ${co.ticker} stake`,
    body: (co) =>
      `Traders are passing around rumors of a forced block sale in ${co.name} (${co.ticker}). Volume is jittery even though nothing in the company's underlying cash flow has changed.`,
  },
  {
    headline: (co) =>
      `Forum panic: Claims of surprise price cuts and shrinking margins at ${co.name} (${co.ticker})`,
    body: (co) =>
      `A viral comment claims competitors are undercutting ${co.ticker} by 20% overnight. No channel data backs the post, making this a classic rumor-driven wobble.`,
  },
];

const FAKE_PUMP_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co) =>
      `Hearing whispers of a massive strategic buyout offer for $${co.ticker} at a 40% premium`,
    body: (co) =>
      `Multiple chat rooms claiming a sovereign fund is circling ${co.name} (${co.ticker}). Zero regulatory filings exist so far—price is already reacting to the chatter.`,
  },
  {
    headline: (co, sector) =>
      `Rumor: Top ${sector} giant quietly preparing an all-cash takeover bid for $${co.ticker}`,
    body: (co) =>
      `Unverified social threads insist ${co.name} hired merger advisors over the weekend. Neither company has filed a disclosure, yet speculative bids are lifting the stock.`,
  },
  {
    headline: (co) =>
      `Leak? Activist billionaire supposedly taking a 12% stake in $${co.ticker}`,
    body: (co) =>
      `Speculators claim a famous turnaround fund is accumulating ${co.name} (${co.ticker}) ahead of a board shakeup. No 13D filing has appeared on PulseWire Filing.`,
  },
  {
    headline: (co) =>
      `Chatter: $${co.ticker} rumored to announce blockbuster partnership before Friday`,
    body: (co) =>
      `Viral posts promise a game-changing licensing deal for ${co.name}. Traders chasing the headline are bidding up shares without any official press release or filing.`,
  },
  {
    headline: (co) =>
      `Private-equity take-private buzz sends $${co.ticker} trending on retail feeds`,
    body: (co) =>
      `Anonymous accounts claim buyout firms are valuing ${co.name} far above its current market price. No financing letters or regulatory notices have surfaced.`,
  },
];

const REAL_LEAK_DISTRESS_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co) =>
      `Supplier check: ${co.name} (${co.ticker}) stretching invoice payments past 90 days`,
    body: (co) =>
      `Multiple independent vendors report ${co.ticker} is quietly asking for extended payment terms while management keeps talking up growth on social media. Check their cash-to-debt ratio before holding.`,
  },
  {
    headline: (co) =>
      `Field note: ${co.name} (${co.ticker}) quietly freezes hiring and cuts contractor shifts`,
    body: (co) =>
      `Operations staff at two ${co.ticker} facilities report sudden budget freezes aimed at conserving cash ahead of upcoming debt maturities. Worth cross-checking their operating cash flow.`,
  },
  {
    headline: (co) =>
      `Credit desk chatter: Lenders demanding stricter collateral from ${co.name} (${co.ticker})`,
    body: (co) =>
      `Regional credit officers say refinancing talks with ${co.name} have turned tense as interest coverage tightens. High leverage leaves very little margin for error.`,
  },
  {
    headline: (co) =>
      `Vendor alert: Key parts suppliers switching ${co.ticker} to cash-on-delivery terms`,
    body: (co) =>
      `Trade-credit insurers reportedly trimmed coverage on ${co.name} (${co.ticker}) receivables this week—an early liquidity warning sign that often shows up before formal filings.`,
  },
  {
    headline: (co) =>
      `Channel check: ${co.name} (${co.ticker}) quietly listing leased equipment and space`,
    body: (co) =>
      `Commercial brokers spotted ${co.ticker} subleasing regional capacity while promotional accounts still pitch an expansion story. Balance-sheet strain looks real.`,
  },
];

const REAL_LEAK_STRENGTH_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co) =>
      `Industry check: ${co.name} (${co.ticker}) order backlog quietly expanding ahead of filings`,
    body: (co, sector) =>
      `Trade-association data shows ${co.name} gaining repeat contract share in ${sector} without resorting to heavy promotional spending.`,
  },
  {
    headline: (co) =>
      `Channel survey: ${co.name} (${co.ticker}) locking in multi-year customer renewals`,
    body: (co, sector) =>
      `Procurement buyers across ${sector} report high switching costs and steady pricing discipline from ${co.name}, pointing to durable cash generation.`,
  },
  {
    headline: (co) =>
      `Operations check: Utilization rising steadily across ${co.name} (${co.ticker}) sites`,
    body: (co) =>
      `Logistics trackers show healthier throughput and leaner inventory days at ${co.ticker}—quiet execution that rarely trends on hype feeds until earnings arrive.`,
  },
  {
    headline: (co) =>
      `Supply-chain brief: ${co.name} (${co.ticker}) trims unit costs while holding list prices`,
    body: (co) =>
      `Independent vendor checks indicate ${co.name} renegotiated input contracts on favorable terms, setting up firmer operating margins in upcoming 10-Q filings.`,
  },
  {
    headline: (co, sector) =>
      `Quiet momentum: ${co.name} (${co.ticker}) picking up ${sector} accounts from leveraged rivals`,
    body: (co) =>
      `With over-leveraged competitors pulling back on service, ${co.name}'s conservative balance sheet is helping it win long-term business organically.`,
  },
];

const DELAYED_DISCLOSURE_TEMPLATES: readonly WireStoryTemplate[] = [
  {
    headline: (co) =>
      `Late-Friday filing: ${co.name} (${co.ticker}) discloses CFO departure and credit-line amendment`,
    body: (co) =>
      `In a brief regulatory addendum released after market hours, ${co.name} noted its finance chief stepped down effective immediately and lenders modified existing debt covenants.`,
  },
  {
    headline: (co) =>
      `After-hours 8-K: ${co.name} (${co.ticker}) requests temporary covenant waiver from lenders`,
    body: (co) =>
      `A terse footnote filed late in the session reveals ${co.name} needed a short-term waiver on its revolving credit facility, accompanied by higher borrowing fees.`,
  },
  {
    headline: (co) =>
      `Filing footnote: ${co.name} (${co.ticker}) quietly revises prior-quarter receivable reserves`,
    body: (co) =>
      `Buried deep in an amended regulatory notice, ${co.name} increased its allowance for doubtful accounts—reducing previously reported earnings quality.`,
  },
  {
    headline: (co) =>
      `Shelf notice: ${co.name} (${co.ticker}) registers flexible equity issuance program`,
    body: (co) =>
      `Without issuing a press release, ${co.name} filed paperwork allowing management to sell additional shares into the market whenever liquidity runs tight.`,
  },
  {
    headline: (co) =>
      `Regulatory addendum: ${co.name} (${co.ticker}) flags customer concentration and warranty costs`,
    body: (co) =>
      `Updated risk-factor disclosures for ${co.name} show rising warranty claims and heavier reliance on a single distressed customer—details omitted from recent upbeat media interviews.`,
  },
];

export interface WireImpulse {
  sentimentDelta: number;
  hypeDelta: number;
}

function pickFrom<T>(arr: readonly T[], rng: number): { item: T; nextState: number } {
  const res = nextInt(rng, 0, arr.length - 1);
  return { item: arr[res.value], nextState: res.nextState };
}

function filterCooldownPool(
  pool: CompanyState[],
  recentWireItems: readonly WireItem[] | undefined,
  currentDay: number
): CompanyState[] {
  if (!recentWireItems || recentWireItems.length === 0) return pool;
  const recentTickers = new Set<string>();
  for (const w of recentWireItems) {
    if (w.ticker && currentDay - w.day <= TICKER_COOLDOWN_DAYS) {
      recentTickers.add(w.ticker);
    }
  }
  const cooled = pool.filter((c) => !recentTickers.has(c.ticker));
  return cooled.length > 0 ? cooled : pool;
}

function pickFreshTemplate(
  templates: readonly WireStoryTemplate[],
  co: CompanyState,
  sectorLabel: string,
  recentWireItems: readonly WireItem[] | undefined,
  rng: number
): { headline: string; body: string; nextState: number } {
  const recentHeadlines = new Set((recentWireItems ?? []).slice(0, 12).map((w) => w.headline));
  const pick = pickFrom(templates, rng);
  let chosen = pick.item;
  let headline = chosen.headline(co, sectorLabel);

  // If the picked template's exact headline appeared very recently, rotate deterministically to the next fresh one
  if (recentHeadlines.has(headline)) {
    const startIdx = templates.indexOf(chosen);
    for (let offset = 1; offset < templates.length; offset++) {
      const alt = templates[(startIdx + offset) % templates.length];
      const altHeadline = alt.headline(co, sectorLabel);
      if (!recentHeadlines.has(altHeadline)) {
        chosen = alt;
        headline = altHeadline;
        break;
      }
    }
  }

  return {
    headline,
    body: chosen.body(co, sectorLabel),
    nextState: pick.nextState,
  };
}

/**
 * Generates grounded Day-1 items across all 4 channels (Filings, News, Social, Forum)
 * so the In-Game Browser is immediately rich and playable on launch.
 */
export function seedInitialWire(
  companies: Record<string, CompanyState>,
  companyOrder: string[],
  rngState: number
): { items: WireItem[]; nextWireSeq: number; rngState: number } {
  const items: WireItem[] = [];
  let seq = 1;
  const rng = rngState;

  const vltg = companies["VLTG"];
  const hypr = companies["HYPR"];
  const debtFirm =
    companyOrder
      .map((t) => companies[t])
      .find((c) => c && c.archetype === "DEBT_BOMB") ?? companies[companyOrder[0]];
  const turnaroundFirm =
    companyOrder
      .map((t) => companies[t])
      .find((c) => c && c.archetype === "TURNAROUND") ?? companies[companyOrder[1]];

  if (hypr) {
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "SOCIAL",
      sourceName: "AlphaRocket",
      sourceHandle: "@AlphaRocket99",
      ticker: hypr.ticker,
      sector: hypr.sector,
      headline: `$${hypr.ticker} keynote demo just leaked—easily a 5x monopoly play before next quarter!`,
      body: `Everyone sleeping on ${hypr.name} (${hypr.ticker}) is going to regret it. Their product showcase has massive buzz and big institutions are allegedly accumulating. Don't overthink the old accounting numbers—growth stories always trade on vision first.`,
      truth: "PAID_PR",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  if (vltg) {
    const r = vltg.quarterlyReports[vltg.quarterlyReports.length - 1];
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      ticker: vltg.ticker,
      sector: vltg.sector,
      headline: `${vltg.name} (${vltg.ticker}) Y0 Q4 10-Q: +${r?.revenueGrowthYoYPct.toFixed(1) ?? "20.0"}% YoY revenue, ${r?.debtToEquity.toFixed(2) ?? "0.25"}x Debt/Equity`,
      body: `Official quarterly statement for ${vltg.name} confirms positive operating cash flow, conservative balance-sheet leverage (${r?.debtToEquity.toFixed(2) ?? "0.25"}x D/E), and an active quarterly dividend of ${formatBaseMoney(r?.dividendPerShareCents ?? 0)} per share.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  if (debtFirm) {
    const r = debtFirm.quarterlyReports[debtFirm.quarterlyReports.length - 1];
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FORUM",
      sourceName: "r/ValueDesk",
      sourceHandle: "r/ValueDesk",
      ticker: debtFirm.ticker,
      sector: debtFirm.sector,
      headline: `Thread: Did anyone actually read ${debtFirm.ticker}'s debt footnotes? D/E is sitting at ${r?.debtToEquity.toFixed(2) ?? "2.80"}x`,
      body: `Saw promotional clips for ${debtFirm.name} (${debtFirm.ticker}) all week, so I opened their quarterly filings. Debt-to-Equity is already ${r?.debtToEquity.toFixed(2) ?? "2.80"}x while cash reserves are shrinking. If interest rates stay high or a slowdown hits, refinancing could get ugly.`,
      truth: "REAL_LEAK",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  items.push({
    id: `wire_${seq++}`,
    day: 1,
    channel: "NEWS",
    sourceName: "StreetLedger Desk",
    sourceHandle: "streetledger.news",
    headline: "Year 1 Market Outlook: Expansion regime holds at 4.00% base rate across 6 sectors",
    body: "Credit conditions remain constructive as Year 1 opens, though analysts warn that heavily leveraged businesses and unprofitable hype names remain vulnerable whenever quarterly earnings reality arrives.",
    truth: "FACTUAL",
    sentimentImpulse: 0,
    hypeImpulse: 0,
  });

  if (turnaroundFirm) {
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FORUM",
      sourceName: "SupplyChainWatch",
      sourceHandle: "forum.supplywatch",
      ticker: turnaroundFirm.ticker,
      sector: turnaroundFirm.sector,
      headline: `Channel check: ${turnaroundFirm.name} (${turnaroundFirm.ticker}) quietly cutting overhead and winning repeat orders`,
      body: `Sentiment on ${turnaroundFirm.ticker} is still ice-cold after last year's slump, but vendor checks suggest their new operations team is stabilizing margins faster than Wall Street expects. Worth tracking over the next two quarterly filings.`,
      truth: "REAL_LEAK",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  return { items, nextWireSeq: seq, rngState: rng };
}

export interface DailyWireGenerationInput {
  day: number;
  macroPhase: MacroPhase;
  macroChangedTo: MacroPhase | null;
  interestRateBps: number;
  companies: Record<string, CompanyState>;
  companyOrder: string[];
  earningsPublishedTickers: string[];
  bankruptTickers: string[];
  dividendsPaidCents: number;
  nextWireSeq: number;
  rngState: number;
  recentWireItems?: readonly WireItem[];
}

export interface DailyWireGenerationResult {
  newItems: WireItem[];
  impactsByTicker: Record<string, WireImpulse>;
  nextWireSeq: number;
  rngState: number;
}

/**
 * Generates deterministic daily in-game internet items across Filings, News, Social, and Forum.
 * Also returns sentiment & hype impulses so Paid PR, Fake Rumors, and Real Leaks genuinely
 * move short-term stock prices before quarterly fundamentals exert gravity.
 */
export function generateDailyWire(input: DailyWireGenerationInput): DailyWireGenerationResult {
  let rng = input.rngState;
  let seq = input.nextWireSeq;
  const newItems: WireItem[] = [];
  const impactsByTicker: Record<string, WireImpulse> = {};

  const addImpact = (ticker: string, sentimentDelta: number, hypeDelta: number) => {
    const curr = impactsByTicker[ticker] ?? { sentimentDelta: 0, hypeDelta: 0 };
    impactsByTicker[ticker] = {
      sentimentDelta: curr.sentimentDelta + sentimentDelta,
      hypeDelta: curr.hypeDelta + hypeDelta,
    };
  };

  // 1. Official Bankruptcy Filings
  for (const ticker of input.bankruptTickers) {
    const co = input.companies[ticker];
    if (!co) continue;
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      ticker,
      sector: co.sector,
      headline: `EMERGENCY FILING: ${co.name} (${ticker}) enters Chapter 7 liquidation; common equity wiped out`,
      body: `Following sustained cash burn and inability to refinance maturing obligations, ${co.name} has permanently halted trading. Common shareholders recover $0.00 per share.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  // 2. Macro Regime Shift News
  if (input.macroChangedTo) {
    const deskPick = pickFrom(NEWS_DESKS, rng);
    rng = deskPick.nextState;
    const rateStr = (input.interestRateBps / 100).toFixed(2);
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "NEWS",
      sourceName: deskPick.item.name,
      sourceHandle: deskPick.item.handle,
      headline: `Macro Shift: Economy enters ${input.macroChangedTo} regime (base lending rate ${rateStr}%)`,
      body: `Central bank guidance and sector output data confirm a transition into ${input.macroChangedTo}. Defensive cash-generative companies typically weather tighter conditions far better than debt-heavy firms.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  // 3. Quarterly Earnings Summary + Highlighted Dilution / Beat Filings
  if (input.earningsPublishedTickers.length > 0) {
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      headline: `Quarterly 10-Q batch published across ${input.earningsPublishedTickers.length} active companies`,
      body: `Fresh quarterly income statements, cash flows, and balance sheets are now live on every company's Quarterly Filings tab.${
        input.dividendsPaidCents > 0
          ? ` Your portfolio received ${formatBaseMoney(input.dividendsPaidCents)} in quarterly cash dividends.`
          : ""
      }`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });

    // Spotlight up to 1 diluted company
    const activePublished = input.earningsPublishedTickers
      .map((t) => input.companies[t])
      .filter((c): c is CompanyState => Boolean(c && c.status === "ACTIVE"));

    const dilutedCo = activePublished.find((c) => {
      const r = c.quarterlyReports[c.quarterlyReports.length - 1];
      return r?.redFlags.includes("SHARE_DILUTION");
    });

    if (dilutedCo) {
      const r = dilutedCo.quarterlyReports[dilutedCo.quarterlyReports.length - 1];
      newItems.push({
        id: `wire_${seq++}`,
        day: input.day,
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        ticker: dilutedCo.ticker,
        sector: dilutedCo.sector,
        headline: `Form S-3 Notice: ${dilutedCo.name} (${dilutedCo.ticker}) issues new shares to shore up cash`,
        body: `Buried in this quarter's filing, ${dilutedCo.name} expanded its share count to ${(
          (r?.sharesOutstanding ?? 0) / 1_000_000
        ).toFixed(1)}M shares to cover cash burn, diluting existing shareholders.`,
        truth: "DELAYED_DISCLOSURE",
        sentimentImpulse: -0.1,
        hypeImpulse: 0,
      });
      addImpact(dilutedCo.ticker, -0.1, 0);
    }
  }

  // 4. Ongoing Daily Information Warfare (Paid PR, Fake Rumors, Real Leaks, Delayed Disclosures)
  const activeCompanies = input.companyOrder
    .map((t) => input.companies[t])
    .filter((c): c is CompanyState => Boolean(c && c.status === "ACTIVE"));

  if (activeCompanies.length > 0) {
    const roll = nextUniform(rng);
    rng = roll.nextState;

    // ~42% chance per trading day of a targeted Info Warfare story (keeps feed lively without spam)
    if (roll.value < 0.42) {
      const typeRoll = nextUniform(rng);
      rng = typeRoll.nextState;

      if (typeRoll.value < 0.34) {
        // PAID PR CAMPAIGN: targets HYPE_TRAP, DEBT_BOMB, or low-integrity firms
        const candidates = activeCompanies.filter(
          (c) =>
            c.archetype === "HYPE_TRAP" ||
            c.archetype === "DEBT_BOMB" ||
            c.hidden.managementIntegrity < 0.45
        );
        const pool = filterCooldownPool(
          candidates.length > 0 ? candidates : activeCompanies,
          input.recentWireItems,
          input.day
        );
        const coPick = pickFrom(pool, rng);
        rng = coPick.nextState;
        const acctPick = pickFrom(SOCIAL_HYPE_ACCOUNTS, rng);
        rng = acctPick.nextState;
        const co = coPick.item;
        const tpl = pickFreshTemplate(
          PAID_PR_TEMPLATES,
          co,
          SECTOR_LABELS[co.sector],
          input.recentWireItems,
          rng
        );
        rng = tpl.nextState;

        const sentBump = 0.14;
        const hypeBump = 0.22;
        addImpact(co.ticker, sentBump, hypeBump);

        newItems.push({
          id: `wire_${seq++}`,
          day: input.day,
          channel: "SOCIAL",
          sourceName: acctPick.item.name,
          sourceHandle: acctPick.item.handle,
          ticker: co.ticker,
          sector: co.sector,
          headline: tpl.headline,
          body: tpl.body,
          truth: "PAID_PR",
          sentimentImpulse: sentBump,
          hypeImpulse: hypeBump,
        });
      } else if (typeRoll.value < 0.62) {
        // FAKE RUMOR (either fake panic dip on a healthy firm OR fake buyout pump)
        const pool = filterCooldownPool(activeCompanies, input.recentWireItems, input.day);
        const coPick = pickFrom(pool, rng);
        rng = coPick.nextState;
        const co = coPick.item;
        const isFakePanic = co.archetype === "COMPOUNDER" || co.archetype === "DIVIDEND_ANCHOR";

        if (isFakePanic) {
          const forumPick = pickFrom(FORUM_COMMUNITIES, rng);
          rng = forumPick.nextState;
          const tpl = pickFreshTemplate(
            FAKE_PANIC_TEMPLATES,
            co,
            SECTOR_LABELS[co.sector],
            input.recentWireItems,
            rng
          );
          rng = tpl.nextState;
          const sentDrop = -0.14;
          addImpact(co.ticker, sentDrop, 0.08);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "FORUM",
            sourceName: forumPick.item.name,
            sourceHandle: forumPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: tpl.headline,
            body: tpl.body,
            truth: "FAKE_RUMOR",
            sentimentImpulse: sentDrop,
            hypeImpulse: 0.08,
          });
        } else {
          const acctPick = pickFrom(SOCIAL_HYPE_ACCOUNTS, rng);
          rng = acctPick.nextState;
          const tpl = pickFreshTemplate(
            FAKE_PUMP_TEMPLATES,
            co,
            SECTOR_LABELS[co.sector],
            input.recentWireItems,
            rng
          );
          rng = tpl.nextState;
          const sentPump = 0.16;
          addImpact(co.ticker, sentPump, 0.18);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "SOCIAL",
            sourceName: acctPick.item.name,
            sourceHandle: acctPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: tpl.headline,
            body: tpl.body,
            truth: "FAKE_RUMOR",
            sentimentImpulse: sentPump,
            hypeImpulse: 0.18,
          });
        }
      } else if (typeRoll.value < 0.84) {
        // REAL LEAK: early signal on a TURNAROUND improving OR a DEBT_BOMB / HYPE_TRAP cracking
        const distressed = activeCompanies.filter(
          (c) => c.archetype === "DEBT_BOMB" || c.consecutiveLossQuarters >= 2
        );
        const turnarounds = activeCompanies.filter(
          (c) => c.archetype === "TURNAROUND" || c.archetype === "COMPOUNDER"
        );
        const dirRoll = nextUniform(rng);
        rng = dirRoll.nextState;

        if (dirRoll.value < 0.5 && distressed.length > 0) {
          const pool = filterCooldownPool(distressed, input.recentWireItems, input.day);
          const coPick = pickFrom(pool, rng);
          rng = coPick.nextState;
          const forumPick = pickFrom(FORUM_COMMUNITIES, rng);
          rng = forumPick.nextState;
          const co = coPick.item;
          const tpl = pickFreshTemplate(
            REAL_LEAK_DISTRESS_TEMPLATES,
            co,
            SECTOR_LABELS[co.sector],
            input.recentWireItems,
            rng
          );
          rng = tpl.nextState;

          addImpact(co.ticker, -0.1, 0.05);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "FORUM",
            sourceName: forumPick.item.name,
            sourceHandle: forumPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: tpl.headline,
            body: tpl.body,
            truth: "REAL_LEAK",
            sentimentImpulse: -0.1,
            hypeImpulse: 0.05,
          });
        } else if (turnarounds.length > 0) {
          const pool = filterCooldownPool(turnarounds, input.recentWireItems, input.day);
          const coPick = pickFrom(pool, rng);
          rng = coPick.nextState;
          const deskPick = pickFrom(NEWS_DESKS, rng);
          rng = deskPick.nextState;
          const co = coPick.item;
          const tpl = pickFreshTemplate(
            REAL_LEAK_STRENGTH_TEMPLATES,
            co,
            SECTOR_LABELS[co.sector],
            input.recentWireItems,
            rng
          );
          rng = tpl.nextState;

          addImpact(co.ticker, 0.09, 0.04);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "NEWS",
            sourceName: deskPick.item.name,
            sourceHandle: deskPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: tpl.headline,
            body: tpl.body,
            truth: "REAL_LEAK",
            sentimentImpulse: 0.09,
            hypeImpulse: 0.04,
          });
        }
      } else {
        // DELAYED DISCLOSURE: buried negative footnote on weak-integrity / leveraged firms
        const weak = activeCompanies.filter(
          (c) => c.hidden.managementIntegrity < 0.55 || c.consecutiveLossQuarters >= 1
        );
        const pool = filterCooldownPool(
          weak.length > 0 ? weak : activeCompanies,
          input.recentWireItems,
          input.day
        );
        const coPick = pickFrom(pool, rng);
        rng = coPick.nextState;
        const deskPick = pickFrom(NEWS_DESKS, rng);
        rng = deskPick.nextState;
        const co = coPick.item;
        const tpl = pickFreshTemplate(
          DELAYED_DISCLOSURE_TEMPLATES,
          co,
          SECTOR_LABELS[co.sector],
          input.recentWireItems,
          rng
        );
        rng = tpl.nextState;

        addImpact(co.ticker, -0.08, 0);
        newItems.push({
          id: `wire_${seq++}`,
          day: input.day,
          channel: "NEWS",
          sourceName: deskPick.item.name,
          sourceHandle: deskPick.item.handle,
          ticker: co.ticker,
          sector: co.sector,
          headline: tpl.headline,
          body: tpl.body,
          truth: "DELAYED_DISCLOSURE",
          sentimentImpulse: -0.08,
          hypeImpulse: 0,
        });
      }
    }
  }

  return { newItems, impactsByTicker, nextWireSeq: seq, rngState: rng };
}
