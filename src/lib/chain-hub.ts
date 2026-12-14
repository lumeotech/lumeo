/**
 * Robinhood Chain Hub: a page for every Robinhood Chain project that clears an activity bar, made by Lumeo from public
 * data and handed to the project's team once it proves the brand is theirs. Plan and sources: docs/chain-hub-plan.md.
 *
 * Pure: log and DEX Screener readers, the quality bar, the claim records and the X post check. The network and
 * storage live in src/server/chain-hub, so all of this is tested.
 */
import { isAddress } from "./agent.ts";
import { cleanContent, cleanDomain, type HubKit, type HubLink } from "./hub.ts";
import type { FontKey } from "./kit.ts";
import { isUiIcon, proposeKit, type FoundColor, type FoundFonts } from "./link-kit.ts";
import { POOL_MANAGER, TOPIC, USDG, WETH } from "./pnl.ts";
import { repoOf } from "./repo-posts.ts";

/** Uniswap v3 factory on Robinhood Chain, read from a WETH/USDG pool's factory(). */
export const V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
export const CHAIN_TOPIC = {
  initialize: "0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438",
  poolCreated: "0x783cca1c0412dd0d695e784568c96da2e9c22ff989357a2e8b1d9b2b4e6b7118",
  swapV3: TOPIC.swapV3,
  swapV4: TOPIC.swapV4,
} as const;
const ZERO = "0x0000000000000000000000000000000000000000";
/** Not projects: what projects trade against. */
export const BASE_ASSETS = new Set([ZERO, WETH, USDG]);

/** The quality bar (docs/chain-hub-plan.md): enough money in the pool, real trading, past day one, and a way to reach the team. */
export const BAR = { liquidityUsd: 5_000, trades24h: 20, ageMs: 24 * 3_600_000 } as const;

export const DEXSCREENER = "https://api.dexscreener.com";
export const DS_CHAIN = "robinhood";
export const EXPLORER = "https://robin.etherscan.io";
export const addressUrl = (a: string) => `${EXPLORER}/address/${a}`;
export const tokenUrl = (a: string) => `${EXPLORER}/token/${a}`;

export type Market = { pair: string; dex: string; url: string; liquidityUsd: number; volume24hUsd: number; trades24h: number; pairCreatedAt: number | null; checkedAt: string };
export type ProjectLinks = { website: string | null; x: string | null };
export type Launch = { wallet: string; tx: string; block: number };
export type DraftLogo = { src: string; label: string; aspect: number | null };
export type Draft =
  | { ok: true; source: string; readAt: string; name: string; description: string | null; headings: string[]; logos: DraftLogo[]; colors: FoundColor[]; fonts: FoundFonts | null; notes: string[]; reader?: number }
  | { ok: false; readAt: string; error: string };
export type ClaimMethod = "dns" | "meta" | "x" | "wallet" | "github";
export type Claim = { method: ClaimMethod; subject: string; at: string };
export type TeamPage = { name: string; tagline: string; kit: HubKit; links: HubLink[] };
export type ProjectStatus = "listed" | "below" | "removed";
export type ChainProject = {
  token: string; status: ProjectStatus; name: string; symbol: string;
  market: Market | null; links: ProjectLinks; launch: Launch | null; draft: Draft | null;
  claim: Claim | null; team: TeamPage | null; belowSince: string | null; createdAt: string; updatedAt: string;
};

/** A directory row: no kit files, the logo is served by /api/chain-hub/<token>/logo. */
export type ListItem = { token: string; name: string; symbol: string; market: Market | null; claimed: boolean; hasLogo: boolean; /** Background, accent, text, extra; "" for one the site does not use. */ colors: string[]; /** The kit's headline face. */ face: FontKey; x: string | null; listedAt: string };

/** The colors a directory row shows, by role: the team's kit, else the draft's, with "" for any the site itself does not use. */
export function listColors(team: Pick<HubKit, "colors" | "useExtra"> | null, found: FoundColor[] | null): string[] {
  if (team) return team.colors.slice(0, team.useExtra ? 4 : 3);
  if (!found?.length) return [];
  return proposeKit(found).colors.map((c) => (found.some((f) => f.hex === c) ? c : ""));
}

export const projectPath = (token: string) => `/hub/robinhood/${token.toLowerCase()}`;
export const isToken = (v: unknown): v is string => isAddress(v);

// ---- logs ------------------------------------------------------------------------------------------------------

export type ChainLog = { address: string; topics: string[]; data: string; transactionHash: string; blockNumber: string };
/** A pool seen on the chain: made in this range (with its two tokens) or only seen trading (tokens unknown). */
export type FoundPool = { pool: string; tokens: [string, string] | null; via: "v4" | "v3" | "swap"; tx: string; block: number };

const topicAddr = (t: string) => `0x${t.slice(-40)}`.toLowerCase();
const word = (data: string, i: number) => data.slice(2 + i * 64, 2 + (i + 1) * 64);

/** Pools from Initialize (v4), PoolCreated (v3) and Swap logs, one entry per pool, made-here entries first. */
export function poolsFromLogs(logs: ChainLog[]): FoundPool[] {
  const out = new Map<string, FoundPool>();
  for (const l of logs) {
    const t0 = l.topics[0], addr = l.address.toLowerCase(), block = Number.parseInt(l.blockNumber, 16), tx = l.transactionHash;
    let f: FoundPool | null = null;
    if (t0 === CHAIN_TOPIC.initialize && addr === POOL_MANAGER && l.topics.length >= 4) f = { pool: l.topics[1].toLowerCase(), tokens: [topicAddr(l.topics[2]), topicAddr(l.topics[3])], via: "v4", tx, block };
    else if (t0 === CHAIN_TOPIC.poolCreated && addr === V3_FACTORY && l.topics.length >= 3 && l.data.length >= 130) f = { pool: `0x${word(l.data, 1).slice(-40)}`, tokens: [topicAddr(l.topics[1]), topicAddr(l.topics[2])], via: "v3", tx, block };
    else if (t0 === CHAIN_TOPIC.swapV4 && addr === POOL_MANAGER && l.topics[1]) f = { pool: l.topics[1].toLowerCase(), tokens: null, via: "swap", tx, block };
    else if (t0 === CHAIN_TOPIC.swapV3) f = { pool: addr, tokens: null, via: "swap", tx, block };
    if (!f) continue;
    const had = out.get(f.pool);
    if (!had || (!had.tokens && f.tokens)) out.set(f.pool, f);
  }
  return [...out.values()].sort((a, b) => Number(!!b.tokens) - Number(!!a.tokens));
}

/** The project side of a pool: the token that is not ETH, WETH or USDG (null when both or neither are). */
export function projectSide(tokens: [string, string]): string | null {
  const [a, b] = tokens.map((t) => t.toLowerCase());
  const ab = BASE_ASSETS.has(a), bb = BASE_ASSETS.has(b);
  return ab === bb ? null : ab ? b : a;
}

/**
 * Pons makes the token and its first pool in one transaction. When the pool's Initialize came from a transaction in
 * which the token itself minted (a Transfer from the zero address), its sender is the launch wallet.
 */
export function launchOf(receipt: { from: string; transactionHash: string; blockNumber: string; logs: { address: string; topics: string[] }[] } | null, token: string): Launch | null {
  if (!receipt) return null;
  const t = token.toLowerCase();
  const minted = receipt.logs.some((l) => l.address.toLowerCase() === t && l.topics[0] === TOPIC.transfer && l.topics[1] && topicAddr(l.topics[1]) === ZERO);
  return minted ? { wallet: receipt.from.toLowerCase(), tx: receipt.transactionHash.toLowerCase(), block: Number.parseInt(receipt.blockNumber, 16) } : null;
}

// ---- DEX Screener ----------------------------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number.parseFloat(String(v ?? "")) || 0);
const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** An X handle from a profile link (x.com/name or twitter.com/name), lowercase, or null. */
export function xHandleOfUrl(url: string): string | null {
  const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?(?:[?#].*)?$/i.exec(url.trim());
  return m && !["home", "i", "intent", "search", "share"].includes(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
}

// shortcut: a hand-kept list of sites where anyone can have a page, add a host when a page shows a platform's logo.
const SHARED = /(^|\.)(x|twitter|t|telegram|discord|discordapp|tiktok|douyin|iesdouyin|youtube|youtu|instagram|facebook|reddit|medium|substack|github|linktr|google|notion|wikipedia|knowyourmeme|memedepot|dexscreener|pump|weibo|bilibili)\.(com|me|gg|be|ee|org|fun|tv|so)$/i;
/** A page on a platform: its logo and colors are the platform's, not the project's. */
export const isSharedSite = (url: string) => SHARED.test(cleanDomain(url) ?? "");

/** The team's own website (https, a public host, not a page on a platform) and X handle from a pair's info. */
export function linksOf(info: unknown): ProjectLinks {
  const i = (info ?? {}) as Raw;
  const sites = Array.isArray(i.websites) ? (i.websites as Raw[]) : [];
  const website = sites.map((w) => s(w?.url, 300)).find((u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !!cleanDomain(x.hostname) && !isSharedSite(u); } catch { return false; } }) ?? null;
  const socials = Array.isArray(i.socials) ? (i.socials as Raw[]) : [];
  const x = socials.filter((o) => o?.type === "twitter").map((o) => xHandleOfUrl(s(o?.url, 300))).find(Boolean) ?? null;
  return { website, x };
}

export type ReadPair = { token: { address: string; name: string; symbol: string }; market: Market; links: ProjectLinks };

/** One DEX Screener pair on Robinhood Chain, read from the project's side. Null for anything else. */
export function readPair(raw: unknown, now: Date): ReadPair | null {
  const p = (raw ?? {}) as Raw;
  if (p.chainId !== DS_CHAIN) return null;
  const base = (p.baseToken ?? {}) as Raw, quote = (p.quoteToken ?? {}) as Raw;
  const ba = String(base.address ?? "").toLowerCase(), qa = String(quote.address ?? "").toLowerCase();
  if (!isAddress(ba) || !isAddress(qa)) return null;
  const side = projectSide([ba, qa]);
  if (!side) return null;
  const t = side === ba ? base : quote;
  const txns = ((p.txns as Raw)?.h24 ?? {}) as Raw;
  const url = s(p.url, 200);
  return {
    token: { address: side, name: s(t.name, 60) || s(t.symbol, 20) || side, symbol: s(t.symbol, 20) },
    market: {
      pair: String(p.pairAddress ?? "").toLowerCase(), dex: s(p.dexId, 30), url: url.startsWith("https://dexscreener.com/") ? url : `https://dexscreener.com/${DS_CHAIN}/${String(p.pairAddress ?? "").toLowerCase()}`,
      liquidityUsd: num((p.liquidity as Raw)?.usd), volume24hUsd: num((p.volume as Raw)?.h24), trades24h: Math.round(num(txns.buys) + num(txns.sells)),
      pairCreatedAt: typeof p.pairCreatedAt === "number" ? p.pairCreatedAt : null, checkedAt: now.toISOString(),
    },
    links: linksOf(p.info),
  };
}

/** Each token's deepest pair (by liquidity), with links merged from all its pairs. */
export function bestByToken(pairs: ReadPair[]): Map<string, ReadPair> {
  const out = new Map<string, ReadPair>();
  for (const p of pairs) {
    const had = out.get(p.token.address);
    if (!had) { out.set(p.token.address, p); continue; }
    const best = p.market.liquidityUsd > had.market.liquidityUsd ? p : had;
    out.set(p.token.address, { ...best, links: { website: had.links.website ?? p.links.website, x: had.links.x ?? p.links.x } });
  }
  return out;
}

/** Why a token is below the bar, in words, or null when it clears it. */
/** Robinhood's own tokenized stocks and ETFs trade on the chain too. They are listed shares, not a team that could claim a page. */
export function isTokenizedAsset(name: string, links: ProjectLinks): boolean {
  let host = "";
  try { host = links.website ? new URL(links.website).hostname : ""; } catch { /* not a URL: no host */ }
  return /\btokenized (stock|etf|fund)\b|\(robinhood\)\s*$/i.test(name) || /(^|\.)robinhood\.com$/i.test(host);
}

export function barProblem(m: Market, links: ProjectLinks, now: Date, name: string): string | null {
  if (isTokenizedAsset(name, links)) return "a tokenized stock or ETF, not a project";
  if (m.liquidityUsd < BAR.liquidityUsd) return `liquidity under $${BAR.liquidityUsd.toLocaleString("en-US")}`;
  if (m.trades24h < BAR.trades24h) return `fewer than ${BAR.trades24h} trades in 24 hours`;
  if (m.pairCreatedAt === null || now.getTime() - m.pairCreatedAt < BAR.ageMs) return "pair younger than 24 hours";
  if (!links.website && !links.x) return "no website or X account listed";
  return null;
}

// ---- the draft kit ---------------------------------------------------------------------------------------------

export const MAX_DRAFT_LOGO = 300_000;
/** Raised when the kit reader gets better at finding logos or colors: unclaimed drafts read by an older one are read again. */
export const DRAFT_READER = 3;

/** A draft's logos without the button icons an older reader kept. */
export function draftLogos(logos: DraftLogo[]): DraftLogo[] {
  return logos.filter((l) => {
    const m = /^data:image\/svg\+xml;base64,(.+)$/.exec(l.src);
    try { return !m || !isUiIcon(atob(m[1])); } catch { return true; }
  });
}

/** What the kit reader found, kept as read (a few logos under the size limit, nothing else of the site). */
export function draftFrom(k: { source: string; name: string; description: string | null; headings: string[]; logos: DraftLogo[]; colors: FoundColor[]; fonts: FoundFonts | null; notes: string[] }, now: Date): Draft {
  return {
    ok: true, reader: DRAFT_READER, source: k.source, readAt: now.toISOString(), name: k.name.slice(0, 60), description: k.description?.slice(0, 200) ?? null, headings: k.headings.slice(0, 4).map((h) => h.slice(0, 120)),
    logos: k.logos.filter((l) => l.src.length <= MAX_DRAFT_LOGO).slice(0, 3), colors: k.colors.slice(0, 16), fonts: k.fonts, notes: k.notes.slice(0, 6),
  };
}

/** The words of the example post: the site's own heading when it is post-sized (two words or more: one word is a section title, or a button), else a plain fact. Never made up. */
export function exampleLine(p: Pick<ChainProject, "name" | "draft">): { text: string; from: string } {
  const h = p.draft?.ok ? p.draft.headings.find((x) => x.length >= 6 && x.length <= 60 && /\p{L}{2}\S*\s+(\S+\s+)*?\S*\p{L}{2}/u.test(x)) : undefined;
  return h && p.draft?.ok ? { text: h, from: `a heading on ${p.draft.source}` } : { text: `${p.name} on Robinhood Chain`, from: "the token's name" };
}

// ---- claim -----------------------------------------------------------------------------------------------------

export const CLAIM_META = "lumeo-claim";
/** The TXT value or meta content: the token and the SHA-256 of the owner key, never the key. */
export const claimRecord = (token: string, keyHash: string) => `lumeo-claim=${token.toLowerCase()};key=${keyHash}`;
export const claimMetaTag = (token: string, keyHash: string) => `<meta name="${CLAIM_META}" content="${claimRecord(token, keyHash)}">`;
/** The short code for an X post: 96 bits of the key's hash, too many to forge a key for. */
export const claimCode = (keyHash: string) => `lumeo-claim:${keyHash.slice(0, 24)}`;
export const claimPostText = (name: string, keyHash: string) => `Claiming ${name}'s brand page on @lumeotechnology ${claimCode(keyHash)}`;

/** The website's host, for the DNS and meta proofs. */
export const claimDomain = (links: ProjectLinks) => (links.website ? cleanDomain(links.website) : null);

/** A post link: x.com or twitter.com/<handle>/status/<id>. */
export function postRef(input: string): { handle: string; id: string; url: string } | null {
  const m = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})(?:[/?#].*)?$/.exec(input.trim());
  return m ? { handle: m[1].toLowerCase(), id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` } : null;
}
export const oembedUrl = (post: string) => `https://publish.twitter.com/oembed?url=${encodeURIComponent(post)}&omit_script=1&dnt=true`;

/** X's oEmbed answer for a post: written by `handle` (its author link, not the link sent) and carrying `code`. */
export function oembedProves(raw: unknown, handle: string, code: string): boolean {
  const j = (raw ?? {}) as Raw;
  const author = typeof j.author_url === "string" ? xHandleOfUrl(j.author_url) : null;
  return !!author && author === handle.toLowerCase() && typeof j.html === "string" && j.html.includes(code);
}

/** The repo a claimed page follows: the one it was claimed through, else the first one among the team's links. */
export const pageRepo = (p: Pick<ChainProject, "claim" | "team">): string | null =>
  p.claim ? (p.claim.method === "github" ? p.claim.subject : p.team?.links.map((l) => (/github\.com\//i.test(l.url) ? repoOf(l.url) : null)).find(Boolean) ?? null) : null;

/** Checks what a team sends for its page: the Hub's own checks on name, tagline, kit and links. */
export function cleanTeam(raw: unknown): TeamPage | string {
  const c = cleanContent({ ...((raw ?? {}) as Raw), posts: [], record: null, remix: false });
  return typeof c === "string" ? c : { name: c.name, tagline: c.tagline, kit: c.kit, links: c.links };
}

/** Page title and description. Unclaimed pages say so, so a search result never reads as the project's own. */
export function projectMeta(p: Pick<ChainProject, "name" | "symbol" | "claim" | "team">) {
  const name = p.team?.name ?? p.name;
  const sym = p.symbol ? ` ($${p.symbol})` : "";
  return p.claim
    ? { title: `${name}${sym} · brand page claimed by the team · Lumeo`, description: `${name}'s brand kit and live Robinhood Chain stats, run by the team (proved through ${claimLabel(p.claim)}).` }
    : { title: `${name}${sym} · unclaimed page made by Lumeo`, description: `An unclaimed page Lumeo made from public data: a draft brand kit and live Robinhood Chain stats for ${name}. Not made or endorsed by ${name}.` };
}

export function claimLabel(c: Claim): string {
  return c.method === "dns" ? `a DNS record on ${c.subject}` : c.method === "meta" ? `a tag on ${c.subject}` : c.method === "x" ? `a post from @${c.subject}` : c.method === "github" ? `a file in github.com/${c.subject}` : `the wallet ${c.subject.slice(0, 6)}…${c.subject.slice(-4)}`;
}

/** What anyone may read: everything but the key hash. */
export const publicProject = <T extends ChainProject>(p: T & { keyHash?: string | null }): ChainProject => {
  const { keyHash: _k, ...rest } = p;
  return rest;
};
