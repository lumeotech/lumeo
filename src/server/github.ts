/**
 * Reads a public GitHub repo: what it is and what was pushed last. Works without a key: when the API's hourly limit is
 * reached, the repo's own page and its public Atom feeds say the same. The network is passed in, so it is tested
 * without one. Nothing is stored.
 */
import type { Ship } from "../lib/build-record.ts";
import { projectName, repoPosts, repoUrl, type RepoRead } from "../lib/repo-posts.ts";
import { LinkError } from "../lib/safe-fetch.ts";
import { github } from "./hub/record.ts";

export type GithubDeps = { fetch: typeof fetch; githubToken?: string | null; now?: () => Date };
const UA = { "user-agent": "lumeo-build-record" };
const COMMITS = 30;
const unhtml = (s: string) => s.replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const web = (v: unknown) => { const u = typeof v === "string" && v.trim() ? (/^https?:\/\//i.test(v) ? v.trim() : `https://${v.trim()}`) : null; return u && URL.canParse(u) ? u : null; };

type Meta = Pick<RepoRead, "repo" | "description" | "homepage" | "branch">;
async function meta(repo: string, d: GithubDeps): Promise<Meta> {
  try {
    const r = await d.fetch(`https://api.github.com/repos/${repo}`, { headers: { ...UA, accept: "application/vnd.github+json", ...(d.githubToken ? { authorization: `Bearer ${d.githubToken}` } : {}) }, signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const j = (await r.json()) as { full_name?: string; description?: string | null; homepage?: string | null; default_branch?: string; private?: boolean };
      return { repo: j.full_name ?? repo, description: j.description?.trim().slice(0, 300) || null, homepage: web(j.homepage), branch: j.default_branch ?? "main" };
    }
    if (r.status === 404) throw new LinkError(`GitHub shows no public repo at ${repo}. Check the name, or make the repo public.`, 404);
  } catch (e) { if (e instanceof LinkError) throw e; }
  const r = await d.fetch(repoUrl(repo), { headers: { ...UA, accept: "text/html" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r?.status === 404) throw new LinkError(`GitHub shows no public repo at ${repo}. Check the name, or make the repo public.`, 404);
  if (!r?.ok) throw new LinkError("GitHub did not answer. Try again in a minute.", 502);
  const html = await r.text(), about = unhtml(html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? "").replace(new RegExp(` - ${repo.replace(/[.]/g, "\\.")}$`, "i"), "").trim();
  return {
    repo, description: about && !/^Contribute to /.test(about) ? about.slice(0, 300) : null,
    homepage: web(unhtml(html.match(/href="(https?:\/\/[^"]+)"[^>]*rel="noopener noreferrer nofollow"/)?.[1] ?? "")), branch: html.match(/"defaultBranch":"([^"]+)"/)?.[1] ?? "main",
  };
}

/** The repo's README, at most 20,000 characters; null when it has none. */
export async function readme(repo: string, d: GithubDeps): Promise<string | null> {
  try {
    const r = await d.fetch(`https://raw.githubusercontent.com/${repo}/HEAD/README.md`, { headers: UA, signal: AbortSignal.timeout(6000) });
    return r.ok ? (await r.text()).slice(0, 20_000) : null;
  } catch { return null; }
}

export async function readRepo(repo: string, d: GithubDeps): Promise<RepoRead & { readme: string | null }> {
  const now = (d.now?.() ?? new Date()).toISOString(), key = repo.toLowerCase();
  const [m, releases, commits, text] = await Promise.all([meta(repo, d), github(repo, "releases", key, now, d), github(repo, "commits", key, now, d, COMMITS), readme(repo, d)]);
  return { ...m, name: projectName(m.repo, text), posts: repoPosts([...releases, ...commits] as Ship[], projectName(m.repo, text)), readme: text };
}
