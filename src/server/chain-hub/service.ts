/**
 * Robinhood Chain Hub jobs and the claim flow (docs/chain-hub-plan.md), with the chain, the network and storage passed
 * in, so all of it is tested without them. The routes in src/app/api/chain-hub wire the real ones.
 */
import {
  barProblem, bestByToken, BASE_ASSETS, CHAIN_TOPIC, CLAIM_META, isSharedSite, claimCode, claimDomain, claimRecord, cleanTeam, DRAFT_READER, draftFrom, draftLogos, DEXSCREENER, DS_CHAIN, isToken,
  launchOf, oembedProves, oembedUrl, poolsFromLogs, postRef, projectSide, publicProject, readPair, V3_FACTORY,
  type ChainLog, type ChainProject, type ListItem, type Claim, type ClaimMethod, type Draft, type Launch, type ReadPair,
} from "../../lib/chain-hub.ts";
import type { SeenToken } from "../../lib/brand-alarm.ts";
import { decodeAbiString } from "../../lib/chart.ts";
import { hashKey, OWNER_KEY } from "../../lib/hub.ts";
import { POOL_MANAGER } from "../../lib/pnl.ts";
import { CLAIM_FILE, claimFileUrl, githubOwners, repoOf } from "../../lib/repo-posts.ts";
import { safeFetch, type Resolve } from "../../lib/safe-fetch.ts";
import { recordProof } from "../hub/service.ts";
import { alarmLink, type Telegram } from "../telegram/alarm.ts";
import { seenOf, type AlarmStore } from "./alarm.ts";
import type { PushStore } from "./push.ts";

export type StoredProject = ChainProject & { keyHash: string | null };
/** A project without its kits: the logo files in them make up most of a row. */
export type SlimProject = Omit<StoredProject, "draft" | "team">;
export type PoolRow = { pool: string; token: string | null; launch: Launch | null; foundAt: string; checkedAt: string | null };
export type Takedown = { id: string; token: string; reason: string; contact: string; createdAt: string };
export type ChainStore = AlarmStore & PushStore & {
  getState(k: string): Promise<string | null>;
  setState(k: string, v: string): Promise<void>;
  /** New pools are added; a known pool only gains a token or launch it lacked. */
  addPools(rows: PoolRow[]): Promise<void>;
  /** Pools to look up: never checked and found a day ago or more, or seen trading now and not checked for a day. */
  duePools(seen: string[], now: Date, limit: number): Promise<PoolRow[]>;
  markChecked(pools: string[], now: Date): Promise<void>;
  project(token: string): Promise<StoredProject | null>;
  projects(tokens: string[]): Promise<SlimProject[]>;
  saveProjects(ps: StoredProject[]): Promise<void>;
  /** Writes only what a refresh reads (status, figures, links, launch), so a kit or a claim saved meanwhile stays. */
  saveFigures(ps: SlimProject[]): Promise<void>;
  /** Listed or below-bar projects last looked up before `before`, oldest first. */
  stale(before: Date, limit: number): Promise<SlimProject[]>;
  /** An unclaimed project (listed, or below the bar like a page the radar opened) with no draft kit yet; else one whose last read failed before `retryBefore`, or was made by an older reader. */
  needsDraft(retryBefore: Date): Promise<StoredProject | null>;
  /** The first logo of a project's kit, without reading the rest of it; null when it has none. */
  logo(token: string): Promise<{ name: string; links: StoredProject["links"]; src: string } | null>;
  /** Listed projects, deepest pool first. */
  listed(limit: number): Promise<ListItem[]>;
  /** Tokens whose project lists this X account (lowercase), deepest pool first. */
  tokensOfX(handle: string): Promise<string[]>;
  /** Tokens with this ticker (uppercase), deepest pool first. */
  tokensOfSymbol(symbol: string): Promise<string[]>;
  addTakedown(t: Takedown): Promise<void>;
};
export type RpcCall = { method: string; params: unknown[] };
export type Deps = {
  store: ChainStore;
  /** One JSON-RPC batch; a failed call comes back as null. */
  rpc: (calls: RpcCall[]) => Promise<unknown[]>;
  fetch: typeof fetch;
  now?: () => Date;
  /** Discovery hands over every token it met, with its name: Brand alarm compares them. */
  seen?: (tokens: SeenToken[]) => Promise<void>;
};

const DAY = 86_400_000;
/** eth_getLogs takes at most 2,000 blocks; a batch at most 20 calls. One call is the swap sample, so 19 for the scan. */
export const SPAN = 2_000;
const SCAN_CALLS = 19;
/** Newest blocks read for swaps each tick (about 30 s of chain time, about 250 kB of logs). */
export const SWAP_SAMPLE = 250;
/** Where the forward scan starts on the first tick: about 85 minutes back. */
const FIRST_BACK = 40_000;
const DS_BATCH = 30;
const MAX_DUE = 90;
const REFRESH_MS = 3_600_000;
/** DEX Screener leaves a live token out of an answer now and then: a page stays listed this long on its last reading. */
const MISSING_MS = 6 * 3_600_000;
const DRAFT_RETRY_MS = 3 * DAY;
const MAX_RECEIPTS = 40;
/** New tokens whose name is read per tick, two calls each (about 30 open every 30 minutes). */
const MAX_NAMES = 50;

const hex = (n: number) => `0x${n.toString(16)}`;
const nowOf = (d: Pick<Deps, "now">) => d.now?.() ?? new Date();
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

async function dsJson(f: typeof fetch, path: string): Promise<unknown> {
  try {
    const r = await f(`${DEXSCREENER}${path}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** DEX Screener pairs by pool address or v4 pool id; null when DEX Screener did not answer. */
async function pairsOf(f: typeof fetch, pools: string[], now: Date): Promise<ReadPair[] | null> {
  const j = (await dsJson(f, `/latest/dex/pairs/${DS_CHAIN}/${pools.join(",")}`)) as { pairs?: unknown[] | null } | null;
  if (!j) return null;
  return (j.pairs ?? []).map((p) => readPair(p, now)).filter((p): p is ReadPair => !!p);
}
async function tokenPairs(f: typeof fetch, tokens: string[], now: Date): Promise<ReadPair[] | null> {
  const j = await dsJson(f, `/tokens/v1/${DS_CHAIN}/${tokens.join(",")}`);
  if (!Array.isArray(j)) return null;
  return j.map((p) => readPair(p, now)).filter((p): p is ReadPair => !!p);
}

export type TickResult = { scanned: [number, number] | null; pools: number; checked: number; added: number; refreshed: number };

/** A full scan, lookup or refresh: there may be more waiting. */
export const moreToDiscover = (r: TickResult) => (!!r.scanned && r.scanned[1] - r.scanned[0] + 1 >= SCAN_CALLS * SPAN) || r.checked >= MAX_DUE || r.refreshed >= DS_BATCH;

/** A new page for a token that clears the bar. */
export const newPage = (r: ReadPair, launch: Launch | null, now: Date): StoredProject => ({
  token: r.token.address, status: "listed", name: r.token.name, symbol: r.token.symbol, market: r.market, links: r.links, launch,
  draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: now.toISOString(), updatedAt: now.toISOString(),
});

/** One discovery tick: scan new pools and a sample of swaps, look up due pools on DEX Screener, refresh stale pages. */
export async function discover(d: Deps): Promise<TickResult> {
  const now = nowOf(d);
  const [h] = await d.rpc([{ method: "eth_blockNumber", params: [] }]);
  const head = typeof h === "string" ? Number.parseInt(h, 16) : NaN;
  if (!Number.isFinite(head)) throw new Error("no head block");
  const saved = Number(await d.store.getState("cursor"));
  const from = Number.isFinite(saved) && saved > 0 ? saved : head - FIRST_BACK;
  const ranges: [number, number][] = [];
  for (let b = from; b <= head && ranges.length < SCAN_CALLS; b += SPAN) ranges.push([b, Math.min(head, b + SPAN - 1)]);
  const calls: RpcCall[] = ranges.map(([a, b]) => ({
    method: "eth_getLogs", params: [{ address: [POOL_MANAGER, V3_FACTORY], topics: [[CHAIN_TOPIC.initialize, CHAIN_TOPIC.poolCreated]], fromBlock: hex(a), toBlock: hex(b) }],
  }));
  calls.push({ method: "eth_getLogs", params: [{ topics: [[CHAIN_TOPIC.swapV3, CHAIN_TOPIC.swapV4]], fromBlock: hex(head - SWAP_SAMPLE + 1), toBlock: hex(head) }] });
  const res = await d.rpc(calls);
  // The cursor stops at the first range that failed, so nothing is skipped.
  let ok = 0;
  while (ok < ranges.length && Array.isArray(res[ok])) ok++;
  const logs = [...res.slice(0, ok), res[ranges.length]].filter(Array.isArray).flat() as ChainLog[];
  const found = poolsFromLogs(logs);

  // Pons: the launch wallet, when the token minted in the transaction that made its pool.
  const made = found.filter((p) => p.via === "v4" && p.tokens && projectSide(p.tokens)).slice(0, MAX_RECEIPTS);
  const receipts = made.length ? (await Promise.all(chunks(made, 20).map((c) => d.rpc(c.map((p) => ({ method: "eth_getTransactionReceipt", params: [p.tx] })))))).flat() : [];
  const launches = new Map(made.map((p, i) => [p.pool, launchOf(receipts[i] as Parameters<typeof launchOf>[0], projectSide(p.tokens!)!)]));

  const rows: PoolRow[] = [];
  for (const p of found) {
    const token = p.tokens ? projectSide(p.tokens) : null;
    if (p.tokens && !token) continue;
    rows.push({ pool: p.pool, token, launch: launches.get(p.pool) ?? null, foundAt: now.toISOString(), checkedAt: null });
  }
  if (rows.length) await d.store.addPools(rows);
  if (ok) await d.store.setState("cursor", String(ranges[ok - 1][1] + 1));

  // A new token's name, from the chain: DEX Screener is asked about it a day later, or once it trades.
  const seen: SeenToken[] = [];
  if (d.seen) {
    const made = [...new Set(rows.flatMap((p) => p.token ?? []))].slice(0, MAX_NAMES);
    const words = (await Promise.all(chunks(made, 10).map((c) => d.rpc(c.flatMap((to) => ["0x06fdde03", "0x95d89b41"].map((data) => ({ method: "eth_call", params: [{ to, data }, "latest"] }))))
      // No names this time must not stop the figures below: DEX Screener names these tokens later.
      .catch(() => new Array<unknown>(c.length * 2).fill(null))))).flat();
    const word = (i: number) => (typeof words[i] === "string" ? decodeAbiString(words[i]) : "");
    made.forEach((token, i) => seen.push({ token, name: word(i * 2), symbol: word(i * 2 + 1), links: { website: null, x: null }, openedAt: now.toISOString() }));
  }

  // DEX Screener: due pools, then pages whose figures are older than an hour.
  const due = await d.store.duePools(found.filter((p) => p.via === "swap").map((p) => p.pool), now, MAX_DUE);
  const read: ReadPair[] = [];
  const checked: string[] = [];
  for (const c of chunks(due, DS_BATCH)) {
    const got = await pairsOf(d.fetch, c.map((p) => p.pool), now);
    if (!got) continue;
    // The pool found here may be a side pool. The page shows the token's main one, as the refresh below does.
    const tokens = [...new Set(got.map((p) => p.token.address))];
    const main = tokens.length ? await tokenPairs(d.fetch, tokens, now) : [];
    if (!main) continue;
    read.push(...main);
    checked.push(...c.map((p) => p.pool));
  }
  if (checked.length) await d.store.markChecked(checked, now);
  const stale = await d.store.stale(new Date(now.getTime() - REFRESH_MS), DS_BATCH);
  const fresh = stale.length ? await tokenPairs(d.fetch, stale.map((p) => p.token), now) : null;
  const best = bestByToken([...read, ...(fresh ?? [])]);

  const launchOfToken = new Map(due.filter((p) => p.token && p.launch).map((p) => [p.token!, p.launch!]));
  const known = new Map((await d.store.projects([...best.keys()].filter((t) => !stale.some((s) => s.token === t)))).map((p) => [p.token, p]));
  for (const s of stale) known.set(s.token, s);
  const save: StoredProject[] = [], fresher: SlimProject[] = [];
  let added = 0;
  for (const [token, r] of best) {
    if (BASE_ASSETS.has(token)) continue;
    const cur = known.get(token);
    if (cur?.status === "removed") continue;
    // DEX Screener often lists no socials for a new token: keep the links the page already had (from the radar, say).
    const links = cur ? { website: r.links.website ?? cur.links.website, x: r.links.x ?? cur.links.x } : r.links;
    const problem = barProblem(r.market, links, now, r.token.name);
    if (!cur) {
      if (problem) continue;
      added++;
      save.push(newPage(r, launchOfToken.get(token) ?? null, now));
      continue;
    }
    fresher.push({
      ...cur, market: r.market, links, launch: cur.launch ?? launchOfToken.get(token) ?? null,
      status: problem ? "below" : "listed", belowSince: problem ? cur.belowSince ?? now.toISOString() : null, updatedAt: now.toISOString(),
    });
  }
  // A stale page DEX Screener had nothing for keeps its figures and their own date, and drops below the bar once they are old.
  if (fresh) for (const s of stale) if (!best.has(s.token)) {
    const gone = !s.market || now.getTime() - Date.parse(s.market.checkedAt) >= MISSING_MS;
    fresher.push({ ...s, ...(gone ? { status: "below" as const, belowSince: s.belowSince ?? now.toISOString() } : {}), updatedAt: now.toISOString() });
  }
  if (save.length) await d.store.saveProjects(save);
  if (fresher.length) await d.store.saveFigures(fresher);
  await d.seen?.([...seen, ...[...best.values()].map(seenOf)]);
  return { scanned: ok ? [ranges[0][0], ranges[ok - 1][1]] : null, pools: found.length, checked: checked.length, added, refreshed: fresh ? stale.length : 0 };
}

/** One draft kit per call: read the website (or the X profile) the team listed, keep what was found. */
export async function draftTick(d: Pick<Deps, "store" | "now"> & { readLink: (link: string) => Promise<Parameters<typeof draftFrom>[0]> }): Promise<{ token: string; ok: boolean } | null> {
  const now = nowOf(d);
  const p = await d.store.needsDraft(new Date(now.getTime() - DRAFT_RETRY_MS));
  if (!p) return null;
  const link = (p.links.website && !isSharedSite(p.links.website) ? p.links.website : null) ?? (p.links.x ? `@${p.links.x}` : null);
  let draft: Draft;
  if (!link) draft = { ok: false, readAt: now.toISOString(), error: "no website or X account listed" };
  else {
    try { draft = draftFrom(await d.readLink(link), now); }
    catch (e) { draft = { ok: false, readAt: now.toISOString(), error: e instanceof Error ? e.message.slice(0, 200) : "could not read the site" }; }
  }
  // Read before the claim landed? A claimed page keeps the kit its team locked.
  const cur = await d.store.project(p.token);
  if (!cur || cur.claim || cur.status === "removed") return null;
  // The site did not answer a second reading: keep the kit from the first.
  if (!draft.ok && cur.draft?.ok && !isSharedSite(cur.draft.source)) draft = { ...cur.draft, logos: draftLogos(cur.draft.logos), reader: DRAFT_READER };
  await d.store.saveProjects([{ ...cur, draft, updatedAt: now.toISOString() }]);
  return { token: p.token, ok: draft.ok };
}

// ---- claim, edit, remove ---------------------------------------------------------------------------------------

export type Result = { ok: true; project: ChainProject } | { ok: false; status: number; error: string };
const fail = (status: number, error: string) => ({ ok: false as const, status, error });
export type ProofInput = { method: string; post?: string; repo?: string };
export type ProofDeps = Deps & {
  /** The wallet signed in on this request (SIWE session), or null. */
  wallet: string | null;
  resolve?: Resolve;
};

/** The token's owner() (null when it has none, renounced it, or the call fails). */
async function ownerOf(d: Pick<Deps, "rpc">, token: string): Promise<string | null> {
  try {
    const [r] = await d.rpc([{ method: "eth_call", params: [{ to: token, data: "0x8da5cb5b" }, "latest"] }]);
    const a = typeof r === "string" && r.length >= 66 ? `0x${r.slice(-40)}`.toLowerCase() : null;
    return a && !/^0x0{40}$/.test(a) ? a : null;
  } catch { return null; }
}

/** Checks one proof that whoever holds the key speaks for the project. */
async function prove(p: StoredProject, keyHash: string, input: ProofInput, d: ProofDeps): Promise<{ method: ClaimMethod; subject: string } | { status: number; error: string }> {
  if (input.method === "domain") {
    const domain = claimDomain(p.links);
    if (!domain) return { status: 400, error: "The project lists no website on DEX Screener, so it cannot be proved by domain. Use X or the wallet." };
    const via = await recordProof(domain, CLAIM_META, claimRecord(p.token, keyHash), d.fetch);
    return via ? { method: via, subject: domain } : { status: 403, error: `No claim record found. Add the TXT record at _lumeo.${domain} or the meta tag on https://${domain}/, wait a minute, then check again.` };
  }
  if (input.method === "x") {
    if (!p.links.x) return { status: 400, error: "The project lists no X account on DEX Screener. Use the domain or the wallet." };
    const ref = postRef(String(input.post ?? ""));
    if (!ref) return { status: 400, error: "Paste the link to the post, like https://x.com/name/status/123…" };
    let j: unknown = null;
    try {
      const r = await d.fetch(oembedUrl(ref.url), { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      j = r.ok ? await r.json() : null;
    } catch { /* below */ }
    if (!j) return { status: 502, error: "X did not show that post. Check that it is public, then try again." };
    return oembedProves(j, p.links.x, claimCode(keyHash)) ? { method: "x", subject: p.links.x } : { status: 403, error: `That post is not from @${p.links.x}, or it does not carry the code ${claimCode(keyHash)}.` };
  }
  if (input.method === "wallet") {
    if (!d.wallet) return { status: 401, error: "Sign in with the wallet first." };
    const w = d.wallet.toLowerCase();
    if (p.launch?.wallet === w) return { method: "wallet", subject: w };
    if ((await ownerOf(d, p.token)) === w) return { method: "wallet", subject: w };
    return { status: 403, error: "This wallet did not launch the token on Pons and is not its owner()." };
  }
  if (input.method === "github") {
    const site = claimDomain(p.links), repo = repoOf(String(input.repo ?? ""))?.toLowerCase();
    if (!site) return { status: 400, error: "The project lists no website on DEX Screener, so nothing ties a repo to it. Use X or the wallet." };
    if (!repo) return { status: 400, error: "Paste the repo, like github.com/you/repo." };
    // The website says which GitHub account is the team's, and the file says this person can push there.
    const page = await safeFetch(`https://${site}/`, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/html", fetchImpl: d.fetch, resolve: d.resolve }).catch(() => null);
    if (!page || page.status < 200 || page.status >= 300) return { status: 502, error: `https://${site}/ did not answer, so Lumeo could not see which GitHub account it links to. Try again in a minute.` };
    const owners = githubOwners(new TextDecoder().decode(page.bytes)), owner = repo.split("/")[0];
    if (!owners.includes(owner)) return { status: 403, error: `https://${site}/ does not link to github.com/${owner}. Add the link to your home page, or use another proof.` };
    if (owners.length > 1) return { status: 403, error: `https://${site}/ links to more than one GitHub account (${owners.slice(0, 3).join(", ")}), so it does not say which one is the team's. Use another proof.` };
    const file = await d.fetch(claimFileUrl(repo), { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.text() : null), () => null);
    return file?.slice(0, 2000).includes(claimRecord(p.token, keyHash)) ? { method: "github", subject: repo }
      : { status: 403, error: `${CLAIM_FILE} with your claim line is not in github.com/${repo} yet. Commit it to the default branch. GitHub can take up to five minutes to show a new file.` };
  }
  return { status: 400, error: "method: domain, x, wallet or github" };
}

const sameProof = (c: Claim, m: ClaimMethod, subject: string) => c.subject === subject && (c.method === m || ((c.method === "dns" || c.method === "meta") && (m === "dns" || m === "meta")));

async function opened(token: string, d: Pick<Deps, "store">): Promise<StoredProject | ReturnType<typeof fail>> {
  const t = token.toLowerCase();
  if (!isToken(t)) return fail(404, "No page for that token.");
  const p = await d.store.project(t);
  return p && p.status !== "removed" ? p : fail(404, "No page for that token.");
}

/** Claim a page: a fresh owner key and one proof. A claimed page can be taken back only with the same proof (a lost key). */
export async function claim(input: ProofInput & { token: string; key: string }, d: ProofDeps): Promise<Result> {
  const p = await opened(input.token, d);
  if ("ok" in p) return p;
  if (!OWNER_KEY.test(input.key)) return fail(400, "the owner key is missing or damaged");
  const keyHash = await hashKey(input.key);
  const proof = await prove(p, keyHash, input, d);
  if ("error" in proof) return fail(proof.status, proof.error);
  if (p.claim && !sameProof(p.claim, proof.method, proof.subject)) return fail(409, "This page is already claimed through another proof. Only that proof can replace its key.");
  const now = nowOf(d).toISOString();
  const next: StoredProject = { ...p, claim: { method: proof.method, subject: proof.subject, at: now }, keyHash, updatedAt: now };
  await d.store.saveProjects([next]);
  return { ok: true, project: publicProject(next) };
}

async function withKey(token: string, key: string, d: Pick<Deps, "store">): Promise<StoredProject | ReturnType<typeof fail>> {
  const p = await opened(token, d);
  if ("ok" in p) return p;
  if (!p.keyHash || !OWNER_KEY.test(key) || (await hashKey(key)) !== p.keyHash) return fail(403, "That owner key does not open this page.");
  return p;
}

/** The team edits its page: name, tagline, kit and links, checked as the Hub checks them. The kit stays locked to this. */
export async function update(input: { token: string; key: string; content: unknown }, d: Pick<Deps, "store" | "now">): Promise<Result> {
  const p = await withKey(input.token, input.key, d);
  if ("ok" in p) return p;
  const team = cleanTeam(input.content);
  if (typeof team === "string") return fail(400, team);
  const next: StoredProject = { ...p, team, updatedAt: nowOf(d).toISOString() };
  await d.store.saveProjects([next]);
  return { ok: true, project: publicProject(next) };
}

/** Brand alarm for the team: whether it is on, and while it is off the link that connects a Telegram group (null: the bot is not set up). `off` switches it off. */
export async function alarm(input: { token: string; key: string; off?: boolean }, d: Pick<Deps, "store" | "now"> & { telegram: Telegram | null }): Promise<{ ok: true; on: boolean; link: string | null } | ReturnType<typeof fail>> {
  const p = await withKey(input.token, input.key, d);
  if ("ok" in p) return p;
  if (input.off) await d.store.setAlarm(p.token, null);
  const on = await d.store.alarmOn(p.token);
  return { ok: true, on, link: on || !d.telegram ? null : await alarmLink(d.telegram, p, nowOf(d)) };
}

/** What is left of a removed page: the token, so discovery never lists it again. */
const tombstone = (p: StoredProject, now: string): StoredProject => ({
  token: p.token, status: "removed", name: "", symbol: "", market: null, links: { website: null, x: null }, launch: null, draft: null, claim: null, team: null, keyHash: null,
  belowSince: null, createdAt: p.createdAt, updatedAt: now,
});

/**
 * Take a page down. With the owner key, or with a proof (the same as a claim, with a fresh key), it goes at once and for
 * good. Without either, the request is kept for the Lumeo team to review and nothing changes.
 */
export async function takedown(
  input: { token: string; key?: string; method?: string; post?: string; repo?: string; reason?: string; contact?: string },
  d: ProofDeps & { newId: () => string },
): Promise<{ ok: true; removed: boolean } | { ok: false; status: number; error: string }> {
  const p = await opened(input.token, d);
  if ("ok" in p) return p;
  const now = nowOf(d).toISOString();
  const key = String(input.key ?? "");
  if (key && p.keyHash && OWNER_KEY.test(key) && (await hashKey(key)) === p.keyHash) {
    await d.store.saveProjects([tombstone(p, now)]);
    await d.store.dropAlikes(p.token);
    return { ok: true, removed: true };
  }
  if (input.method) {
    if (!OWNER_KEY.test(key)) return fail(400, "the owner key is missing or damaged");
    const proof = await prove(p, await hashKey(key), { method: input.method, post: input.post, repo: input.repo }, d);
    if ("error" in proof) return fail(proof.status, proof.error);
    if (p.claim && !sameProof(p.claim, proof.method, proof.subject)) return fail(409, "This page is claimed through another proof. Its team can remove it, or send a request for review.");
    await d.store.saveProjects([tombstone(p, now)]);
    await d.store.dropAlikes(p.token);
    return { ok: true, removed: true };
  }
  const reason = String(input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (reason.length < 5) return fail(400, "Say in a few words why the page should go.");
  await d.store.addTakedown({ id: d.newId(), token: p.token, reason, contact: String(input.contact ?? "").replace(/\s+/g, " ").trim().slice(0, 120), createdAt: now });
  return { ok: true, removed: false };
}
