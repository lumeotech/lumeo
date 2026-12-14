/**
 * Build Record refresh (update 27) and Autopilot drafts (update 30), with storage, GitHub, the chain and GPU nodes
 * passed in, so it is tested without any of them.
 *
 * Light on the Worker: a Hub's sources are read on demand, at most once every 15 minutes per Hub (a claim in the
 * store stops two visitors from refreshing at once), a few small requests each time: per repo the latest releases
 * and commits (GitHub's API without a token; its public Atom feeds when the hourly limit is reached), and for the
 * deployer one nonce read plus one batched code read of the addresses its newest nonces created.
 */
import { getContractAddress } from "viem";
import { commitsFromApi, commitsFromAtom, contractShip, draftable, NONCE_WINDOW, PER_REPO, RECORD_TTL_MS, releasesFromApi, releasesFromAtom, shipPost, SHOW_SHIPS, sourceLabel, type Ship } from "../../lib/build-record.ts";
import { kitFromStored } from "../../lib/design/kits.ts";
import type { FormatId } from "../../lib/formats.ts";
import { hashKey, OWNER_KEY, type Hub } from "../../lib/hub.ts";
import { palette } from "../../lib/kit.ts";
import { sha256Hex } from "../../lib/receipt.ts";
import type { HubStore } from "./service.ts";

export type RecordState = { refreshedAt: string; nonce: number | null };
export type DraftGpu = { mode: "mock" | "live"; job: string | null; status: string; outputUrl: string | null; outputHash: string | null };
export type Draft = { id: string; slug: string; shipId: string; headline: string; caption: string; format: FormatId; sourceUrl: string; sourceLabel: string; createdAt: string; status: "new" | "done"; gpu: DraftGpu };

export type RecordStore = {
  state(slug: string): Promise<RecordState | null>;
  /** True when this caller may refresh now (no refresh in the last ttl); marks the refresh as started. */
  claim(slug: string, now: Date, ttlMs: number): Promise<boolean>;
  setState(slug: string, s: RecordState): Promise<void>;
  /** Stores ships not seen before and returns those. */
  addShips(ships: Ship[]): Promise<Ship[]>;
  ships(slug: string, limit: number): Promise<Ship[]>;
  addDraft(d: Draft): Promise<void>;
  drafts(slug: string, limit: number): Promise<Draft[]>;
  updateDraft(id: string, patch: Partial<Pick<Draft, "status">> & { gpu?: DraftGpu }): Promise<void>;
  removeDraft(id: string): Promise<void>;
  /** GPU jobs filed for the Hub's drafts in the last 24 hours. */
  gpuToday(slug: string): Promise<number>;
};
export type Gpu = {
  mode: "mock" | "live";
  submit(palette: string[], format: FormatId, seed: number): Promise<{ job: string; status: string }>;
  job(id: string): Promise<{ status: string; outputUrl: string | null }>;
  output(url: string): Promise<Uint8Array | null>;
};
export type RecordDeps = {
  hubs: HubStore;
  store: RecordStore;
  fetch: typeof fetch;
  rpc: (calls: { method: string; params: unknown[] }[]) => Promise<unknown[]>;
  gpu: Gpu;
  githubToken?: string | null;
  now?: () => Date;
};

export const DRAFTS_PER_REFRESH = 3;
export const GPU_PER_DAY = 4;
const ENDED = ["verified", "failed", "disputed", "refunded"];
const TIMEOUT = 6000;

export async function github(repo: string, what: "releases" | "commits", slug: string, now: string, d: Pick<RecordDeps, "fetch" | "githubToken">, limit = PER_REPO): Promise<Ship[]> {
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "user-agent": "lumeo-build-record" };
  if (d.githubToken) headers.authorization = `Bearer ${d.githubToken}`;
  try {
    const r = await d.fetch(`https://api.github.com/repos/${repo}/${what}?per_page=${limit}`, { headers, signal: AbortSignal.timeout(TIMEOUT) });
    if (r.ok) return what === "releases" ? releasesFromApi(await r.json(), repo, slug, now, limit) : commitsFromApi(await r.json(), repo, slug, now, limit);
    if (r.status === 404) return [];
  } catch { /* the feed below */ }
  try {
    const r = await d.fetch(`https://github.com/${repo}/${what}.atom`, { headers: { accept: "application/atom+xml", "user-agent": "lumeo-build-record" }, signal: AbortSignal.timeout(TIMEOUT) });
    if (r.ok) { const xml = (await r.text()).slice(0, 400_000); return what === "releases" ? releasesFromAtom(xml, repo, slug, now, limit) : commitsFromAtom(xml, repo, slug, now, limit); }
  } catch { /* nothing this time */ }
  return [];
}

/** Contracts the deployer created with its newest nonces: CREATE addresses that hold code now. */
async function contracts(deployer: `0x${string}`, slug: string, prevNonce: number | null, now: string, d: RecordDeps): Promise<{ ships: Ship[]; nonce: number | null }> {
  try {
    const [count] = await d.rpc([{ method: "eth_getTransactionCount", params: [deployer, "latest"] }]);
    const nonce = Number(BigInt(String(count)));
    if (!Number.isSafeInteger(nonce) || nonce <= 0) return { ships: [], nonce: Number.isSafeInteger(nonce) ? nonce : prevNonce };
    const from = Math.max(prevNonce ?? 0, nonce - NONCE_WINDOW, 0);
    if (from >= nonce) return { ships: [], nonce };
    const addresses = Array.from({ length: nonce - from }, (_, i) => getContractAddress({ from: deployer, nonce: BigInt(from + i) }));
    const codes = await d.rpc(addresses.map((a) => ({ method: "eth_getCode", params: [a, "latest"] })));
    return { ships: addresses.filter((_, i) => typeof codes[i] === "string" && (codes[i] as string).length > 2).map((a) => contractShip(slug, a, now)), nonce };
  } catch {
    return { ships: [], nonce: prevNonce };
  }
}

/** Reads the Hub's sources if they are due, stores new ships and, with Autopilot on, drafts posts for new releases and contracts. */
export async function refreshRecord(hub: Hub, d: RecordDeps): Promise<{ refreshed: boolean; added: Ship[]; drafted: number }> {
  const { repos, deployer, autopilot } = hub.record;
  if (!repos.length && !deployer) return { refreshed: false, added: [], drafted: 0 };
  const nowDate = d.now?.() ?? new Date();
  const now = nowDate.toISOString();
  const prev = await d.store.state(hub.slug);
  if (prev && nowDate.getTime() - Date.parse(prev.refreshedAt) < RECORD_TTL_MS) return { refreshed: false, added: [], drafted: 0 };
  if (!(await d.store.claim(hub.slug, nowDate, RECORD_TTL_MS))) return { refreshed: false, added: [], drafted: 0 };

  const reads = await Promise.all([
    ...repos.flatMap((r) => [github(r, "releases", hub.slug, now, d), github(r, "commits", hub.slug, now, d)]),
    deployer ? contracts(deployer as `0x${string}`, hub.slug, prev?.nonce ?? null, now, d) : Promise.resolve({ ships: [] as Ship[], nonce: null }),
  ]);
  const chain = reads.pop() as { ships: Ship[]; nonce: number | null };
  const found = [...(reads as Ship[][]).flat(), ...chain.ships];
  const added = await d.store.addShips(found);
  await d.store.setState(hub.slug, { refreshedAt: now, nonce: chain.nonce ?? prev?.nonce ?? null });

  // The first read fills the record with what is already there; only ships after it are news.
  let drafted = 0;
  if (prev && autopilot) {
    for (const s of added.filter(draftable).slice(0, DRAFTS_PER_REFRESH)) {
      if (await makeDraft(hub, s, d)) drafted++;
    }
  }
  return { refreshed: true, added, drafted };
}

/** A draft for a ship: the post in the Hub's kit, its caption, and a GPU-node background when that is switched on. */
export async function makeDraft(hub: Hub, s: Ship, d: RecordDeps): Promise<Draft | null> {
  const kit = kitFromStored(hub.kit);
  const post = shipPost(hub.name, s, kit);
  if (!post) return null;
  const seed = parseInt(s.id.slice(0, 8), 16) >>> 0;
  let gpu: DraftGpu = { mode: "mock", job: null, status: "none", outputUrl: null, outputHash: null };
  if (d.gpu.mode === "live" && (await d.store.gpuToday(hub.slug)) < GPU_PER_DAY) {
    try {
      const j = await d.gpu.submit(palette(kit), post.format, seed);
      gpu = { mode: "live", job: j.job, status: j.status, outputUrl: null, outputHash: null };
    } catch { /* drawn background instead */ }
  }
  const draft: Draft = {
    id: `dr_${s.id}`, slug: hub.slug, shipId: s.id, headline: post.headline, caption: post.caption, format: post.format,
    sourceUrl: s.url, sourceLabel: sourceLabel(s), createdAt: (d.now?.() ?? new Date()).toISOString(), status: "new", gpu,
  };
  await d.store.addDraft(draft);
  return draft;
}

type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

async function owned(slug: string, key: string, d: RecordDeps): Promise<Hub | Fail> {
  const hub = await d.hubs.bySlug(slug);
  if (!hub) return fail(404, "No Hub with that name.");
  if (!OWNER_KEY.test(key) || (await hashKey(key)) !== hub.keyHash) return fail(403, "That owner key does not open this Hub.");
  const { keyHash: _k, ...pub } = hub;
  return pub;
}

/** The owner's drafts. GPU jobs still running are read (a few per call); a verified output gets its SHA-256. */
export async function listDrafts(slug: string, key: string, d: RecordDeps): Promise<{ ok: true; drafts: Draft[] } | Fail> {
  const hub = await owned(slug, key, d);
  if ("ok" in hub) return hub;
  const drafts = await d.store.drafts(slug, 30);
  let reads = 0;
  for (const dr of drafts) {
    if (dr.gpu.mode !== "live" || !dr.gpu.job || (ENDED.includes(dr.gpu.status) && (dr.gpu.status !== "verified" || dr.gpu.outputHash)) || reads >= 3) continue;
    reads++;
    try {
      const j = await d.gpu.job(dr.gpu.job);
      const gpu: DraftGpu = { ...dr.gpu, status: j.status };
      if (j.status === "verified" && j.outputUrl && !gpu.outputHash) {
        const bytes = await d.gpu.output(j.outputUrl);
        if (bytes) { gpu.outputUrl = j.outputUrl; gpu.outputHash = await sha256Hex(bytes); }
      }
      dr.gpu = gpu;
      await d.store.updateDraft(dr.id, { gpu });
    } catch { /* read again next time */ }
  }
  return { ok: true, drafts };
}

export async function decideDraft(slug: string, key: string, id: string, decision: unknown, d: RecordDeps): Promise<{ ok: true } | Fail> {
  if (decision !== "done" && decision !== "delete") return fail(400, "decision: done or delete");
  const hub = await owned(slug, key, d);
  if ("ok" in hub) return hub;
  const dr = (await d.store.drafts(slug, 200)).find((x) => x.id === id);
  if (!dr) return fail(404, "No such draft on this Hub.");
  if (decision === "done") await d.store.updateDraft(id, { status: "done" });
  else await d.store.removeDraft(id);
  return { ok: true };
}

/** The owner makes a draft from any ship on the record (a commit, say), the same way Autopilot does. */
export async function draftShip(slug: string, key: string, shipId: string, d: RecordDeps): Promise<{ ok: true; draft: Draft } | Fail> {
  const hub = await owned(slug, key, d);
  if ("ok" in hub) return hub;
  const s = (await d.store.ships(slug, 200)).find((x) => x.id === shipId);
  if (!s) return fail(404, "No such ship on this Hub's record.");
  if ((await d.store.drafts(slug, 200)).some((x) => x.shipId === shipId)) return fail(409, "That ship already has a draft.");
  const dr = await makeDraft(hub, s, d);
  return dr ? { ok: true, draft: dr } : fail(422, "That ship's words do not pass the six checks in this kit.");
}

/** What anyone may see of renders: the GPU-node output hash of drafts whose job was verified. */
export function publicRenders(drafts: Draft[]): Record<string, { job: string; outputHash: string; outputUrl: string }> {
  const out: Record<string, { job: string; outputHash: string; outputUrl: string }> = {};
  for (const dr of drafts) if (dr.gpu.mode === "live" && dr.gpu.status === "verified" && dr.gpu.job && dr.gpu.outputHash && dr.gpu.outputUrl) out[dr.shipId] = { job: dr.gpu.job, outputHash: dr.gpu.outputHash, outputUrl: dr.gpu.outputUrl };
  return out;
}

export const recordLimit = SHOW_SHIPS;
