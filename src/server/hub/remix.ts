/**
 * The remix queue (update 28), with storage and chain reads passed in so it is tested without them. Anyone sends; the
 * Hub's owner (the owner key) approves, rejects or later removes. Rejected remixes are deleted, not kept.
 */
import { hashKey, OWNER_KEY, postFigure } from "../../lib/hub.ts";
import { cleanRemix, MAX_PENDING, MAX_PER_DAY, newRemixId, QUEUE_PAGE, REMIX_ID, remixLayout, remixSeed, WALL_SIZE, type Remix } from "../../lib/remix.ts";
import type { HubStore, StoredHub } from "./service.ts";

export type RemixRow = Remix & { image: string | null };
export type RemixStore = {
  add(r: RemixRow): Promise<void>;
  /** Pending remixes of the Hub, and all remixes it received in the last 24 hours. */
  counts(slug: string): Promise<{ pending: number; today: number }>;
  /** Pending: oldest first. Approved: newest first. */
  list(slug: string, status: Remix["status"], limit: number, withImages: boolean): Promise<RemixRow[]>;
  get(id: string): Promise<RemixRow | null>;
  approve(id: string): Promise<void>;
  remove(id: string): Promise<void>;
};
export type RemixDeps = { hubs: HubStore; remixes: RemixStore; events: (tx: string) => Promise<{ exact: string }[]>; now?: () => Date };
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
const pub = ({ image, ...r }: RemixRow): Remix => ({ ...r, hasImage: r.hasImage || !!image });

/** A visitor sends a remix of a Hub that takes them. */
export async function submit(slug: string, raw: unknown, d: RemixDeps): Promise<{ ok: true; id: string } | Fail> {
  const hub = await d.hubs.bySlug(slug);
  if (!hub) return fail(404, "No Hub with that name.");
  if (!hub.remix) return fail(403, `${hub.name} does not take community posts.`);
  const r = cleanRemix(raw);
  if (typeof r === "string") return fail(400, r);
  const id = newRemixId();
  if (!remixLayout(hub.kit, r, remixSeed(id))) return fail(422, `These words do not pass the six checks in ${hub.name}'s kit as this format: make them shorter or pick another format.`);
  let figure: string | null = null;
  if (r.tx) {
    let evs: { exact: string }[];
    try { evs = await d.events(r.tx); } catch { return fail(503, "Could not read that transaction on Robinhood Chain right now: try again in a minute."); }
    figure = postFigure(r.text, evs);
    if (!figure) return fail(422, "With a transaction, the words must carry its exact figure, as Lumeo prints it, and no other figure.");
  }
  const c = await d.remixes.counts(slug);
  if (c.pending >= MAX_PENDING) return fail(429, `${hub.name}'s queue is full. Try again after the team has gone through it.`);
  if (c.today >= MAX_PER_DAY) return fail(429, `${hub.name} has had enough community posts for today. Try again tomorrow.`);
  await d.remixes.add({ id, slug, text: r.text, format: r.format, credit: r.credit, tx: r.tx, figure, image: r.image, hasImage: !!r.image, status: "pending", createdAt: (d.now?.() ?? new Date()).toISOString() });
  return { ok: true, id };
}

async function owner(slug: string, key: string, d: RemixDeps): Promise<StoredHub | Fail> {
  const hub = await d.hubs.bySlug(slug);
  if (!hub) return fail(404, "No Hub with that name.");
  if (!OWNER_KEY.test(key) || (await hashKey(key)) !== hub.keyHash) return fail(403, "That owner key does not open this Hub.");
  return hub;
}

/** The owner's view: the oldest pending remixes (with their images) and the approved ones. */
export async function queue(slug: string, key: string, d: RemixDeps) {
  const hub = await owner(slug, key, d);
  if ("ok" in hub) return hub;
  const [pending, approved, c] = await Promise.all([d.remixes.list(slug, "pending", QUEUE_PAGE, true), d.remixes.list(slug, "approved", WALL_SIZE, false), d.remixes.counts(slug)]);
  return { ok: true as const, pending: pending.map((r) => ({ ...pub(r), image: r.image })), approved: approved.map(pub), waiting: c.pending };
}

/** Approve a pending remix, or reject (delete) one, or take an approved one down. */
export async function decide(slug: string, key: string, id: string, decision: unknown, d: RemixDeps): Promise<{ ok: true } | Fail> {
  if (decision !== "approve" && decision !== "reject" && decision !== "remove") return fail(400, "decision: approve, reject or remove");
  const hub = await owner(slug, key, d);
  if ("ok" in hub) return hub;
  const r = REMIX_ID.test(id) ? await d.remixes.get(id) : null;
  if (!r || r.slug !== slug) return fail(404, "No such remix on this Hub.");
  if (decision === "approve") {
    if (r.status !== "pending") return fail(409, "Already approved.");
    await d.remixes.approve(id);
  } else await d.remixes.remove(id);
  return { ok: true };
}

/** The Hub's wall: approved remixes, newest first, without image bytes (those load from their own address). */
export async function wall(slug: string, d: RemixDeps): Promise<Remix[]> {
  return (await d.remixes.list(slug, "approved", WALL_SIZE, false)).map(pub);
}

/** An approved remix's image, as bytes. Pending images are only shown to the owner, in the queue. */
export async function approvedImage(id: string, d: RemixDeps): Promise<{ type: string; bytes: Uint8Array } | null> {
  if (!REMIX_ID.test(id)) return null;
  const r = await d.remixes.get(id);
  if (!r || r.status !== "approved" || !r.image) return null;
  const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(r.image);
  if (!m) return null;
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
}
