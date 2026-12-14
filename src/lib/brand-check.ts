/**
 * Brand check: whose brand is this? An X account, a website, a post or a contract that uses a project's name either
 * belongs to that brand or it does not. Three kinds of evidence, each said in words: the team claimed its brand page
 * (a DNS record, a tag on its site or an X post), the token and its website name each other, or neither. It never says
 * whether a token is safe or worth buying.
 *
 * Pure: what was asked, what a page names, the verdicts and their words. The network is in src/server/chain-hub/brand-check.ts.
 */
import { claimLabel, isSharedSite, postRef, xHandleOfUrl, type Claim } from "./chain-hub.ts";
import { cleanDomain } from "./hub.ts";

export type Ask =
  | { kind: "token"; token: string }
  | { kind: "ticker"; symbol: string }
  | { kind: "x"; handle: string }
  | { kind: "post"; url: string; handle: string }
  | { kind: "site"; domain: string };

/** A question that cannot be answered as asked (400), or a source that did not answer (502). */
export class AskError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

/** What someone pasted, or why it cannot be checked. */
export function parseAsk(input: string): Ask | { error: string } {
  const t = input.trim();
  if (!t) return { error: "Paste a contract, a ticker, an X account, a post or a website." };
  if (t.length > 300) return { error: "That is too long. Paste one contract, ticker, X account, post or website." };
  if (/(^|[^0-9a-z])0x[0-9a-f]{64}(?![0-9a-f])/i.test(t)) return { error: "That is a transaction or a pool, not a token. Paste the token's contract: 0x and 40 characters." };
  const a = /(?:^|[^0-9a-z])(0x[0-9a-f]{40})(?![0-9a-z])/i.exec(t);
  if (a) return { kind: "token", token: a[1].toLowerCase() };
  if (/^0x[0-9a-f]*$/i.test(t)) return { error: "That contract is cut short. It needs 0x and 40 characters." };
  if (/^@[A-Za-z0-9_]{1,15}$/.test(t)) return { kind: "x", handle: t.slice(1).toLowerCase() };
  const url = /^https?:\/\//i.test(t) ? t.replace(/^http:/i, "https:") : `https://${t}`;
  const post = postRef(url);
  if (post) return { kind: "post", url: post.url, handle: post.handle };
  const handle = xHandleOfUrl(url);
  if (handle) return { kind: "x", handle };
  const domain = !/\s/.test(t) && t.includes(".") ? cleanDomain(t) : null;
  if (domain) return isSharedSite(url) ? { error: `${domain} hosts pages for anyone, so it can't show who a page belongs to. Paste the project's own website, its contract or its X account.` } : { kind: "site", domain };
  if (/^\$?[^\s$@/.]{1,20}$/u.test(t)) return { kind: "ticker", symbol: t.replace(/^\$/, "").toUpperCase() };
  return { error: "Paste a contract, a ticker, an X account, a post or a website." };
}

/** A home page that shows more contracts than this is a list of tokens (a launchpad, a tracker), not one project naming its own. */
export const MAX_NAMED = 20;
export type PageNames = { contracts: string[]; handles: string[] };
const uniq = (xs: Iterable<string>) => [...new Set([...xs].map((x) => x.toLowerCase()))];

/** The contracts and X accounts a home page names, in its text, links or data. */
export function pageNames(html: string): PageNames {
  return {
    contracts: uniq(html.match(/0x[0-9a-f]{40}(?![0-9a-f])/gi) ?? []),
    handles: uniq([...html.matchAll(/(?:\/\/|\.)(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?![A-Za-z0-9_])/gi)].map((m) => m[1])),
  };
}

/** What the token's website says about it. "other": it shows another contract with the same ticker, and not this one. */
export type SiteState = "names" | "other" | "silent" | "many" | "unread" | "none";
export function siteState(token: string, sameTicker: string[], page: PageNames | null): { state: SiteState; other: string | null } {
  if (!page) return { state: "unread", other: null };
  if (page.contracts.length > MAX_NAMED) return { state: "many", other: null };
  if (page.contracts.includes(token)) return { state: "names", other: null };
  const other = sameTicker.find((t) => t !== token && page.contracts.includes(t)) ?? null;
  return { state: other ? "other" : "silent", other };
}

export type Verdict = "claimed" | "named" | "other" | "unproven";
export type TokenAnswer = {
  token: string; name: string; symbol: string; verdict: Verdict; why: string;
  website: string | null; x: string | null;
  /** The website links to this X account too. */
  xOnSite: boolean;
  /** Its website did not answer, so "not proven" may only mean "not now". */
  unread: boolean;
  /** It has a page in the Robinhood Chain Hub. */
  hub: boolean;
};
export type Tone = "good" | "bad" | "unsure";
export type Answer = { ask: Ask; tone: Tone; title: string; detail: string; tokens: TokenAnswer[]; checkedAt: string };

export const VERDICT: Record<Verdict, { label: string; tone: Tone }> = {
  claimed: { label: "Claimed by its team", tone: "good" },
  named: { label: "Named on its own website", tone: "good" },
  other: { label: "Not the one on its website", tone: "bad" },
  unproven: { label: "Not proven", tone: "unsure" },
};
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * One token's verdict. Anyone can list any website for a token and launch it from any wallet, so a claim through the
 * wallet alone proves nothing here, and a website that shows another contract outweighs every claim but one made on
 * that website itself.
 */
export function judgeToken(p: { symbol: string; website: string | null; claim: Claim | null; site: { state: SiteState; other: string | null } }): { verdict: Verdict; why: string } {
  const { website: w, site } = p;
  const claimed = { verdict: "claimed" as const, why: p.claim ? `Its team proved it through ${claimLabel(p.claim)}.` : "" };
  if (p.claim?.method === "dns" || p.claim?.method === "meta") return claimed;
  if ((p.claim?.method === "x" || p.claim?.method === "github") && site.state !== "other") return claimed;
  if (site.state === "names") return { verdict: "named", why: `The token lists ${w}, and the home page of ${w} shows this contract.` };
  if (site.state === "other") return { verdict: "other", why: `It lists ${w}, but ${w} shows a different ${p.symbol} contract: ${short(site.other!)}.` };
  return {
    verdict: "unproven",
    why: !w ? "It lists no website of its own, so there is nothing to compare it with."
      : site.state === "unread" ? `It lists ${w}, but that site could not be read just now.`
      : site.state === "many" ? `It lists ${w}, whose home page shows many contracts, so it names none as its own.`
      : `It lists ${w}, but the home page of ${w} does not show this contract.`,
  };
}

const RANK: Verdict[] = ["claimed", "named", "unproven", "other"];
/** Proven ones first; the order they came in otherwise. */
export const byVerdict = (a: TokenAnswer, b: TokenAnswer) => RANK.indexOf(a.verdict) - RANK.indexOf(b.verdict);
export const proven = (t: TokenAnswer) => t.verdict === "claimed" || t.verdict === "named";

type Words = Pick<Answer, "tone" | "title" | "detail">;

/** The answer for a contract: whose it is, and the brand it may be mistaken for when another contract with the name is the proven one. */
export function sayToken(token: string, tokens: TokenAnswer[]): Words {
  const t = tokens.find((x) => x.token === token);
  if (!t) return { tone: "unsure", title: "No brand found for that contract", detail: "DEX Screener has no Robinhood Chain pool for it, so Lumeo can't tell whose it is." };
  if (proven(t)) return { tone: "good", title: `This is ${t.name}'s own contract`, detail: t.why };
  if (t.verdict === "other") return { tone: "bad", title: `This is not the contract ${t.website} shows`, detail: t.why };
  const real = tokens.find((x) => x.token !== token && proven(x));
  return { tone: "unsure", title: `Nothing ties this contract to a brand`, detail: t.why + (real ? ` The ${real.name} that ${real.website ? `${real.website} names` : "its team claimed"} has another contract, ${short(real.token)}.` : "") };
}

/** The answer for a ticker: the brand behind it. Contracts that only share the ticker are not listed as brands. */
export function sayTicker(symbol: string, tokens: TokenAnswer[], found: number): Words {
  if (!found) return { tone: "unsure", title: `No brand found for $${symbol}`, detail: "Nothing on Robinhood Chain uses that ticker. Check the spelling, or paste the website or X account." };
  const good = tokens.filter(proven);
  if (!good.length) return { tone: "unsure", title: `No brand is tied to $${symbol} yet`, detail: found === 1 ? tokens[0].why : `${found} contracts use that ticker, and ${tokens.some((t) => t.unread) ? "a website they list did not answer just now. Try again in a minute." : "nothing ties any of them to a website or a team."}` };
  if (good.length === 1) return { tone: "good", title: `$${symbol} is ${good[0].name}'s`, detail: good[0].why + (found > 1 ? " Other contracts use the same ticker without that proof." : "") };
  return { tone: "good", title: `${good.length} brands use $${symbol}`, detail: "Each one is tied to its own website or team. Look at the website to tell them apart." };
}

/** The answer for an X account: the token's website links to it, or its team claimed the page with it. `post`: the account the pasted link named. */
export function sayX(handle: string, tokens: TokenAnswer[], claimedWith: boolean, post: { linked: string } | null): Words {
  const who = post ? "The post is by" : "This is";
  const t = tokens.find((x) => x.verdict === "claimed" && claimedWith) ?? tokens.find((x) => x.xOnSite && proven(x));
  const words: Words = !tokens.length
    ? { tone: "unsure", title: `No brand found for @${handle}`, detail: "No project in the Robinhood Chain Hub lists this account, so Lumeo can't tell whose it is." }
    : !t ? { tone: "unsure", title: `@${handle} is not proven`, detail: `${tokens[0].name} lists this account, but ${tokens[0].website ? `${tokens[0].website} does not link to it` : "it has no website that links to it"}.` }
    : { tone: "good", title: `${who} ${t.name}'s own account`, detail: claimedWith ? `The team claimed its page with a post from @${handle}.` : `${t.website} links to @${handle}, and it is the website ${t.name} lists.` };
  if (!post || post.linked === handle) return words;
  // X opens a post whatever account its link names, so a link can be dressed up as another account's.
  return { tone: "bad", title: `This post is not by @${post.linked}`, detail: `The link says @${post.linked}, but X says @${handle} wrote it. ${words.detail}` };
}

/** The answer for a website: the token it shows lists it back, or lists another site. */
export function saySite(domain: string, tokens: TokenAnswer[], read: boolean, many: boolean): Words {
  const t = tokens.find((x) => x.website === domain && proven(x));
  if (t) return { tone: "good", title: `This is ${t.name}'s own website`, detail: `${t.name} lists ${domain} as its website, and ${domain} shows ${t.name}'s contract.` };
  if (!read) return { tone: "unsure", title: `${domain} could not be read`, detail: "The site did not answer Lumeo just now. Paste the contract or the X account instead." };
  if (many) return { tone: "unsure", title: `${domain} shows many contracts`, detail: "It looks like a list of tokens, so Lumeo can't tell which project it belongs to. Paste the contract instead." };
  const away = tokens.find((x) => x.website && x.website !== domain);
  if (away) return { tone: "unsure", title: `${domain} is not the website ${away.name} lists`, detail: `It shows ${away.name}'s contract, but ${away.name} lists ${away.website}. It may be a partner or a copy: use ${away.website} if you are not sure.` };
  return { tone: "unsure", title: `${domain} is not proven`, detail: tokens.length ? `It shows ${tokens[0].name}'s contract, but ${tokens[0].name} lists no website.` : "Its home page shows no Robinhood Chain token, so Lumeo can't tell which project it belongs to." };
}

/**
 * The answer as seen from one brand's page: something proven to be another brand's is not this one's. Anything else
 * keeps its own words.
 */
export function forBrand(a: Answer, brand: { token: string; name: string }): Answer {
  const good = a.tokens.filter(proven);
  if (a.tone !== "good" || !good.length || good.some((t) => t.token === brand.token)) return a;
  return { ...a, tone: "bad", title: `This is ${good[0].name}'s, not ${brand.name}'s`, detail: a.detail };
}

/** The whole answer as plain text, for an assistant. */
export function answerText(a: Answer): string {
  return [`${a.title}. ${a.detail}`, ...a.tokens.filter(proven).map((t) => `- ${t.name}${t.symbol ? ` ($${t.symbol})` : ""}: ${[t.website, t.xOnSite && t.x ? `@${t.x}` : null, `contract ${t.token}`].filter(Boolean).join(", ")}. ${VERDICT[t.verdict].label}.`),
    "This says whose brand something is. \"Not proven\" does not mean fake, and nothing here is a safety check or advice to buy."].join("\n");
}
