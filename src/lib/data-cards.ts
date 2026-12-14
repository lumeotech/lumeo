import { displayFigure, exactUnits } from "./agent.ts";
import type { CardSpec, Signal, Tile } from "./cards.ts";
import { barHeights, chartUrl, chartWords, METRIC_LABEL, symbolOf, utcDate, utcTime, type ChartData, type ChartSpec, type TokenMeta, type TransferLog } from "./chart.ts";
import { NOT_CHECKED, shortAddr } from "./pnl.ts";
import { SITE } from "./proof.ts";

/**
 * Data cards (update 32): Stats, Leaderboard, Milestone, Recap and Countdown. Stats and Leaderboard come from the
 * chain (a token's Transfer logs over the last 15 minutes or hour, read in the browser) and carry a proof QR to a
 * page that reads the same blocks again. Milestone and Recap take the maker's own numbers and say so on the card.
 * Countdown shows a date. Pure: the readers live in chain-read.ts, the pages in src/app.
 */

const group = (n: number) => n.toLocaleString("en-US");
const cutPct = (v: number) => { const t = Math.trunc(Math.abs(v) * 100) / 100; return `${v < 0 ? "-" : "+"}${t.toFixed(2).replace(/\.?0+$/, "")}%`; };
const minutes = (d: { from: number; to: number }) => Math.max(1, Math.round((d.to - d.from) / 60));
const span = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} hour${m > 60 ? "s" : ""}` : `${m} minutes`);

// ---- Stats: a chain figure, its change and its bars --------------------------------------------------------------

/**
 * Change of the second half of the window against the first, for counts that add up (transfers, volume); null for
 * active addresses (an address active in both halves would count twice) or when the first half is zero.
 */
export function halfChange(d: ChartData): number | null {
  if (d.spec.metric === "addresses" || d.buckets.length < 2) return null;
  const h = Math.floor(d.buckets.length / 2);
  const sum = (bs: typeof d.buckets) => d.spec.metric === "volume" ? bs.reduce((s, b) => s + b.volume, 0n) : BigInt(bs.reduce((s, b) => s + b.transfers, 0));
  const a = sum(d.buckets.slice(0, h)), b = sum(d.buckets.slice(h));
  if (a === 0n) return null;
  return Number(((b - a) * 1_000_000n) / a) / 10_000;
}

export function statsSpec(d: ChartData): CardSpec {
  const w = chartWords(d), sym = symbolOf(d.token), m = minutes(d.time), ch = halfChange(d);
  const signal: Signal | null = ch === null ? null : ch >= 0 ? "gain" : "loss";
  const unit = d.spec.metric === "volume" ? `${sym} moved` : d.spec.metric === "transfers" ? "transfers" : "active addresses";
  return {
    kicker: `${sym} · ${METRIC_LABEL[d.spec.metric]} · last ${span(m)}`,
    hero: w.figure,
    sub: ch === null ? unit : `${unit} · ${cutPct(ch)} in the second half`, subSignal: signal,
    chart: { kind: "bars", series: barHeights(d.spec.metric, d.buckets) },
    footer: `${utcTime(d.time.from)}–${utcTime(d.time.to)} UTC · ${utcDate(d.time.to)}`,
    proof: { line: `Checked on Robinhood Chain: lumeo.technology/chart · blocks ${group(d.spec.from)}–${group(d.spec.to)}`, qr: chartUrl(d.spec) },
  };
}

// ---- Leaderboard: the wallets that received the most -----------------------------------------------------------

export const BURNS = new Set(["0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dead"]);
export const TOP_N = 5;
/** How many of the biggest receivers are checked for code (contracts are left out). Proof pages rank the same way: changing it changes what old leaderboard links show. */
/** How far down the list of receivers the search for wallets goes. */
export const MAX_CANDIDATES = 400;

/** Tokens received per address in the window, biggest first (burn addresses and the token itself left out). */
export function receivedBy(logs: TransferLog[], token: string): { address: string; amount: bigint }[] {
  const m = new Map<string, bigint>();
  for (const l of logs) {
    const to = l.to.toLowerCase();
    if (BURNS.has(to) || to === token.toLowerCase() || l.value === 0n) continue;
    m.set(to, (m.get(to) ?? 0n) + l.value);
  }
  return [...m].map(([address, amount]) => ({ address, amount })).sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : a.address < b.address ? -1 : 1));
}

/** The top wallets: the biggest receivers that are not contracts (pools, routers), at most TOP_N. */
export function topWallets(ranked: { address: string; amount: bigint }[], contracts: Set<string>): { address: string; amount: bigint }[] {
  return ranked.filter((r) => !contracts.has(r.address)).slice(0, TOP_N);
}

export type TopSpec = Pick<ChartSpec, "token" | "from" | "to">;
export const topPath = (s: TopSpec) => `/p/top?t=${s.token.toLowerCase()}&a=${s.from}&b=${s.to}`;
export const topUrl = (s: TopSpec) => `${SITE}${topPath(s)}`;

export function leaderboardSpec(s: TopSpec, token: TokenMeta, time: { from: number; to: number }, top: { address: string; amount: bigint }[]): CardSpec {
  const sym = symbolOf(token);
  return {
    kicker: `${sym} · Top receivers · last ${span(minutes(time))}`,
    hero: `Top ${top.length}`,
    sub: `wallets that received the most ${sym}`,
    rows: top.map((r, i) => ({ rank: String(i + 1), who: shortAddr(r.address), value: displayFigure(exactUnits(r.amount, token.decimals), 2) })),
    footer: `${utcTime(time.from)}–${utcTime(time.to)} UTC · ${utcDate(time.to)}`,
    proof: { line: `Checked on Robinhood Chain: lumeo.technology/p/top · blocks ${group(s.from)}–${group(s.to)}`, qr: topUrl(s) },
  };
}

export function parseTop(q: URLSearchParams): TopSpec | null {
  const t = q.get("t") ?? "", a = Number(q.get("a")), b = Number(q.get("b"));
  if (!/^0x[0-9a-f]{40}$/.test(t) || !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < a || b - a >= 36_000) return null;
  return { token: t, from: a, to: b };
}

// ---- Typed cards: Milestone, Recap, Countdown ------------------------------------------------------------------

const num = (s: string) => Number(s.replace(/[, ]/g, ""));
const clean = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

export type MilestoneInput = { project: string; label: string; now: string; before: string };
export const MILESTONE_EXAMPLE: MilestoneInput = { project: "Orbit", label: "holders", now: "10,000", before: "8,460" };

/** A milestone: the big number, and its growth against last week when one is given. Typed, so marked as such. */
export function milestoneSpec(m: MilestoneInput): CardSpec | { error: string } {
  const now = num(m.now), before = m.before.trim() ? num(m.before) : null;
  if (!(now >= 0) || !Number.isFinite(now)) return { error: "The number is a number, like 10,000." };
  if (before !== null && !(before > 0)) return { error: "Last week's number is a positive number, or empty." };
  const ch = before === null ? null : ((now - before) / before) * 100;
  const label = clean(m.label, 28) || "holders";
  return {
    kicker: `${clean(m.project, 20) || "Project"} · Milestone`,
    hero: group(now),
    sub: ch === null ? label : `${label} · ${cutPct(ch)} vs last week`, subSignal: ch === null ? null : ch >= 0 ? "gain" : "loss",
    chart: before === null ? null : { kind: "bars", series: [before, now] },
    proof: { line: NOT_CHECKED, qr: null },
  };
}

export type RecapInput = { project: string; title: string; tiles: { label: string; value: string }[] };
export const RECAP_EXAMPLE: RecapInput = { project: "Orbit", title: "November recap", tiles: [{ label: "Releases", value: "12" }, { label: "Partners", value: "3" }, { label: "New chains", value: "1" }, { label: "Community calls", value: "4" }] };

export function recapSpec(r: RecapInput): CardSpec | { error: string } {
  const tiles: Tile[] = r.tiles.map((t) => ({ label: clean(t.label, 18), value: clean(t.value, 10) })).filter((t) => t.label && t.value).slice(0, 4);
  if (tiles.length < 2) return { error: "Two to four tiles, each with a label and a value." };
  return {
    kicker: `${clean(r.project, 20) || "Project"} · Recap`,
    hero: clean(r.title, 28) || "Recap",
    tiles,
    proof: { line: NOT_CHECKED, qr: null },
  };
}

export type CountdownInput = { project: string; event: string; at: string; people?: { src: string | null; name: string; role: string }[] };
export const COUNTDOWN_EXAMPLE = (now: Date): CountdownInput => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 3, 18, 0));
  return { project: "Orbit", event: "Mainnet launch", at: d.toISOString().slice(0, 16) };
};
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Days left, counted in UTC calendar days (a PNG is posted the day it is made). */
export function daysLeft(at: Date, now: Date): number {
  const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((day(at) - day(now)) / 86_400_000);
}

/** A countdown to a date and time given in UTC (`YYYY-MM-DDTHH:MM`). */
export function countdownSpec(c: CountdownInput, now: Date): CardSpec | { error: string } {
  const at = new Date(`${c.at}:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.at) || Number.isNaN(at.getTime())) return { error: "Pick a date and time (UTC)." };
  const n = daysLeft(at, now);
  if (n < 0) return { error: "That date has passed." };
  const hero = n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
  const hh = String(at.getUTCHours()).padStart(2, "0"), mm = String(at.getUTCMinutes()).padStart(2, "0");
  return {
    kicker: `${clean(c.project, 20) || "Project"} · Countdown`,
    hero,
    sub: clean(c.event, 40) || "Launch",
    tiles: [{ label: "Date", value: `${DAYS[at.getUTCDay()]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}` }, { label: "Time", value: `${hh}:${mm} UTC` }],
    people: (c.people ?? []).map((p) => ({ src: p.src, name: clean(p.name, 24), role: clean(p.role, 28) })).filter((p) => p.name).slice(0, 3),
    proof: { line: "", qr: null },
  };
}

// ---- Partnership: two logos and what it means -------------------------------------------------------------------

export type PartnershipInput = { project: string; partner: string; line: string; detail: string; date: string };
export const PARTNERSHIP_EXAMPLE: PartnershipInput = { project: "Orbit", partner: "Northwind", line: "One wallet, two apps", detail: "Trade on Orbit from your Northwind wallet", date: "From 12 Dec" };

/** The partner's logo after the kit logo (a lockup), the news in words, and when. Words only: no proof line. */
export function partnershipSpec(p: PartnershipInput, logo: { src: string; aspect: number; name: string } | null): CardSpec | { error: string } {
  const line = clean(p.line, 48);
  if (!line) return { error: "Say what the partnership is, in a few words." };
  if (!logo) return { error: "Add the partner's logo (PNG or SVG)." };
  return {
    kicker: `${clean(p.project, 20) || "Project"} × ${clean(p.partner, 20) || logo.name} · Partnership`,
    hero: line, heroLines: 2,
    sub: clean(p.detail, 80) || null,
    partner: logo,
    footer: clean(p.date, 24) || null,
    proof: { line: "", qr: null },
  };
}

/** A made-up partner mark for examples: the name set in a plain wordmark, in one of the kit's colors. */
export function exampleMark(name: string, color: string): { src: string; aspect: number; name: string } {
  const w = 40 + name.length * 26;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="64" viewBox="0 0 ${w} 64"><circle cx="24" cy="32" r="18" fill="none" stroke="${color}" stroke-width="7"/><text x="54" y="44" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="${color}">${name.replace(/[<>&"]/g, "")}</text></svg>`;
  return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, aspect: w / 64, name };
}
