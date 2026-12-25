"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LuCalendarClock, LuImage, LuLink2, LuLogOut, LuPlus, LuRotateCcw, LuSend, LuTrash2, LuTriangleAlert, LuX } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ET, HOUR, MAX_MEDIA, MAX_POSTS, WIB, fmtIn, fromWibInput, toWibInput, type XItem, type XStatus } from "@/lib/x-queue";
import { X_LIMIT, houseWarnings, xLength } from "@/lib/x-text";

type Media = { id: string; name: string; mime: string; size: number; sent: number; error?: string };
type Draft = { text: string; media: Media[] };
type View = { account: { username: string; name: string; connectedAt: number } | null; items: XItem[]; gapMs: number; suggested: number | null; missing: string[] };

const CHUNK = 4 * 1024 * 1024;
const TYPES = "image/png,image/jpeg,image/webp,image/gif,video/mp4";
const blank = (): Draft[] => [{ text: "", media: [] }];
const both = (ms: number) => `${fmtIn(ms, WIB)} WIB · ${fmtIn(ms, ET)} ET`;
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

const STATUS: Record<XStatus, { label: string; cls: string }> = {
  queued: { label: "Queued", cls: "bg-sky-400/15 text-sky-200 ring-sky-400/30" },
  posting: { label: "Posting", cls: "bg-amber-400/15 text-amber-200 ring-amber-400/30" },
  posted: { label: "Posted", cls: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/30" },
  failed: { label: "Failed", cls: "bg-red-400/15 text-red-200 ring-red-400/30" },
  canceled: { label: "Canceled", cls: "bg-white/5 text-muted-foreground ring-white/10" },
};

export default function XScheduler({ ca }: { ca: string | null }) {
  const [data, setData] = useState<View | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>(blank);
  const [when, setWhen] = useState("");
  const [editing, setEditing] = useState<XItem | null>(null);
  const [idem, setIdem] = useState("");
  const [gapHours, setGapHours] = useState("3");

  // Same-origin calls carry the owner's session cookie; a 404 means it is gone (signed out or expired).
  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const res = await fetch(path, { ...init, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error("Your owner session ended. Sign in again on the dashboard, then reload.");
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body;
  }, []);

  const load = useCallback(async () => {
    try {
      const v = (await call("/api/x")) as View;
      setData(v);
      setGapHours(String(v.gapMs / HOUR));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }, [call]);

  useEffect(() => {
    setIdem(crypto.randomUUID());
    const q = new URLSearchParams(location.search);
    if (q.get("x") === "connected") setMsg({ ok: true, text: `Connected as @${q.get("as")}.` });
    if (q.get("x") === "error") setMsg({ ok: false, text: q.get("why") ?? "X sign-in failed." });
    if (q.get("x")) history.replaceState(null, "", "/x");
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (body: Record<string, unknown>, done?: string) => {
    setBusy(true);
    try {
      const out = await call("/api/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (out.url) { location.href = out.url; return out; }
      if (done) setMsg({ ok: true, text: done });
      await load();
      return out;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const attach = async (post: number, files: FileList | null) => {
    for (const file of Array.from(files ?? []).slice(0, MAX_MEDIA - drafts[post].media.length)) {
      const m: Media = { id: crypto.randomUUID(), name: file.name, mime: file.type, size: file.size, sent: 0 };
      const set = (patch: Partial<Media>) => setDrafts((ds) => ds.map((d, i) => (i !== post ? d : { ...d, media: d.media.map((x) => (x.id === m.id ? { ...x, ...patch } : x)) })));
      if (!TYPES.split(",").includes(file.type)) m.error = "PNG, JPG, WEBP, GIF or MP4 only";
      else if (file.type.startsWith("image/") && file.type !== "image/gif" && file.size > 5 * 1024 * 1024) m.error = "X takes images up to 5 MB";
      else if (file.size > 48 * 1024 * 1024) m.error = "up to 48 MB";
      setDrafts((ds) => ds.map((d, i) => (i === post ? { ...d, media: [...d.media, m] } : d)));
      if (m.error) continue;
      try {
        for (let i = 0, at = 0; at < file.size; i++, at += CHUNK) {
          await call("/api/x/media", {
            method: "POST",
            headers: { "x-media-id": m.id, "x-media-type": file.type, "x-media-size": String(file.size), "x-chunk-index": String(i) },
            body: await file.slice(at, at + CHUNK).arrayBuffer(),
          });
          set({ sent: Math.min(file.size, at + CHUNK) });
        }
      } catch (e) {
        set({ error: (e as Error).message });
      }
    }
  };

  const warnings = useMemo(() => houseWarnings(drafts.map((d) => d.text), ca), [drafts, ca]);
  const runAt = fromWibInput(when);
  const uploading = drafts.some((d) => d.media.some((m) => !m.error && m.sent < m.size));
  const broken = drafts.some((d) => d.media.some((m) => m.error));
  const empty = drafts.some((d) => !d.text.trim() && !d.media.length);
  const clash = useMemo(() => {
    if (!data || runAt == null) return null;
    const near = data.items.find((i) => i.id !== editing?.id && (i.status === "queued" || i.status === "posting" || i.status === "posted") && Math.abs((i.postedAt ?? i.runAt) - runAt) < data.gapMs);
    return near ? `Within ${data.gapMs / HOUR} h of another post (${both(near.postedAt ?? near.runAt)}). It will wait for the gap.` : null;
  }, [data, runAt, editing]);

  const reset = () => { setDrafts(blank()); setWhen(""); setEditing(null); setIdem(crypto.randomUUID()); };
  const payload = () => drafts.map((d) => ({ text: d.text, media: d.media.map((m) => m.id) }));
  const submit = async (now: boolean) => {
    const at = now ? Date.now() : runAt;
    if (at == null) return setMsg({ ok: false, text: "Pick a time (WIB) first." });
    const out = editing
      ? await act({ action: "edit", id: editing.id, runAt: at, ...(editing.progress.tweetIds.length ? {} : { posts: payload() }) }, "Saved.")
      : await act({ action: "queue", idem, runAt: at, posts: payload(), now }, now ? "Queued to post now." : `Scheduled for ${both(at)}.`);
    if (!out) return;
    reset();
    const t = out.tick;
    if (t?.posted) setMsg({ ok: true, text: "Posted. Links are in the queue." });
    else if (t?.held) setMsg({ ok: true, text: `Queued. The minimum gap holds it until ${both(t.until)}.` });
    else if (t?.waiting) setMsg({ ok: true, text: "Queued. X is still processing the video; it posts on the next tick (30 minutes at most)." });
    else if (t?.error) setMsg({ ok: false, text: t.error });
  };
  const edit = (i: XItem) => {
    setEditing(i);
    setWhen(toWibInput(i.runAt));
    setDrafts(i.posts.map((p) => ({ text: p.text, media: p.media.map((id) => ({ id, name: `attached ${id.slice(0, 8)}`, mime: "", size: 1, sent: 1 })) })));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!data) {
    return msg ? <p role="alert" className="text-sm text-red-300">{msg.text}</p> : <p className="text-sm text-muted-foreground" aria-live="polite">Loading the queue…</p>;
  }

  const user = data.account?.username;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section aria-labelledby="compose" className="space-y-5 rounded-2xl bg-card/60 p-5 ring-1 ring-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="compose" className="font-heading text-xl font-bold">{editing ? "Edit queued post" : "Compose"}</h2>
          {data.account ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Posting as <span className="font-medium text-foreground">@{user}</span></span>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => confirm(`Disconnect @${user}? Lumeo revokes its tokens at X and deletes them.`) && act({ action: "disconnect" }, "Disconnected. Tokens revoked and deleted.")}>
                <LuLogOut aria-hidden="true" /> Disconnect
              </Button>
            </div>
          ) : (
            <Button disabled={busy || data.missing.length > 0} onClick={() => act({ action: "connect" })}><LuLink2 aria-hidden="true" /> Connect X</Button>
          )}
        </div>
        {data.missing.length > 0 && <p className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-200 ring-1 ring-amber-400/30">Set these Worker secrets to connect X: {data.missing.join(", ")} (docs/x-scheduler.md).</p>}
        {msg && <p role="status" className={`rounded-lg p-3 text-sm ring-1 ${msg.ok ? "bg-emerald-400/10 text-emerald-200 ring-emerald-400/30" : "bg-red-400/10 text-red-200 ring-red-400/30"}`}>{msg.text}</p>}

        {drafts.map((d, i) => {
          const len = xLength(d.text);
          const locked = !!editing && i < editing.progress.tweetIds.length;
          return (
            <div key={i} className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={`post-${i}`}>{i === 0 ? "Main post" : `Reply ${i}`}{i === 1 && <span className="ml-2 font-normal text-muted-foreground">link and CA go here</span>}</Label>
                <span aria-live="polite" className={`font-mono text-xs ${len > X_LIMIT ? "text-red-300" : len > X_LIMIT - 20 ? "text-amber-200" : "text-muted-foreground"}`}>{len}/{X_LIMIT}</span>
              </div>
              <Textarea id={`post-${i}`} rows={i === 0 ? 5 : 3} value={d.text} disabled={locked || (!!editing && editing.progress.tweetIds.length > 0)} onChange={(e) => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className="text-base" />
              <div className="flex flex-wrap items-center gap-2">
                {d.media.map((m) => (
                  <span key={m.id} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ring-1 ${m.error ? "bg-red-400/10 text-red-200 ring-red-400/30" : "bg-white/5 ring-white/10"}`}>
                    <LuImage aria-hidden="true" className="size-3.5" />
                    {m.name}
                    {m.error ? `: ${m.error}` : m.sent < m.size ? ` · ${Math.round((m.sent / m.size) * 100)}%` : m.mime ? ` · ${mb(m.size)}` : ""}
                    <button type="button" aria-label={`Remove ${m.name}`} className="-mr-1 rounded-full p-1 hover:bg-white/10" onClick={() => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, media: x.media.filter((y) => y.id !== m.id) } : x)))}><LuX className="size-3" /></button>
                  </span>
                ))}
                {d.media.length < MAX_MEDIA && !(editing && editing.progress.tweetIds.length) && (
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm text-muted-foreground ring-1 ring-white/10 hover:text-foreground focus-within:ring-2 focus-within:ring-ring">
                    <LuImage aria-hidden="true" className="size-4" /> Attach PNG or MP4
                    <input type="file" accept={TYPES} multiple className="sr-only" onChange={(e) => { void attach(i, e.target.files); e.target.value = ""; }} />
                  </label>
                )}
                {i > 0 && !locked && <Button variant="ghost" size="sm" onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}><LuTrash2 aria-hidden="true" /> Remove reply</Button>}
              </div>
            </div>
          );
        })}
        {drafts.length < MAX_POSTS && !(editing && editing.progress.tweetIds.length) && (
          <Button variant="outline" size="sm" onClick={() => setDrafts((ds) => [...ds, { text: "", media: [] }])}><LuPlus aria-hidden="true" /> Add reply</Button>
        )}

        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-amber-400/10 p-3 text-sm text-amber-100 ring-1 ring-amber-400/30" aria-label="House rule warnings">
            {warnings.map((w, k) => <li key={k} className="flex gap-2"><LuTriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-300" />{w.text}</li>)}
          </ul>
        )}

        <div className="space-y-2">
          <Label htmlFor="when">Time (WIB)</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="h-11 w-auto" />
            {data.suggested && <Button variant="outline" size="sm" onClick={() => setWhen(toWibInput(data.suggested!))}><LuCalendarClock aria-hidden="true" /> Next window slot</Button>}
          </div>
          <p className="text-sm text-muted-foreground">{runAt ? both(runAt) : "Best window: 20:00 to 23:00 WIB (8 to 11 AM Eastern)."}</p>
          {clash && <p className="text-sm text-amber-200">{clash}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button className="h-11" disabled={busy || !data.account || uploading || broken || empty || runAt == null} onClick={() => submit(false)}><LuCalendarClock aria-hidden="true" /> {editing ? "Save changes" : "Schedule"}</Button>
          {!editing && <Button variant="outline" className="h-11" disabled={busy || !data.account || uploading || broken || empty} onClick={() => confirm("Post this to X now?") && submit(true)}><LuSend aria-hidden="true" /> Post now</Button>}
          {editing && <Button variant="ghost" className="h-11" onClick={reset}>Stop editing</Button>}
        </div>
      </section>

      <section aria-labelledby="queue" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="queue" className="font-heading text-xl font-bold">Queue</h2>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act({ action: "gap", hours: Number(gapHours) }, "Gap saved."); }}>
            <div className="space-y-1">
              <Label htmlFor="gap" className="text-xs">Minimum gap (hours)</Label>
              <Input id="gap" type="number" min={0} max={48} step={0.5} value={gapHours} onChange={(e) => setGapHours(e.target.value)} className="h-9 w-24" />
            </div>
            <Button type="submit" variant="outline" size="sm" className="h-9" disabled={busy}>Save</Button>
          </form>
        </div>
        {data.items.length === 0 && <p className="text-sm text-muted-foreground">Nothing queued yet.</p>}
        <ul className="space-y-3">
          {data.items.map((i) => (
            <li key={i.id} className="space-y-2 rounded-2xl bg-card/60 p-4 ring-1 ring-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${STATUS[i.status].cls}`}>{STATUS[i.status].label}{i.status === "queued" && i.attempts > 0 ? ` · try ${i.attempts + 1}` : ""}</span>
                <span className="text-xs text-muted-foreground">{both(i.postedAt ?? i.runAt)}</span>
              </div>
              <p className="line-clamp-3 text-sm whitespace-pre-wrap">{i.posts[0].text || "(media only)"}</p>
              <p className="text-xs text-muted-foreground">{i.posts.length > 1 ? `${i.posts.length - 1} repl${i.posts.length > 2 ? "ies" : "y"} · ` : ""}{i.posts.flatMap((p) => p.media).length} media</p>
              {i.error && <p className="text-xs text-red-300">{i.status === "queued" ? `Last try: ${i.error}. Next try ${both(i.nextTryAt)}.` : i.error}</p>}
              {i.progress.tweetIds.length > 0 && (
                <p className="flex flex-wrap gap-x-3 text-xs">
                  {i.progress.tweetIds.map((t, k) => <a key={t} className="text-sky-300 underline-offset-2 hover:underline" href={`https://x.com/${user ?? "i/web"}/status/${t}`} target="_blank" rel="noreferrer">{k === 0 ? "Main post" : `Reply ${k}`} ({t})</a>)}
                </p>
              )}
              {(i.status === "queued" || i.status === "failed") && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => edit(i)}>Edit</Button>
                  {i.status === "failed" && <Button variant="outline" size="sm" disabled={busy} onClick={() => act({ action: "retry", id: i.id }, "Back in the queue.")}><LuRotateCcw aria-hidden="true" /> Retry</Button>}
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => confirm("Cancel this post?") && act({ action: "cancel", id: i.id }, "Canceled.")}><LuX aria-hidden="true" /> Cancel</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
