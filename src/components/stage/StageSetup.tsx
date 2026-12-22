"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuExternalLink, LuLink } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { encodeGame, fitLogo } from "@/lib/game/link";
import { DEFAULT_SETUP, readSetup, setupQuery, STAGE_LIMITS, STAGE_SCENES, type Setup, type StageScene } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { Pills } from "../live/Live";
import { SCENES as LOOKS } from "../live/shaders";
import { logoPixels, openLogo } from "../play/piece";
import { STAGE_CHANNEL } from "./Show";

const SAVE_KEY = "lumeo.stage.v1";
type Saved = Pick<Setup, "look" | "name" | "topic" | "clear" | "hear">;
const pad = (n: number) => String(n).padStart(2, "0");
/** Ten minutes from now, on the next five. */
function soon() {
  const d = new Date(Date.now() + 10 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const CHECKER = "repeating-conic-gradient(#2a2a2a 0 25%, #1c1c1c 0 50%) 0 0 / 24px 24px";

/**
 * /stage: pick a kit, a look and the words, watch the stage as OBS will show it, and copy its link. The preview is the
 * browser-source page itself, so what is seen here is what the stream gets. Scene buttons also switch every stage open
 * in this browser, which makes this page a control panel during a stream.
 */
export default function StageSetup() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [pack, setPack] = useState<{ id: string; pack: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [scale, setScale] = useState(0);
  const [first, setFirst] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let raw: string | null = null, saved: Partial<Saved> = {};
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}") ?? {}; } catch { /* no storage: the ready-made kits and defaults still work */ }
    const list = kitChoices(raw), fromLink = location.search.length > 1 ? readSetup(location.search) : null;
    const picked = list.find((k) => k.id === fromLink?.kit && !fromLink?.pack) ?? list.find((k) => k.id === activeKitId(raw)) ?? list[0];
    setKits(list); setId(picked.id);
    // A link opened here (the control link) wins; else what was typed last time, with a fresh start time.
    setSetup(fromLink ?? { ...DEFAULT_SETUP, ...readSetup(setupQuery({ ...DEFAULT_SETUP, ...saved })), at: soon() });
    channel.current = new BroadcastChannel(STAGE_CHANNEL);
    return () => channel.current?.close();
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null, carried = !!choice?.own && choice.id !== DEFAULT_SETUP.kit;
  // An own kit travels in the link, logo and all, so OBS needs nothing from this browser.
  useEffect(() => {
    if (!choice) return;
    if (!carried) return setPack({ id: choice.id, pack: null });
    let gone = false;
    const { kit } = choice;
    openLogo(kit.logo.src).then((src) => {
      if (gone) return;
      const { bytes } = fitLogo((side) => logoPixels(src, side));
      setPack({ id: choice.id, pack: encodeGame({ name: kit.name, title: kit.name, message: "", url: "", colors: kit.colors.map((c) => c.value), display: kit.type.display, body: kit.type.text, scene: null }, bytes) });
    }).catch(() => { if (!gone) { setPack(null); toast.error("This kit's logo could not be read. Pick another kit, or add the logo again in Studio."); } });
    return () => { gone = true; };
  }, [choice, carried]);

  const query = setup && choice && pack?.id === choice.id ? setupQuery({ ...setup, kit: carried ? DEFAULT_SETUP.kit : choice.id, pack: pack.pack }) : null;
  const link = query === null ? "" : `${location.origin}/stage/show${query ? `?${query}` : ""}`;

  useEffect(() => {
    if (query === null) return;
    if (first === null) setFirst(query);
    frame.current?.contentWindow?.postMessage({ stage: query }, location.origin);
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}`);
  }, [query, first]);
  useEffect(() => {
    if (!setup) return;
    const { look, name, topic, clear, hear } = setup;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ look, name, topic, clear, hear })); } catch { /* kept until the page closes */ }
  }, [setup]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setScale(el.clientWidth / 1920));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const set = (s: Partial<Setup>) => { setSetup((now) => (now ? { ...now, ...s } : now)); setCopied(false); };
  const go = (scene: StageScene) => { set({ scene }); channel.current?.postMessage({ scene }); };
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Paste it into OBS as a browser source, 1920 × 1080." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the stage and copy the address from there." }); }
  }

  return (
    <main className="mx-auto grid max-w-7xl gap-x-8 gap-y-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pt-10">
      <div className="lg:col-start-2 lg:row-start-1">
        <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your brand on<br />every stream</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Starting soon with a countdown, a live scene where your logo moves to the sound, be right back and the ending, all in your kit. Copy the link into OBS or Streamlabs as a browser source. No sign-in.</p>
      </div>

      <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-24 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div ref={box} className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-white/10" style={setup?.clear ? { background: CHECKER } : undefined}>
          {first !== null && scale > 0 && (
            <iframe ref={frame} title="Stage preview, as OBS shows it" src={`/stage/show${first ? `?${first}` : ""}`} tabIndex={-1} aria-hidden
              onLoad={() => query !== null && frame.current?.contentWindow?.postMessage({ stage: query }, location.origin)}
              className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-transparent" style={{ width: 1920, height: 1080, transform: `scale(${scale})`, colorScheme: "normal" }} />
          )}
        </div>

        <div role="radiogroup" aria-label="Scene" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STAGE_SCENES.map((s, i) => (
            <button key={s.id} type="button" role="radio" aria-checked={setup?.scene === s.id} onClick={() => go(s.id)}
              className="flex min-h-12 items-center justify-between gap-2 rounded-xl px-4 text-left text-sm font-medium ring-1 ring-white/10 transition-colors outline-none hover:bg-white/[0.06] focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:bg-foreground aria-checked:text-background">
              {s.name}<kbd className="font-mono text-xs opacity-60">{i + 1}</kbd>
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">These buttons also switch any stage open in this browser, so keep this page open next to the stream. In OBS, right-click the source, choose Interact and press 1 to 4. You can also add one source per scene, each with its own link.</p>
      </section>

      <section aria-label="Setup" className="space-y-6 lg:col-start-2">
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(k) => { setId(k); setCopied(false); }} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2">
          <p className="text-sm font-medium" id="stage-look">Look</p>
          <div role="radiogroup" aria-labelledby="stage-look" className="flex flex-wrap gap-2">
            {LOOKS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={setup?.look === l.id} title={l.note} onClick={() => set({ look: l.id })}
                className="h-11 rounded-full bg-secondary px-4 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:bg-foreground aria-checked:text-background">{l.name}</button>
            ))}
          </div>
        </div>
        <div className="space-y-2"><Label htmlFor="stage-name">Name</Label><Input id="stage-name" className="h-11" maxLength={STAGE_LIMITS.name} value={setup?.name ?? ""} placeholder="Your name or the show's" onChange={(e) => set({ name: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="stage-topic">Topic</Label><Input id="stage-topic" className="h-11" maxLength={STAGE_LIMITS.topic} value={setup?.topic ?? ""} placeholder="What today's stream is about" onChange={(e) => set({ topic: e.target.value })} /></div>
        <div className="space-y-2">
          <Label htmlFor="stage-at">Starts at</Label>
          <div className="flex gap-2">
            <Input id="stage-at" type="time" className="h-11 flex-1 [color-scheme:dark]" value={setup?.at ?? ""} aria-describedby="stage-at-note" onChange={(e) => set({ at: e.target.value })} />
            <Button variant="secondary" className="h-11 rounded-md px-4" disabled={!setup?.at} onClick={() => set({ at: "" })}>No countdown</Button>
          </div>
          <p id="stage-at-note" className="text-[13px] text-muted-foreground">Counted on the clock of the computer that shows the stage.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Background</p><Pills label="Background" value={setup?.clear ? "clear" : "kit"} onChange={(v) => set({ clear: v === "clear" })} options={[["kit", "Kit color"], ["clear", "See-through"]]} /></div>
        <div className="space-y-2">
          <p className="text-sm font-medium">In the live scene, the logo moves to</p>
          <Pills label="Sound" value={setup?.hear ?? "beat"} onChange={(v) => set({ hear: v })} options={[["beat", "A built-in beat"], ["mic", "Your mic"]]} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">OBS does not let a browser source use the mic, so there the beat plays on, without a sound. In a browser window, press M for the mic or D for the sound of a tab or your screen.</p>
        </div>
        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the OBS link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open the stage</a> : <span>Open the stage</span>}</Button>
          <ol className={cn("list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-muted-foreground")}>
            <li>In OBS, add a source: Browser.</li>
            <li>Paste the link, and set the width to 1920 and the height to 1080.</li>
            <li>For See-through, put the stage above your camera.</li>
          </ol>
        </div>
      </section>
    </main>
  );
}
