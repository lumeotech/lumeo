/**
 * Brand alarm: new Robinhood Chain tokens that use a brand's name. A shared ticker alone does not count (measured on 160
 * projects and 550 tokens: most of those are unrelated), and neither does a shared website alone (launchpads list
 * their own). It says what two tokens share, never that one is fake.
 *
 * Pure: the match, its words and the Discord message. The network is in src/server/chain-hub/alarm.ts.
 */
import { short } from "./brand-check.ts";
import { isSharedSite, type ProjectLinks } from "./chain-hub.ts";
import { cleanDomain } from "./hub.ts";
import { SITE } from "./proof.ts";

/** What a token shares with the brand. "looks": the names read the same but are not spelled the same (0 for o, a Cyrillic а). */
export type Why = "name" | "looks" | "near" | "ticker" | "x" | "site";
export type SeenToken = { token: string; name: string; symbol: string; links: ProjectLinks; openedAt: string | null };
export type Brand = { token: string; names: string[]; symbol: string; links: ProjectLinks };
export type Alike = { token: string; name: string; symbol: string; why: Why[]; openedAt: string | null; foundAt: string };

const LOOKS: Record<string, string> = {
  "0": "o", "1": "l", i: "l", "|": "l", "3": "e", "4": "a", "5": "s", $: "s", "7": "t", "@": "a",
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", і: "l", ѕ: "s", ј: "j", α: "a", ο: "o", ρ: "p", ν: "v", τ: "t", κ: "k", ι: "l", ı: "l",
};
const bare = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const spelled = (s: string) => bare(s).replace(/[^\p{L}\p{N}]/gu, "");
/** A name as the eye reads it: no case, spaces or marks, and look-alike characters as one. "" when nothing is left to compare. */
export const look = (s: string) => [...bare(s)].map((c) => LOOKS[c] ?? c).join("").replace(/[^\p{L}\p{N}]/gu, "");

/** One letter added, dropped or changed. */
function oneApart(a: string, b: string): boolean {
  if (a.length > b.length) [a, b] = [b, a];
  if (a.length < 5 || b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(a.length === b.length ? i + 1 : i) === b.slice(i + 1);
}
const siteOf = (l: ProjectLinks) => (l.website && !isSharedSite(l.website) ? cleanDomain(l.website) : null);

/** What the token shares with the brand, or null when it does not use the brand's name. */
export function alike(b: Brand, t: SeenToken): Why[] | null {
  const name = look(t.name), names = b.names.map(look).filter(Boolean);
  const x = !!b.links.x && b.links.x === t.links.x, site = !!siteOf(b.links) && siteOf(b.links) === siteOf(t.links);
  const ticker = !!look(b.symbol) && look(b.symbol) === look(t.symbol);
  const why: Why[] = [];
  if (name && names.includes(name)) why.push(b.names.some((n) => spelled(n) === spelled(t.name)) ? "name" : "looks");
  else if (ticker && names.some((n) => oneApart(n, name))) why.push("near");
  else if (!ticker || !(x || site)) return null;
  if (ticker) why.push("ticker");
  if (x) why.push("x");
  if (site) why.push("site");
  return why;
}

/** "Same name and ticker, lists the same X account". */
export function whyText(why: Why[]): string {
  const has = (w: Why) => why.includes(w);
  const first = has("near") ? "Same ticker, and a name one letter away" : `${has("name") ? "Same name" : has("looks") ? "A name that looks the same" : "Same ticker"}${has("ticker") && (has("name") || has("looks")) ? (has("name") ? " and ticker" : ", same ticker") : ""}`;
  const lists = [has("x") && "X account", has("site") && "website"].filter(Boolean).join(" and ");
  return lists ? `${first}, lists the same ${lists}` : first;
}

export const checkUrl = (token: string) => `${SITE}/check?q=${token}`;

// ---- Discord ---------------------------------------------------------------------------------------------------

/** A channel's webhook address, or null. Only Discord's own host, so the Worker never posts anywhere else. */
export function discordHook(input: string): string | null {
  const m = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{15,25})\/([\w-]{40,120})\/?$/.exec(input.trim());
  return m ? `https://discord.com/api/webhooks/${m[1]}/${m[2]}` : null;
}

/** A token's name comes from whoever made it: no Discord formatting, links or mentions in it. */
const plain = (s: string) => s.replace(/[\\*_~`|>#[\]()<@:]/g, "\\$&");
/** Mentions off, link previews off. */
const body = (content: string) => ({ username: "Lumeo Brand alarm", content: content.slice(0, 1990), flags: 4, allowed_mentions: { parse: [] as string[] } });
const SHOWN = 5;

export const helloMessage = (name: string) => body(`Brand alarm is on for **${plain(name)}**. When another Robinhood Chain token uses the name, it shows up here.`);
export function alarmMessage(brand: { token: string; name: string }, found: Alike[]) {
  const more = found.length - SHOWN;
  return body([
    `**${found.length === 1 ? "Another token uses" : `${found.length} more tokens use`} the name ${plain(brand.name)}**`,
    ...found.slice(0, SHOWN).map((a) => `- ${plain(a.name)}${a.symbol ? ` (${plain(a.symbol)})` : ""}, ${short(a.token)}: ${whyText(a.why).toLowerCase().replace(/\bx account/, "X account")}. [Check it](<${checkUrl(a.token)}>)`),
    ...(more > 0 ? [`And ${more} more.`] : []),
    `Sharing a name does not prove a copy. Your page: <${SITE}/hub/robinhood/${brand.token}>`,
  ].join("\n"));
}
