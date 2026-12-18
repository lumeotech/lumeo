"use client";

import { useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuImage, LuMic, LuScissors, LuX } from "react-icons/lu";
import { toast } from "sonner";
import type { BvFormatId, BvTemplate } from "@/lib/brand-video";
import { cn } from "@/lib/utils";
import { SCENE_FORMAT, VOICES, acceptShorter, type VoiceId } from "@/lib/video-assist";

type Part = "picture" | "voice" | "shorter";
type Done = { explorer: string | null; receipt?: string | null };
const POLL_MS = 2_500, POLL_MAX_MS = 150_000;
/** A scene job with no picture after this long (no node online) is drawn on the labelled fallback instead, as in the studio. */
const FALLBACK_AFTER_MS = 45_000;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const LABEL: Record<Part, string> = { picture: "Scene", voice: "Voice-over", shorter: "Shorter sentence" };

/**
 * The GPU node side of a brand video: the template places and moves everything, and GPU nodes add a scene under it, a
 * voice-over, and, only when asked, a shorter sentence to accept or leave. Each part links its job on the network.
 */
export default function GpuAssist(props: {
  access: string; template: BvTemplate; sentence: string; format: BvFormatId;
  picture: string | null; voice: string | null;
  onPicture: (src: string | null) => void; onVoice: (src: string | null) => void; onSentence: (s: string) => void;
}) {
  const [busy, setBusy] = useState<Part | null>(null);
  const [voiceId, setVoiceId] = useState<VoiceId>(VOICES[0].id);
  const [offer, setOffer] = useState<string | null>(null);
  const [done, setDone] = useState<Partial<Record<Part, Done>>>({});
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const headers = () => ({ "content-type": "application/json", ...(props.access.trim() ? { "x-lumeo-access": props.access.trim() } : {}) });

  /** Polls a job route until it is done; answers its last read. `slow` runs once after FALLBACK_AFTER_MS and may end the wait. */
  async function until<T extends { done?: boolean; error?: string; retry?: string }>(url: (id: string) => string, first: string, slow?: () => Promise<T | null>): Promise<T & { id: string }> {
    const start = Date.now();
    let id = first, asked = !slow;
    while (alive.current && Date.now() - start < POLL_MAX_MS) {
      if (!asked && Date.now() - start >= FALLBACK_AFTER_MS) {
        asked = true;
        const r = await slow!();
        if (r) return { ...r, id };
      }
      await sleep(POLL_MS);
      const s = (await (await fetch(url(id), { cache: "no-store" })).json()) as T;
      if (s.error) throw new Error(s.error);
      if (s.retry) id = s.retry;
      else if (s.done) return { ...s, id };
    }
    throw new Error("The GPU nodes did not finish in time. Try again.");
  }

  async function run(part: Part) {
    if (busy) return;
    setBusy(part);
    try {
      if (part === "picture") {
        const res = await fetch("/api/generate", { method: "POST", headers: headers(), body: JSON.stringify({ format: SCENE_FORMAT[props.format], text: props.sentence, model: "sd15", seed: Math.floor(Math.random() * 0xffff_ffff) }) });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error ?? `generate answered ${res.status}`);
        if (j.provider === "workers-ai" && j.imageUrl) { props.onPicture(j.imageUrl); setDone((d) => ({ ...d, picture: { explorer: null } })); toast("GPU nodes were busy", { description: "This scene came from the labelled fallback renderer." }); return; }
        if (j.mode !== "live" || !j.id) throw new Error("GPU nodes are not set up here.");
        type Scene = { done?: boolean; error?: string; retry?: string; imageUrl?: string | null; explorer?: string | null; receipt?: string | null; status?: string; fallback?: boolean };
        const s = await until<Scene>((id) => `/api/generate/${id}`, j.id, async () => {
          const r = await fetch("/api/generate", { method: "POST", headers: headers(), body: JSON.stringify({ format: SCENE_FORMAT[props.format], text: props.sentence, seed: Math.floor(Math.random() * 0xffff_ffff), fallback: true }) });
          const f = await r.json().catch(() => ({}));
          return r.ok && f.imageUrl ? { done: true, imageUrl: f.imageUrl, fallback: true } : null;
        });
        if (s.fallback && s.imageUrl) { props.onPicture(s.imageUrl); setDone((d) => ({ ...d, picture: { explorer: null } })); toast("GPU nodes were busy", { description: "This scene came from the labelled fallback renderer." }); return; }
        if (!s.imageUrl) throw new Error(`The scene job ended ${s.status ?? "without a picture"}.`);
        props.onPicture(s.imageUrl);
        setDone((d) => ({ ...d, picture: { explorer: s.explorer ?? null, receipt: s.receipt ?? null } }));
        return;
      }
      const res = await fetch("/api/video/assist", { method: "POST", headers: headers(), body: JSON.stringify({ kind: part, sentence: props.sentence, template: props.template, voice: voiceId }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `assist answered ${res.status}`);
      const s = await until<{ done?: boolean; error?: string; status?: string; text?: string | null; audioUrl?: string | null; explorer?: string | null; note?: string | null }>((id) => `/api/video/assist/${id}`, j.id);
      if (part === "voice") {
        if (!s.audioUrl) throw new Error(`The voice job ended ${s.status}${s.note ? `: ${s.note}` : ""}.`);
        props.onVoice(s.audioUrl);
      } else {
        const a = acceptShorter(props.template, props.sentence, s.text);
        if ("refused" in a) throw new Error(a.refused);
        setOffer(a.text);
      }
      setDone((d) => ({ ...d, [part]: { explorer: s.explorer ?? j.explorer ?? null } }));
    } catch (e) {
      if (alive.current) toast.error(`${LABEL[part]}: ${(e as Error).message}`);
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  const btn = "flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40";
  const off = (part: Part, clear: () => void) => { clear(); setDone((d) => ({ ...d, [part]: undefined })); };

  return (
    <div className="space-y-3 border-t border-white/10 pt-4">
      <div>
        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">GPU nodes</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">The template places every word and the logo. GPU nodes can add a scene under it and a voice-over, each a job you can look up.</p>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={!!busy || !props.sentence.trim()} onClick={() => void run("picture")} aria-live="polite">
          <LuImage className="size-3.5" aria-hidden />{busy === "picture" ? "Rendering the scene…" : props.picture ? "New scene" : "Scene from GPU nodes"}
        </button>
        {props.picture && <button type="button" aria-label="Remove the scene" onClick={() => off("picture", () => props.onPicture(null))} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:text-foreground"><LuX className="size-3.5" /></button>}
      </div>

      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="bv-voice">Voice</label>
        <select id="bv-voice" value={voiceId} onChange={(e) => setVoiceId(e.target.value as VoiceId)} className="h-8 rounded-full bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50">
          {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        <button type="button" className={btn} disabled={!!busy || !props.sentence.trim()} onClick={() => void run("voice")} aria-live="polite">
          <LuMic className="size-3.5" aria-hidden />{busy === "voice" ? "Recording…" : props.voice ? "New voice-over" : "Voice-over"}
        </button>
        {props.voice && <button type="button" aria-label="Remove the voice-over" onClick={() => off("voice", () => props.onVoice(null))} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:text-foreground"><LuX className="size-3.5" /></button>}
      </div>

      <button type="button" className={cn(btn, "w-full")} disabled={!!busy || !props.sentence.trim()} onClick={() => void run("shorter")} aria-live="polite">
        <LuScissors className="size-3.5" aria-hidden />{busy === "shorter" ? "Asking for a shorter one…" : "Suggest a shorter sentence"}
      </button>
      {offer && (
        <div className="space-y-2 rounded-lg bg-white/[0.04] p-2.5 ring-1 ring-white/10">
          <p className="text-xs">{offer}</p>
          <p className="text-[10px] text-muted-foreground">Same figures as yours. Nothing changes until you use it.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { props.onSentence(offer); setOffer(null); }} className="min-h-8 flex-1 rounded-full bg-white text-xs font-medium text-black">Use it</button>
            <button type="button" onClick={() => setOffer(null)} className="min-h-8 flex-1 rounded-full text-xs ring-1 ring-white/15">Keep mine</button>
          </div>
        </div>
      )}

      {Object.entries(done).some(([, d]) => d) && (
        <ul className="space-y-1 text-[11px]" aria-label="Jobs on GPU nodes">
          {(Object.entries(done) as [Part, Done | undefined][]).filter(([, d]) => d).map(([part, d]) => (
            <li key={part} className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>{LABEL[part]}</span>
              {d!.explorer ? <a href={d!.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-foreground underline-offset-2 hover:underline">The job<LuArrowUpRight className="size-3" aria-hidden /></a> : <span>fallback renderer</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
