/**
 * Build Record (update 27): a Hub's timeline of what the project shipped, read from public sources only: GitHub
 * releases and commits of the repos the owner lists, and contracts the domain-verified deployer created on Robinhood
 * Chain. Every entry keeps its source (release tag, commit hash or contract address) and a link to it. Lumeo ranks
 * and scores nothing: it is a record, not research.
 */
import { AGENT_CHAIN } from "./agent.ts";
import { fittingFormat } from "./fit.ts";
import type { FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { SITE } from "./proof.ts";

export type ShipKind = "release" | "commit" | "contract";
export type Ship = {
  id: string;
  slug: string;
  kind: ShipKind;
  /** owner/name for GitHub ships, null for contracts. */
  repo: string | null;
  /** The source: release tag, commit hash or contract address. */
  ref: string;
  title: string;
  url: string;
  /** When the source says it happened; for contracts, when Lumeo first saw the code (an RPC has no creation time). */
  at: string;
};

export const RECORD_TTL_MS = 15 * 60_000;
export const SHOW_SHIPS = 40;
export const PER_REPO = 5;
export const NONCE_WINDOW = 30;

/** A short stable id for a ship: the same source always gets the same id (two FNV-1a hashes, 10 hex characters). */
export function shipId(slug: string, kind: ShipKind, ref: string): string {
  const s = `${slug}|${kind}|${ref.toLowerCase()}`;
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193 + 2 * i + 1) >>> 0;
  }
  return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).slice(0, 10);
}
export const SHIP_ID = /^[0-9a-f]{10}$/;

export const shipPath = (slug: string, id: string) => `/b/${slug}/s/${id}`;
export const shipUrl = (slug: string, id: string) => `${SITE}${shipPath(slug, id)}`;
/** The line under a ship's visual, like a proof line: where anyone checks it. */
export const shipLine = (slug: string, id: string) => `Shipped: lumeo.technology${shipPath(slug, id)}`;
export const explorerAddress = (a: string) => `${AGENT_CHAIN.explorer}/address/${a}`;
const shortHex = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;
const iso = (v: unknown, fallback: string) => { const t = typeof v === "string" ? Date.parse(v) : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : fallback; };
const firstLine = (s: string) => s.split(/\r?\n/)[0].replace(/\s+/g, " ").trim();

/** The source as people read it: "owner/name v1.2.0", "owner/name a1b2c3d", "0x12ab…cdef". */
export function sourceLabel(s: Pick<Ship, "kind" | "repo" | "ref">): string {
  if (s.kind === "contract") return shortHex(s.ref);
  return `${s.repo} ${s.kind === "commit" ? s.ref.slice(0, 7) : s.ref}`;
}

type Raw = Record<string, unknown>;

/** GitHub's REST answers: /repos/{repo}/releases and /repos/{repo}/commits. Drafts are left out. */
export function releasesFromApi(json: unknown, repo: string, slug: string, now: string, limit = PER_REPO): Ship[] {
  if (!Array.isArray(json)) return [];
  return (json as Raw[]).filter((r) => r && r.draft !== true && typeof r.tag_name === "string" && typeof r.html_url === "string").slice(0, limit).map((r) => {
    const tag = String(r.tag_name).slice(0, 60);
    const name = typeof r.name === "string" && r.name.trim() ? firstLine(r.name).slice(0, 100) : tag;
    return { id: shipId(slug, "release", `${repo}@${tag}`), slug, kind: "release" as const, repo, ref: tag, title: name, url: String(r.html_url), at: iso(r.published_at ?? r.created_at, now) };
  });
}
export function commitsFromApi(json: unknown, repo: string, slug: string, now: string, limit = PER_REPO): Ship[] {
  if (!Array.isArray(json)) return [];
  return (json as Raw[]).filter((c) => c && typeof c.sha === "string" && /^[0-9a-f]{40}$/.test(c.sha as string)).slice(0, limit).map((c) => {
    const commit = (c.commit ?? {}) as Raw;
    const sha = String(c.sha);
    return { id: shipId(slug, "commit", sha), slug, kind: "commit" as const, repo, ref: sha, title: firstLine(String(commit.message ?? "")).slice(0, 120) || sha.slice(0, 7), url: `https://github.com/${repo}/commit/${sha}`, at: iso((commit.committer as Raw)?.date ?? (commit.author as Raw)?.date, now) };
  });
}

const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
function atomEntries(xml: string) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => {
    const e = m[1];
    return {
      id: unxml(e.match(/<id>([\s\S]*?)<\/id>/)?.[1] ?? ""),
      title: unxml(e.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? ""),
      href: e.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? "",
      updated: e.match(/<updated>([\s\S]*?)<\/updated>/)?.[1] ?? "",
    };
  });
}
/** GitHub's public Atom feeds (github.com/{repo}/releases.atom, /commits.atom): used when the API's hourly limit is reached. */
export function releasesFromAtom(xml: string, repo: string, slug: string, now: string, limit = PER_REPO): Ship[] {
  return atomEntries(xml).flatMap((e) => {
    const tag = decodeURIComponent(e.href.match(/\/releases\/tag\/([^"?#]+)$/)?.[1] ?? "").slice(0, 60);
    if (!tag || !e.href.startsWith(`https://github.com/${repo}/`)) return [];
    return [{ id: shipId(slug, "release", `${repo}@${tag}`), slug, kind: "release" as const, repo, ref: tag, title: firstLine(e.title).slice(0, 100) || tag, url: e.href, at: iso(e.updated, now) }];
  }).slice(0, limit);
}
export function commitsFromAtom(xml: string, repo: string, slug: string, now: string, limit = PER_REPO): Ship[] {
  return atomEntries(xml).flatMap((e) => {
    const sha = e.id.match(/Commit\/([0-9a-f]{40})$/)?.[1];
    if (!sha) return [];
    return [{ id: shipId(slug, "commit", sha), slug, kind: "commit" as const, repo, ref: sha, title: firstLine(e.title).slice(0, 120) || sha.slice(0, 7), url: `https://github.com/${repo}/commit/${sha}`, at: iso(e.updated, now) }];
  }).slice(0, limit);
}

export function contractShip(slug: string, address: string, now: string): Ship {
  const a = address.toLowerCase();
  return { id: shipId(slug, "contract", a), slug, kind: "contract", repo: null, ref: a, title: `Contract ${shortHex(a)}`, url: explorerAddress(a), at: now };
}

/** Releases and new contracts become drafts; single commits stay on the record (each can still be made into a post). */
export const draftable = (s: Pick<Ship, "kind">) => s.kind !== "commit";

/**
 * A post for a ship, from the source's own words only, so every figure in it (a version, a hash) is the source's.
 * The headline is tried shorter until it passes the six checks in the kit, with the ship's line and QR.
 */
export function shipPost(hubName: string, s: Ship, kit: Kit): { headline: string; caption: string; format: FormatId } | null {
  const repoName = s.repo?.split("/")[1] ?? "";
  const candidates: string[] = s.kind === "release"
    ? [s.title !== s.ref && s.title.length <= 60 ? `${hubName} ${s.ref} is out: ${s.title}` : "", `${hubName} ${s.ref} is out`, `${s.ref} is out`]
    : s.kind === "commit"
      ? [`Shipped on ${repoName}: ${s.title.slice(0, 70).trim()}`, `Shipped: ${s.title.slice(0, 50).trim()}`, `New on ${repoName}`]
      : [`New ${hubName} contract: live on ${AGENT_CHAIN.name}`, `New contract: live on ${AGENT_CHAIN.name}`];
  const proof = { line: shipLine(s.slug, s.id), qr: shipUrl(s.slug, s.id) };
  for (const headline of candidates.filter(Boolean)) {
    const format = fittingFormat(kit, headline, proof);
    if (!format) continue;
    const caption = s.kind === "release"
      ? `${hubName} ${s.ref} is out${s.title !== s.ref ? `: ${s.title}` : ""}.\n\nRelease notes: ${s.url}`
      : s.kind === "commit"
        ? `Shipped on ${s.repo}: ${s.title}\n\n${s.url}`
        : `New ${hubName} contract live on ${AGENT_CHAIN.name}: ${s.ref}\n\n${s.url}`;
    return { headline, caption: caption.slice(0, 1000), format };
  }
  return null;
}

/** Numbers that appear in a text (for the guard that a caption only carries the source's own figures). */
export const figuresIn = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? [];
