"use client";

import { useId, useState } from "react";
import { LuCopy, LuExternalLink, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { writeSentence } from "@/lib/agent";
import { shortLine, type RepoPost, type RepoWrite } from "@/lib/repo-posts";
import { cn } from "@/lib/utils";
import type { Repo } from "./useRepo";

const ago = (iso: string) => { const h = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000); return h < 1 ? "just now" : h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`; };

/** A public repo's newest releases and commits, each ready to be a post. */
export default function RepoPanel({ repo, text, onUse, format, ai }: { repo: Repo; text: string; onUse: (text: string) => void; format: { id: string; name: string }; ai: boolean }) {
  const [v, setV] = useState("");
  const [w, setW] = useState<{ id: string; busy: boolean; options: RepoWrite[]; error: string | null } | null>(null);
  const id = useId(), { data } = repo;

  async function write(p: RepoPost) {
    setW({ id: p.id, busy: true, options: [], error: null });
    try {
      const r = await fetch("/api/github", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repo: data!.repo, id: p.id, format: format.id }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "The AI did not answer.");
      setW({ id: p.id, busy: false, options: j.options, error: null });
    } catch (e) { setW({ id: p.id, busy: false, options: [], error: (e as Error).message }); }
  }
  const copy = (o: RepoWrite) => void navigator.clipboard.writeText(o.post).then(() => toast.success("Post text copied"), () => toast.error("Could not copy. Select the text and copy it by hand."));

  if (!data) return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void repo.follow(v); }}>
      <label htmlFor={id} className="block text-xs leading-relaxed text-muted-foreground">Your public repo. Each new push is offered here as a post while Studio is open.</label>
      <div className="flex gap-1.5">
        <Input id={id} value={v} onChange={(e) => setV(e.target.value)} placeholder="github.com/you/repo" spellCheck={false} autoCapitalize="off" aria-invalid={!!repo.error} className="h-10 border-0 bg-white/[0.05] text-xs ring-1 ring-white/10" />
        <Button type="submit" className="h-10 shrink-0 rounded-full px-4 text-xs" disabled={!v.trim() || repo.busy}>{repo.busy ? <LuLoaderCircle className="animate-spin" /> : null}Follow</Button>
      </div>
      {repo.error && <p role="alert" className="text-xs text-amber-300">{repo.error}</p>}
    </form>
  );
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <a href={`https://github.com/${data.repo}`} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium underline decoration-white/25 underline-offset-4 hover:decoration-white">{data.repo}</a>
        <button type="button" onClick={repo.stop} className="-my-2 shrink-0 rounded px-2 py-2 text-muted-foreground hover:text-foreground">Stop</button>
      </div>
      {!data.posts.length && <p className="text-xs leading-relaxed text-muted-foreground">No release or commit here reads as news yet. Lumeo leaves out merges, tests, docs and version bumps.</p>}
      <ul className="space-y-1">
        {data.posts.map((p) => {
          const on = p.text === text;
          return (
            <li key={p.id} className={cn("rounded-xl transition", on ? "bg-orange-400/10" : "hover:bg-white/[0.04]")}>
              <button type="button" aria-pressed={on} onClick={() => onUse(p.text)} className="block w-full rounded-xl px-3 pt-2.5 pb-1 text-left text-[13px] leading-snug font-medium">{shortLine(p.text, data.name)}</button>
              <div className="flex items-center gap-2 px-3 pb-2 text-[11px] text-muted-foreground">
                {repo.fresh.includes(p.id) && <span className="font-medium text-orange-300">New</span>}
                <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open on GitHub: ${p.text}`} className="inline-flex items-center gap-1 py-1 hover:text-foreground">{p.kind === "release" ? "Release" : "Push"}, {ago(p.at)}<LuExternalLink className="size-3" aria-hidden /></a>
                {ai && <button type="button" disabled={w?.busy} onClick={() => void write(p)} className="ml-auto inline-flex items-center gap-1 py-1 text-violet-200 hover:text-white disabled:opacity-50">{w?.id === p.id && w.busy ? <LuLoaderCircle className="size-3 animate-spin" /> : <LuSparkles className="size-3" />}Write it 3 ways</button>}
              </div>
              {w?.id === p.id && w.error && <p role="alert" className="px-3 pb-2 text-xs text-amber-300">{w.error}</p>}
              {w?.id === p.id && w.options.map((o) => (
                <div key={o.headline} className="mx-2 mb-2 rounded-lg bg-black/25 p-2.5">
                  <button type="button" onClick={() => onUse(writeSentence(o))} className="block w-full text-left text-[13px] leading-snug font-medium hover:underline">{writeSentence(o)}</button>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{o.post}</p>
                  <button type="button" onClick={() => copy(o)} className="mt-1 inline-flex items-center gap-1 py-1 text-[11px] text-muted-foreground hover:text-foreground"><LuCopy className="size-3" />Copy post text</button>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
