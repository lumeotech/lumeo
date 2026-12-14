/**
 * Posts from a public GitHub repo: its releases and commits as sentences the studio can lay out. The words are the
 * team's own commit titles with the developer's shorthand taken off, so nothing is claimed that the repo does not say.
 * Pure: src/server/github.ts reads GitHub.
 */
import { sourceLabel, type Ship } from "./build-record.ts";
import { repoName } from "./hub.ts";
import { FIGURE, MAX_TEXT, parseAnnouncement } from "./parse.ts";

export type RepoPost = { id: string; kind: "release" | "commit"; text: string; label: string; url: string; at: string };
export type RepoRead = { repo: string; name: string; description: string | null; homepage: string | null; branch: string; posts: RepoPost[] };

/** "owner/name" from "owner/name" or any github.com link inside a repo; null for everything else. */
export function repoOf(v: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+\/[^/?#\s]+)/i.exec(v.trim());
  return repoName(m ? m[1] : v);
}
export const repoUrl = (repo: string) => `https://github.com/${repo}`;

/** Work nobody outside the team would read about. */
const CHORE = /^(merge|revert|wip|bump|chore|ci|build|test|tests|style|lint|typo|fixup|squash|docs?)\b|^(update|updates|fix|fixes|changes|cleanup|initial commit|first commit|readme)[.!]*$|\b(lockfile|package-lock|changelog|gitignore|typos?)\b|\[(skip ci|ci skip|bot)\]/i;
const HEAD_MAX = 60;

/** A commit title as a person would say it: no "feat(ui):", no "(#42)", a capital first. Null for chores. */
export function plainTitle(title: string): string | null {
  const t = title.replace(/\s+/g, " ").replace(/\s*\(#\d+\)\s*$/, "").trim();
  if (CHORE.test(t)) return null;
  const s = t.replace(/^[a-z][\w ./-]{0,24}(?:\([^)]*\))?!?:\s+/i, "").replace(/^:\w+:\s*/, "").replace(/[\s.;,]+$/, "");
  if (CHORE.test(s) || s.split(" ").length < 3) return null;
  return s[0].toUpperCase() + s.slice(1);
}

/** The sentence for a change: its first clause as the headline, the rest (or the project) as the line under it. Words are never cut. */
export function changeLine(title: string, project: string): string {
  const under = `New in ${project}`, m = /^(.{8,}?)(?:[:;]\s+|\s+[–—-]\s+|,\s+(?=(?:and|so|with|which|but|plus)\b)|\s+\()(.+)$/.exec(title);
  const tries = title.length <= HEAD_MAX && !/:\s|\s[–—-]\s/.test(title) ? [`${title}: ${under}`] : [];
  if (m && m[1].length <= HEAD_MAX) tries.push(m[2].length <= 90 && !m[2].includes(")") ? `${m[1]}: ${m[2][0].toUpperCase()}${m[2].slice(1)}` : `${m[1]}: ${under}`);
  tries.push(`${under}: ${title}`);
  return tries.find((t) => { try { return t.length <= MAX_TEXT && parseAnnouncement(t).headline.length <= HEAD_MAX; } catch { return false; } }) ?? under;
}

/** A post's sentence in a list that already names the project: without "New in Orbit". */
export const shortLine = (text: string, project: string) => text.replace(`: New in ${project}`, "").replace(`New in ${project}: `, "");

/** The newest releases and commits worth a post, newest first. */
export function repoPosts(ships: Ship[], project: string, limit = 6): RepoPost[] {
  const out: RepoPost[] = [];
  for (const s of [...ships].sort((a, b) => b.at.localeCompare(a.at))) {
    if (s.kind === "contract") continue;
    const title = s.kind === "commit" ? plainTitle(s.title) : s.title;
    if (!title) continue;
    const named = s.title !== s.ref && !s.title.includes(s.ref) ? `: ${s.title}` : "";
    // A repo with many packages tags them like @orbit/sdk@1.2.0: the package is what came out.
    const pkg = /^(@?[^@]+)@(.+)$/.exec(s.ref), out1 = pkg ? `${pkg[1]} ${pkg[2]} is out` : `${project} ${s.ref} is out`;
    const text = s.kind === "commit" ? changeLine(title, project) : `${out1}${named}`.length <= MAX_TEXT ? `${out1}${named}` : out1;
    if (!out.some((o) => o.text === text)) out.push({ id: s.id, kind: s.kind, text, label: sourceLabel(s), url: s.url, at: s.at });
    if (out.length === limit) break;
  }
  return out;
}

/** The project's name: the README's first heading when it is a name, else the repo's. */
export function projectName(repo: string, readme: string | null): string {
  const h = readme?.match(/^#\s+(.+)$/m)?.[1].replace(/<[^>]+>|!?\[([^\]]*)\]\([^)]*\)|[*_`]/g, "$1").trim();
  const own = repo.split("/")[1];
  return h && h.length <= 24 && h.split(/\s+/).length <= 3 ? h : own[0].toUpperCase() + own.slice(1);
}

const figures = (s: string) => [...s.matchAll(FIGURE)].map((m) => m[0].trim().replace(/,+$/, "")).filter((f) => /\d|\$/.test(f));
export type RepoWrite = { angle: string; headline: string; support: string | null; post: string };
/** Keeps an AI option only when every figure in it is in the repo's own words, it fits, and it has no emoji, hashtag, link or exclamation mark. */
export function acceptRepoWrites(source: string, maxChars: number, options: RepoWrite[]): RepoWrite[] {
  const known = new Set(figures(source));
  return options.slice(0, 5).flatMap((o) => {
    const headline = o.headline.trim().replace(/[.:]$/, ""), support = o.support?.trim().replace(/\.$/, "") || null, post = o.post.trim();
    const all = `${headline} ${support ?? ""} ${post}`, sentence = support ? `${headline}: ${support}` : headline;
    if (!headline || headline.length > maxChars || sentence.length > MAX_TEXT || !post || post.length > 270) return [];
    try { if (parseAnnouncement(sentence).headline !== headline) return []; } catch { return []; }
    if (/#|!|https?:|\p{Extended_Pictographic}/u.test(all) || !figures(all).every((f) => known.has(f))) return [];
    return [{ angle: o.angle.trim().slice(0, 40), headline, support, post }];
  }).slice(0, 3);
}

// ---- claim by GitHub -------------------------------------------------------------------------------------------

/** The file that proves a claim: it sits in the repo's root, and only someone who can push can add it. */
export const CLAIM_FILE = "lumeo-claim.txt";
export const claimFileUrl = (repo: string) => `https://raw.githubusercontent.com/${repo}/HEAD/${CLAIM_FILE}`;
export const newClaimFileUrl = (repo: string, branch: string, value: string) => `${repoUrl(repo)}/new/${branch}?filename=${CLAIM_FILE}&value=${encodeURIComponent(value)}`;

const NOT_OWNERS = new Set(["about", "apps", "collections", "contact", "customer-stories", "enterprise", "explore", "features", "login", "marketplace", "new", "orgs", "pricing", "search", "security", "settings", "signup", "site", "sponsors", "topics", "trending"]);
/** Every GitHub account a page links to, lowercase. A claim needs exactly one, so a credit to someone else's library never counts as the team. */
export function githubOwners(html: string): string[] {
  const found = [...html.matchAll(/https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})(?=[/"'?#\s<\\)]|$)/gi)].map((m) => m[1].toLowerCase());
  return [...new Set(found)].filter((o) => !NOT_OWNERS.has(o));
}
