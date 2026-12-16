/**
 * The group guard, /official and the Monday message, as pure functions (src/app/api/telegram wires them). A group is
 * guarded once its team connects Brand alarm there and makes the bot an admin that may delete messages.
 */
import { look } from "./brand-alarm.ts";
import { claimLabel, isSharedSite, projectPath, type ChainProject } from "./chain-hub.ts";
import type { Standing } from "./points.ts";
import { SITE } from "./proof.ts";
import { esc, type Reply } from "./telegram.ts";
import { cleanDomain } from "./hub.ts";

export type Guarded = { token: string; name: string; website: string | null };
export type Verdict = { why: "token"; what: string } | { why: "link"; what: string };

const ADDRESS = /0x[0-9a-fA-F]{40}/g;
const DOMAIN = /\b(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,61})\b/gi;

/** Something in the message the guard removes: a look-alike token's contract, or a site whose name holds the brand's but isn't its own. */
export function verdict(text: string, brand: Guarded, alikes: ReadonlySet<string>): Verdict | null {
  for (const a of text.match(ADDRESS) ?? []) if (a.toLowerCase() !== brand.token && alikes.has(a.toLowerCase())) return { why: "token", what: a };
  const name = look(brand.name), own = brand.website ? cleanDomain(brand.website) : null;
  if (name.length < 4) return null;
  for (const m of text.matchAll(DOMAIN)) {
    const host = cleanDomain(m[1]);
    if (!host || (own && (host === own || host.endsWith(`.${own}`))) || isSharedSite(`https://${host}/`)) continue;
    if (look(host.split(".").slice(0, -1).join(".")).includes(name)) return { why: "link", what: host };
  }
  return null;
}

/** Cheap first look, so most messages never reach the database. */
export const mayNeedGuard = (text: string) => /0x[0-9a-f]{40}|[a-z0-9-]\.[a-z]{2,}/i.test(text);

export function guardText(brand: Guarded, v: Verdict): string {
  const what = v.why === "token" ? "a contract from a token that copies the name" : `a link to ${esc(v.what)}, which is not ${esc(brand.name)}'s site`;
  return [`Removed a message with ${what}.`, `${esc(brand.name)}'s contract: <code>${brand.token}</code>`, brand.website ? `Site: ${esc(brand.website)}` : ""].filter(Boolean).join("\n");
}

/** The answer to /official: only a claimed page names official links; an unclaimed one says so. */
export function officialReply(p: ChainProject | null, others: number, q: string): Reply {
  if (!p) return { text: `Lumeo knows no Robinhood Chain project for <b>${esc(q)}</b>. Try its contract, ticker or X account.`, buttons: [] };
  const name = p.team?.name ?? p.name, page = { text: `${name} on Lumeo`, url: `${SITE}${projectPath(p.token)}` };
  const shown = new Set([p.links.website ? cleanDomain(p.links.website) : null, p.links.x ? "x.com" : null, p.links.x ? "twitter.com" : null]);
  if (!p.claim) return { text: `Nobody from <b>${esc(name)}</b> has claimed its page yet, so Lumeo can't say which links are official.`, buttons: [page] };
  return {
    text: [
      `<b>${esc(name)}</b>, official links`,
      "",
      `Contract: <code>${p.token}</code>`,
      p.links.website ? `Site: ${esc(p.links.website)}` : "",
      p.links.x ? `X: @${esc(p.links.x)}` : "",
      ...(p.team?.links ?? []).filter((l) => /^https:\/\//.test(l.url) && !shown.has(cleanDomain(l.url) ?? "")).slice(0, 3).map((l) => `${esc(l.label)}: ${esc(l.url)}`),
      "",
      `Claimed with ${esc(claimLabel(p.claim))}.`,
      others ? `${others} other ${others === 1 ? "token uses" : "tokens use"} this name or ticker. None of them is official.` : "",
    ].filter((l, i, a) => l || a[i - 1] !== "").join("\n").trim(),
    buttons: [page],
  };
}

/** The copycat radar's verdicts on the week's launches, chain-wide. */
export type RadarWeek = { official: number; lifted: number; copycat: number; unclear: number };
export type Week = { name: string; alikes: { name: string; token: string }[]; removed: number; drawn: number; top: Standing[]; radar?: RadarWeek | null };

/** The Monday message for one group. */
export function weekText(w: Week): string {
  const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  return [
    `<b>${esc(w.name)}'s week on Lumeo</b>`,
    "",
    w.alikes.length ? `New tokens using the name: <b>${w.alikes.length}</b>` : "No new token used the name this week.",
    ...w.alikes.slice(0, 3).map((a) => `• ${esc(a.name)} <code>${short(a.token)}</code>`),
    w.removed ? `Messages the guard removed here: <b>${w.removed}</b>` : "",
    `Pictures holders drew for brands: <b>${w.drawn}</b>`,
    ...(w.radar ? ["", "<b>Copycat radar, all of Robinhood Chain</b>",
      `Launches flagged: <b>${w.radar.lifted + w.radar.copycat}</b> (${w.radar.lifted} borrowed logo, ${w.radar.copycat} copycat)`,
      `Marked Official: <b>${w.radar.official}</b>`, "Every one: lumeo.technology/radar"] : []),
    ...(w.top.length ? ["", "Holders who helped most", ...w.top.slice(0, 3).map((s, i) => `${i + 1}. <code>${short(s.wallet)}</code> ${s.total} points`)] : []),
  ].filter((l, i, a) => l || a[i - 1] !== "").join("\n");
}

/** "2026-W51": one Monday message per group per week. */
export function weekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear(), w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86_400_000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}

/** Monday, from 14:00 UTC (morning in the US, evening in Jakarta). */
export const reportTime = (d: Date) => d.getUTCDay() === 1 && d.getUTCHours() >= 14;
