import { NextResponse, type NextRequest } from "next/server";
import { aiConfigured, ask } from "@/lib/ai";
import { repoWrite } from "@/lib/ai-tasks";
import { formatById } from "@/lib/formats";
import { AiError } from "@/lib/openrouter";
import { allow, clientIp } from "@/lib/rate";
import { repoOf, type RepoRead } from "@/lib/repo-posts";
import { LinkError } from "@/lib/safe-fetch";
import { readRepo } from "@/server/github";
import { allowAi } from "@/server/holders/access";

/**
 * GET /api/github?repo=owner/name: a public repo's newest releases and commits as post sentences.
 * POST /api/github {repo, id, format}: the AI reads the README and one of those changes and writes it three ways. The
 * server reads the repo again, so the words come from GitHub and never from the browser. Nothing is stored or posted.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200, cache = "no-store") => NextResponse.json(body, { status, headers: { "cache-control": cache } });
const deps = () => ({ fetch, githubToken: process.env.GITHUB_TOKEN?.trim() || null });
const FORM = "repo: owner/name, or a github.com link";
const failed = (e: unknown) => (e instanceof LinkError || e instanceof AiError ? json({ error: e.message }, e.status) : json({ error: "GitHub did not answer. Try again in a minute." }, 502));

/** A repo read in the last minute is not read again: every open Studio asks every two minutes. */
const recent = new Map<string, { at: number; read: Promise<Awaited<ReturnType<typeof readRepo>>> }>();
function read(repo: string) {
  const k = repo.toLowerCase(), had = recent.get(k);
  if (had && Date.now() - had.at < 60_000) return had.read;
  if (recent.size > 200) recent.clear();
  const r = readRepo(repo, deps());
  recent.set(k, { at: Date.now(), read: r });
  r.catch(() => recent.delete(k));
  return r;
}

export async function GET(req: NextRequest) {
  const repo = repoOf(req.nextUrl.searchParams.get("repo") ?? "");
  if (!repo) return json({ error: FORM }, 400);
  if (!allow(`github:${clientIp(req.headers)}`, 60, 600_000)) return json({ error: "Too many repos read from here. Try again in a few minutes." }, 429);
  try {
    const { readme: _r, ...r } = await read(repo);
    return json(r satisfies RepoRead, 200, "public, max-age=60, s-maxage=60");
  } catch (e) { return failed(e); }
}

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!(await allowAi(req, "repo-write", 12))) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let b: { repo?: unknown; id?: unknown; format?: unknown };
  try { b = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
  const repo = repoOf(String(b.repo ?? "")), format = formatById(String(b.format ?? ""));
  if (!repo) return json({ error: FORM }, 400);
  if (!format?.text) return json({ error: "Pick a format with text." }, 400);
  try {
    const r = await read(repo), post = r.posts.find((p) => p.id === b.id);
    if (!post) return json({ error: "That change is no longer among the newest ones. Read the repo again." }, 404);
    const options = await repoWrite(ask, { name: r.name, description: r.description, readme: r.readme, change: post.text }, format);
    return options.length ? json({ options }) : json({ error: "No AI option kept to the repo's own words and fit this format. Use the commit's own sentence." }, 422);
  } catch (e) { return failed(e); }
}
