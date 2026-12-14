"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { repoOf, type RepoRead } from "@/lib/repo-posts";

const KEY = "lumeo.repo.v1";
const POLL_MS = 120_000;
type Saved = { repo: string; known: string[] };
const load = (): Saved | null => {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null; return s && typeof s.repo === "string" && Array.isArray(s.known) ? { repo: s.repo, known: s.known.map(String) } : null; } catch { return null; }
};
const save = (s: Saved | null) => { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage blocked: followed until the page closes */ } };

export type Repo = { data: RepoRead | null; fresh: string[]; busy: boolean; error: string | null; follow: (repo: string | RepoRead) => Promise<void>; stop: () => void };

/** Follows one public GitHub repo while Studio is open. A push it has not seen yet is offered as a post; nothing is posted or changed on its own. */
export function useRepo(onUse: (text: string) => void): Repo {
  const [data, setData] = useState<RepoRead | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null), current = useRef<string | null>(null), use = useRef(onUse);
  use.current = onUse;

  const take = useCallback((r: RepoRead) => {
    const before = known.current, news = before ? r.posts.filter((p) => !before.has(p.id)) : [];
    known.current = new Set([...r.posts.map((p) => p.id), ...(before ?? [])].slice(0, 100));
    current.current = r.repo;
    save({ repo: r.repo, known: [...known.current] });
    setData(r); setError(null);
    if (!news.length) return;
    setFresh((f) => [...news.map((p) => p.id), ...f]);
    toast.success(news.length === 1 ? `New push to ${r.repo}` : `${news.length} new pushes to ${r.repo}`, { description: news[0].text, duration: 12_000, action: { label: "Make the post", onClick: () => use.current(news[0].text) } });
  }, []);
  const read = useCallback(async (repo: string) => {
    const r = await fetch(`/api/github?repo=${encodeURIComponent(repo)}`), j = (await r.json().catch(() => ({}))) as RepoRead & { error?: string };
    if (!r.ok) throw new Error(j.error ?? "GitHub did not answer. Try again in a minute.");
    return j;
  }, []);

  const follow = useCallback(async (repo: string | RepoRead) => {
    if (typeof repo !== "string") { known.current = null; setFresh([]); return take(repo); }
    const name = repoOf(repo);
    if (!name) return setError("Write it as owner/name, or paste the github.com link.");
    setBusy(true); setError(null);
    try { const r = await read(name); known.current = null; setFresh([]); take(r); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, [read, take]);
  const stop = useCallback(() => { known.current = null; current.current = null; save(null); setData(null); setFresh([]); setError(null); }, []);

  useEffect(() => {
    const s = load();
    if (s) { current.current = s.repo; known.current = new Set(s.known); }
    let last = 0;
    // A hidden tab does not ask; it catches up when it is looked at again.
    const tick = () => {
      const repo = current.current;
      if (!repo || document.visibilityState !== "visible" || Date.now() - last < POLL_MS - 1000) return;
      last = Date.now();
      read(repo).then((r) => { if (current.current === repo) take(r); }, () => { /* tried again in two minutes */ });
    };
    tick();
    const t = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [read, take]);

  return { data, fresh, busy, error, follow, stop };
}
