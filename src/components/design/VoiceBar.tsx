"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { LuCornerDownLeft, LuKeyboard, LuMic, LuX } from "react-icons/lu";
import { aiPost, aiReady } from "@/lib/byok";
import type { Suggestion } from "@/lib/ai-guard";
import { fixCaptions } from "@/lib/design/caption-look";
import { autoFixFrame } from "@/lib/design/checks";
import type { Doc } from "@/lib/design/model";
import { applySuggestion, applyVoice, assistBody, checkLine, parseVoice, recognizerOf, voiceFrame, type VoiceResult } from "@/lib/design/voice";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";

/**
 * Talk to edit: hold the mic (or M) and say a change, or type it. What was heard and what was done show in a strip;
 * every change is one named step in the editor's history. Speech goes through the browser's own recognizer: the page
 * says who that sends the voice to, and Lumeo only ever gets the words. Nothing is recorded or stored.
 */

type Rec = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type RecCtor = new () => Rec;
const recognizer = (): RecCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const TRY = ["make the headline bigger", "move the logo to the top right", "add a line that says launch on Friday", "add a button that says join now", "use our accent color on the button", "make it a story", "undo that"];
const MIC_ERRORS: Record<string, string> = {
  "not-allowed": "The microphone is blocked for this site. Type the change instead.",
  "service-not-allowed": "This browser does not allow speech here. Type the change instead.",
  "audio-capture": "No microphone found. Type the change instead.",
  network: "The browser's speech service could not be reached. Type the change instead.",
  "no-speech": "Heard nothing. Hold the mic and speak.",
};

export type VoiceHandle = { press: () => void; release: () => void };
type Strip = { heard: string; did: string | null; error: string | null; busy?: boolean; undo?: boolean };

export default function VoiceBar({ doc, kit, focus, selection, mobile, onChange, onSelect, onUndo, onRedo, handle }: {
  doc: Doc; kit: Kit; focus: string | null; selection: string[]; mobile: boolean;
  onChange: (d: Doc, name: string) => void; onSelect: (ids: string[]) => void;
  /** The editor's own undo and redo; each returns the name of the step, or null when there is none. */
  onUndo: () => string | null; onRedo: () => string | null;
  handle: Ref<VoiceHandle>;
}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [text, setText] = useState("");
  const [strip, setStrip] = useState<Strip | null>(null);
  const [typing, setTyping] = useState(false);
  const [focused, setFocused] = useState(false);
  const [rec, setRec] = useState<{ ctor: RecCtor | null; note: string | null } | null>(null);
  // Speech lands a render or two after it started, so what it acts on is read when it lands.
  const live = useRef({ doc, kit, focus, selection, onChange, onSelect, onUndo, onRedo });
  live.current = { doc, kit, focus, selection, onChange, onSelect, onUndo, onRedo };
  const session = useRef<{ r: Rec; finals: string; at: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { const ctor = recognizer(); setRec({ ctor, note: recognizerOf(navigator.userAgent, !!ctor)?.note ?? null }); }, []);

  async function run(said: string) {
    const heard = said.replace(/\s+/g, " ").trim();
    if (!heard) return;
    const { doc: d, kit: k, focus: fc, selection: sel, onChange, onSelect, onUndo, onRedo } = live.current;
    const cmd = parseVoice(heard);
    const show = (s: Omit<Strip, "heard">) => setStrip({ heard, ...s });
    if (cmd?.kind === "undo" || cmd?.kind === "redo") {
      const nm = cmd.kind === "undo" ? onUndo() : onRedo();
      return show(nm ? { did: `${cmd.kind === "undo" ? "Undid" : "Redid"} ${nm.startsWith("Say: ") ? `\u201c${nm.slice(5)}\u201d` : nm}.`, error: null } : { did: null, error: `Nothing to ${cmd.kind}.` });
    }
    const frame = voiceFrame(d, fc);
    if (!frame) return show({ did: null, error: "Add a frame first: pick a size on the canvas." });
    const name = `Say: ${heard.length > 40 ? heard.slice(0, 39) + "…" : heard}`;
    const land = (r: VoiceResult, checkOn = frame) => {
      if ("error" in r) return show({ did: null, error: r.error });
      onChange(r.doc, name);
      if (r.select) onSelect(r.select);
      show({ did: `${r.did} ${checkLine(r.doc, k, r.select?.length && r.doc.nodes[r.select[0]]?.type === "frame" ? r.select[0] : checkOn)}`, error: null, undo: true });
    };
    if (cmd?.kind === "fix") {
      const out = fixCaptions(autoFixFrame(d, k, frame), k, frame);
      return out === d ? show({ did: checkLine(d, k, frame), error: null }) : land({ doc: out, did: "Auto-fix ran on the frame." });
    }
    if (cmd) return land(applyVoice(d, k, frame, cmd, sel));
    // Not one the parser knows: the editor's AI assistant gets the sentence, with the frame's measurements only.
    const body = assistBody(d, k, frame, heard);
    if (!body || !(await aiReady())) return show({ did: null, error: `Not one I know yet. Try "${TRY[Math.floor(Math.random() * 4)]}".` });
    show({ did: "Asking the assistant…", error: null, busy: true });
    try {
      const res = await aiPost("assist", body);
      const j = (await res.json()) as { reply?: string; suggestions?: Suggestion[]; error?: string };
      if (!res.ok) throw new Error(j.error ?? "The assistant could not answer.");
      const s = j.suggestions?.[0];
      if (!s) return show({ did: null, error: j.reply || "The assistant had no change for that." });
      // The design may have changed while the assistant thought: the suggestion lands on the latest one.
      const now = live.current;
      land(now.doc.nodes[frame] ? applySuggestion(now.doc, now.kit, frame, s) : { error: "That frame is gone." });
    } catch (e) {
      show({ did: null, error: (e as Error).message });
    }
  }

  /** Listens for one sentence. Pressing again while it listens does nothing (a held key repeats). */
  function start() {
    if (session.current) return;
    const Ctor = rec?.ctor;
    if (!Ctor) { setTyping(true); requestAnimationFrame(() => input.current?.focus()); return; }
    const r = new Ctor();
    r.lang = "en-US";
    r.continuous = true;
    r.interimResults = true;
    const s = { r, finals: "", at: performance.now() };
    session.current = s;
    r.onresult = (e) => {
      let now = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const x = e.results[i];
        if (x.isFinal) s.finals += " " + x[0].transcript; else now += x[0].transcript;
      }
      setInterim((s.finals + " " + now).trim());
      if (s.finals.trim()) r.stop();
    };
    r.onerror = (e) => { if (e.error !== "aborted") setStrip({ heard: "", did: null, error: MIC_ERRORS[e.error] ?? `The recognizer stopped (${e.error}).` }); };
    r.onend = () => {
      if (session.current === s) session.current = null;
      setListening(false);
      setInterim("");
      const said = s.finals.trim();
      if (said) void run(said);
    };
    try { r.start(); setListening(true); setStrip(null); } catch { session.current = null; }
  }
  function stop() { session.current?.r.stop(); }
  /** Let go of the mic or the key: after a hold, listening ends here; after a tap it runs until the sentence is done. */
  function release() { const s = session.current; if (s && performance.now() - s.at > 350) stop(); }

  useImperativeHandle(handle, () => ({ press: start, release }));
  useEffect(() => {
    const up = (e: KeyboardEvent) => { if (e.code === "KeyM") release(); };
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keyup", up); session.current?.r.abort(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => { const t = text; setText(""); void run(t); };
  const hasMic = !!rec?.ctor;
  const showBox = !mobile || typing || !hasMic;
  const tip = hasMic ? (mobile ? "Hold the mic and say a change, or tap once for one sentence." : "Hold the mic or M and say a change.") : "This browser has no speech recognizer here. Type the change: it works the same.";

  const mic = (
    <button type="button" aria-label={listening ? "Listening. Let go to stop" : "Hold to talk"} aria-pressed={listening}
      title={hasMic ? "Hold to talk (M)" : "Type a change"}
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); start(); }}
      onPointerUp={release} onPointerCancel={release}
      onClick={(e) => { if (e.detail === 0) { if (session.current) stop(); else start(); } }}
      onContextMenu={(e) => e.preventDefault()}
      className={cn("vb-mic relative grid shrink-0 touch-none place-items-center rounded-full text-[#1a1816] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300",
        mobile ? "size-11" : "size-9", listening && "vb-on")}>
      {listening ? <span aria-hidden="true" className="flex h-4 items-end gap-[3px]">{[0, 1, 2].map((i) => <i key={i} className="vb-bar block w-[3px] rounded-sm bg-current" style={{ animationDelay: `${i * 120}ms` }} />)}</span>
        : <LuMic aria-hidden="true" className="size-[17px]" />}
    </button>
  );

  return (
    <div className={cn("pointer-events-none absolute z-20 flex flex-col items-end gap-2", mobile ? "inset-x-2 top-[60px]" : "top-8 right-3 w-[min(360px,calc(100%-24px))]")}>
      <style>{`
        .vb-mic{background:conic-gradient(from 210deg,#f4f1ea,#9a958c 18%,#fbfaf7 34%,#7c776f 52%,#ecebe6 70%,#a8a39a 86%,#f4f1ea);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -2px 4px rgba(0,0,0,.35),0 4px 14px rgba(0,0,0,.45)}
        .vb-mic.vb-on{background:conic-gradient(from 210deg,#ffd2b8,#ff6b35 22%,#ffe9dc 40%,#e2531f 60%,#ffc3a3 80%,#ffd2b8);color:#1a0d06}
        .vb-bar{height:40%;animation:vb-b .6s ease-in-out infinite alternate}
        @keyframes vb-b{to{height:100%}}
        @media (prefers-reduced-motion: reduce){.vb-bar{animation:none;height:70%}}
      `}</style>

      <div className={cn("pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1e1d1b]/95 p-1 shadow-[0_12px_40px_rgba(0,0,0,0.5)] backdrop-blur", showBox ? "w-full" : "w-fit")}>
        {mic}
        {showBox ? (
          <form className="relative flex min-w-0 flex-1 items-center" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label htmlFor="vb-input" className="sr-only">Say or type a change to the design</label>
            <input id="vb-input" ref={input} value={listening ? interim : text} readOnly={listening} onChange={(e) => setText(e.target.value.slice(0, 200))}
              onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.blur(); e.stopPropagation(); }}
              placeholder={listening ? "Listening…" : "Say or type a change"} autoComplete="off" enterKeyHint="go"
              className={cn("min-w-0 flex-1 rounded-lg bg-transparent px-2 outline-none placeholder:text-muted-foreground", mobile ? "h-11 text-base" : "h-9 text-[13px]", listening && "text-orange-200")} />
            <button type="submit" aria-label="Apply the change" disabled={!text.trim() || listening}
              className={cn("grid shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.07] hover:text-foreground disabled:opacity-30", mobile ? "size-11" : "size-8")}>
              <LuCornerDownLeft aria-hidden="true" className="size-4" />
            </button>
          </form>
        ) : (
          <button type="button" aria-label="Type a change instead" onClick={() => { setTyping(true); requestAnimationFrame(() => input.current?.focus()); }}
            className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"><LuKeyboard aria-hidden="true" className="size-[18px]" /></button>
        )}
        {mobile && showBox && hasMic && (
          <button type="button" aria-label="Close the typed box" onClick={() => setTyping(false)} className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.07]"><LuX aria-hidden="true" className="size-4" /></button>
        )}
      </div>

      {(focused && !text && !strip) && (
        <div className="pointer-events-auto w-full rounded-xl border border-white/10 bg-[#1e1d1b]/95 p-2 text-[12px] shadow-lg backdrop-blur">
          <p className="px-1 pb-1 text-muted-foreground">Try one</p>
          <ul className="grid">
            {TRY.map((t) => (
              <li key={t}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { input.current?.blur(); void run(t); }}
                className={cn("w-full rounded-md px-1.5 text-left hover:bg-white/[0.06]", mobile ? "min-h-11" : "min-h-7")}>&ldquo;{t}&rdquo;</button></li>
            ))}
          </ul>
        </div>
      )}

      <div role="status" aria-live="polite" className="contents">
        {strip && (
          <div className="dz-rise pointer-events-auto w-full rounded-xl border border-white/10 bg-[#262422]/95 px-3 py-2.5 text-[12.5px] shadow-lg backdrop-blur">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {strip.heard && <p className="truncate text-muted-foreground"><span className="font-mono text-[10.5px] tracking-[0.06em] text-orange-300/90 uppercase">Heard</span> &ldquo;{strip.heard}&rdquo;</p>}
                <p className={cn("mt-0.5", strip.error ? "text-rose-200" : "text-foreground", strip.busy && "motion-safe:animate-pulse")}>{strip.error ?? strip.did}</p>
              </div>
              {strip.undo && <button type="button" onClick={() => { const nm = live.current.onUndo(); setStrip(nm ? { heard: "", did: "Undone.", error: null } : null); }} className={cn("shrink-0 font-medium text-orange-300 hover:text-orange-200", mobile ? "min-h-11 px-1" : "min-h-6")}>Undo</button>}
              <button type="button" aria-label="Close" onClick={() => setStrip(null)} className={cn("grid shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground", mobile ? "size-11 -my-2 -mr-2" : "size-6")}><LuX aria-hidden="true" className="size-3.5" /></button>
            </div>
          </div>
        )}
      </div>

      {(!mobile || showBox || listening) && rec && (
        <p className="pointer-events-auto w-full rounded-lg bg-[#1e1d1b]/85 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground backdrop-blur">
          {tip} {rec.note ?? "No audio leaves this page."}
        </p>
      )}
    </div>
  );
}
