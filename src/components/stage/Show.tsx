"use client";

import { useEffect, useRef, useState } from "react";
import { kitChoices, kitFromStored } from "@/lib/design/kits";
import { decodeGame } from "@/lib/game/link";
import { textPair, type FontKey, type Kit } from "@/lib/kit";
import { calm } from "@/lib/live/sound";
import { countdown, readSetup, sceneForKey, secondsUntil, setupQuery, STAGE_SCENES, type Setup } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { createPlayer, demoSong, openDesktop, openMic, type Mic } from "../live/player";
import { openStage, readMark, type Stage } from "../live/stage";
import { FONT_VAR } from "../render";

export const STAGE_CHANNEL = "lumeo.stage";
const W = 1920, H = 1080;
const family = (f: FontKey) => `var(${FONT_VAR[f]})`;

/** The kit a link names: an own kit it carries (the logo as a small picture), else a ready-made one, else the Lumeo sample. */
async function kitOf(s: Setup): Promise<Kit> {
  const shared = s.pack ? decodeGame(s.pack) : null;
  if (shared) {
    const { game, logo } = shared, c = document.createElement("canvas");
    c.width = logo.w; c.height = logo.h;
    c.getContext("2d")!.putImageData(new ImageData(logo.rgba, logo.w, logo.h), 0, 0);
    return kitFromStored({ name: game.name, colors: game.colors, useExtra: game.colors.length === 4, logo: { src: c.toDataURL("image/png"), aspect: logo.w / logo.h, name: "logo.png" }, display: game.display, body: game.body });
  }
  const all = kitChoices(null);
  return (all.find((k) => k.id === s.kit) ?? all[0]).kit;
}

/**
 * /stage/show: the stage itself, 1920 × 1080 and nothing else, for an OBS or Streamlabs browser source. The link says
 * what it shows; keys 1 to 4 (or the setup page in the same browser) switch the scene during the stream.
 */
export default function Show() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [kit, setKit] = useState<Kit | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [fit, setFit] = useState({ k: 1, x: 0, y: 0 });
  const host = useRef<HTMLDivElement>(null), clock = useRef<HTMLParagraphElement>(null);
  const stage = useRef<Stage | null>(null), mic = useRef<Mic | null>(null), live = useRef({ setup, k: 1 });
  live.current = { setup, k: fit.k };

  // The link, then whatever the setup page or a key changes.
  useEffect(() => {
    setSetup(readSetup(location.search));
    const keep = (next: Setup) => { setSetup(next); history.replaceState(null, "", `${location.pathname}?${setupQuery(next)}`); };
    const told = (e: MessageEvent) => { if (e.origin === location.origin && typeof e.data?.stage === "string") keep(readSetup(e.data.stage)); };
    const channel = new BroadcastChannel(STAGE_CHANNEL);
    channel.onmessage = (e) => { const scene = STAGE_SCENES.find((s) => s.id === e.data?.scene)?.id; const now = live.current.setup; if (scene && now) keep({ ...now, scene }); };
    const key = (e: KeyboardEvent) => {
      const now = live.current.setup;
      if (!now || e.ctrlKey || e.metaKey || e.altKey) return;
      const scene = sceneForKey(e.key), k = e.key.toLowerCase();
      if (scene) keep({ ...now, scene });
      else if (k === "m" || k === "d") listen(k === "m" ? openMic : openDesktop);
      else if (k === "b") { mic.current?.close(); mic.current = null; }
      else if (k === "f") void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => null);
    };
    addEventListener("message", told); addEventListener("keydown", key);
    return () => { removeEventListener("message", told); removeEventListener("keydown", key); channel.close(); mic.current?.close(); mic.current = null; };
  }, []);

  // A browser source is exactly 1920 × 1080; anywhere else the stage is scaled to fit and centered.
  useEffect(() => {
    const size = () => { const k = Math.min(innerWidth / W, innerHeight / H); setFit({ k, x: (innerWidth - W * k) / 2, y: (innerHeight - H * k) / 2 }); };
    size();
    addEventListener("resize", size);
    const html = document.documentElement.style, body = document.body.style;
    html.overflow = body.overflow = "hidden";
    return () => { removeEventListener("resize", size); html.overflow = body.overflow = ""; };
  }, []);
  // See-through for a camera under it: OBS shows what the page leaves empty.
  useEffect(() => {
    const html = document.documentElement.style, body = document.body.style;
    html.background = body.background = setup?.clear ? "transparent" : "#000";
  }, [setup?.clear]);

  function listen(open: () => Promise<Mic>) {
    open().then((m) => { mic.current?.close(); mic.current = m; }, (e) => console.warn("[stage]", (e as Error).message));
  }
  // A link that asks for the microphone tries it once; where that is not allowed (OBS, as a rule) the built-in beat plays on.
  useEffect(() => { if (setup?.hear === "mic" && !mic.current) listen(openMic); }, [setup?.hear]);

  const kitKey = setup ? setup.pack ?? setup.kit : null;
  useEffect(() => {
    if (!setup) return;
    let on = true;
    kitOf(setup).then((k) => on && setKit(k));
    return () => { on = false; };
  }, [kitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The logo on the /live canvas.
  useEffect(() => {
    if (!kit) return;
    let on = true;
    setProblem(null);
    readMark(kit).then((m) => {
      if (!on || !host.current) return;
      if (stage.current) return stage.current.wear(m);
      const canvas = document.createElement("canvas");
      canvas.className = "block size-full";
      stage.current = openStage(canvas, m, false);
      host.current.replaceChildren(canvas);
    }).catch((e) => on && setProblem((e as Error).message));
    return () => { on = false; };
  }, [kit]);
  useEffect(() => () => { stage.current?.close(); stage.current = null; }, []);
  const look = setup?.look;
  useEffect(() => {
    if (!look || !kit) return;
    let on = true;
    setReady(false);
    const wait = async () => { while (on && !stage.current) await new Promise((ok) => setTimeout(ok, 50)); if (on) await stage.current!.load(look); if (on) setReady(true); };
    wait().catch((e) => on && setProblem((e as Error).message));
    return () => { on = false; };
  }, [look, kit]);

  // One loop: the built-in beat plays without a sound, the live scene follows the mic or the screen's sound when there is one.
  useEffect(() => {
    const p = createPlayer();
    let id = 0, on = true;
    demoSong().then((s) => { if (on) { p.load(s); void p.play(true); } }, () => null);
    const tick = () => {
      id = requestAnimationFrame(tick);
      const s = stage.current, now = live.current.setup, el = host.current;
      if (clock.current && now) { const left = secondsUntil(now.at, new Date()); clock.current.textContent = left === null ? "" : left > 0 ? countdown(left) : "Starting now"; }
      if (!s || !now || !el?.clientWidth) return;
      const k = Math.min(1, live.current.k * devicePixelRatio);
      s.size(Math.max(2, Math.round(el.clientWidth * k)), Math.max(2, Math.round(el.clientHeight * k)));
      const heard = mic.current?.hear() ?? p.hear();
      if (heard) s.draw(now.look, now.scene === "live" ? heard.frame : calm(heard.frame), heard.past, heard.at);
    };
    id = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(id); p.close(); };
  }, []);

  if (!setup) return null;
  const scene = STAGE_SCENES.find((s) => s.id === setup.scene)!, isLive = scene.id === "live", clear = setup.clear;
  const ground = kit?.colors[0].value ?? "#0b0a0a", ink = kit ? textPair(kit).text : "#f4f1ea", accent = kit?.colors[1]?.value ?? ink;
  const display = family(kit?.type.display ?? "display"), body = family(kit?.type.text ?? "text");
  const words = setup.name || setup.topic;

  return (
    <div className="fixed inset-0 cursor-none overflow-hidden select-none" aria-label="Stream stage">
      <div className="absolute top-0 left-0 origin-top-left overflow-hidden" style={{ width: W, height: H, transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})`, background: clear ? "transparent" : ground, color: ink, fontFamily: body }}>
        {/* The logo: the whole stage while live, the right of it between, a badge in the corner over a camera. */}
        <div ref={host} aria-hidden
          className={cn("absolute overflow-hidden transition-[left,top,width,height,border-radius,opacity] duration-1000 ease-out motion-reduce:transition-none", !ready && "opacity-0")}
          style={clear
            ? { left: W - 72 - 232, top: 72, width: 232, height: 232, borderRadius: 40, boxShadow: `0 0 0 3px ${ink}33, 0 24px 60px #0006` }
            : isLive ? { left: 0, top: 0, width: W, height: H } : { left: 560, top: 0, width: W - 560, height: H, maskImage: "linear-gradient(90deg, transparent, #000 300px)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 300px)" }} />

        {problem && <p className="absolute inset-x-0 bottom-16 mx-auto w-fit rounded-full bg-black/80 px-8 py-4 text-3xl text-white">{problem}</p>}

        {!isLive && (
          <div key={scene.id} className={cn("absolute animate-in fade-in slide-in-from-left-10 duration-700 motion-reduce:animate-none", clear ? "bottom-24 left-24 max-w-[1000px] overflow-hidden rounded-[32px] px-16 py-14 shadow-[0_30px_80px_#0007]" : "bottom-36 left-32 max-w-[820px]")}
            style={clear ? { background: `linear-gradient(180deg, #ffffff1f, #ffffff00 40%), ${ground}` } : undefined}>
            <h1 className={cn("leading-[0.9] font-extrabold tracking-[-0.045em]", clear ? "text-[104px]" : "text-[136px]")} style={{ fontFamily: display }}>
              {scene.title[0]}<br /><span style={{ color: accent }}>{scene.title[1]}</span>
            </h1>
            {scene.id === "soon" && <p ref={clock} className={cn("mt-8 leading-none font-bold tracking-[-0.03em] tabular-nums empty:hidden", clear ? "text-[88px]" : "text-[120px]")} style={{ fontFamily: display }} />}
            {words && <p className="mt-9 text-[40px] leading-tight font-medium text-balance opacity-90">{[setup.name, setup.topic].filter(Boolean).join(" · ")}</p>}
            <p className="mt-10 text-[22px] font-medium tracking-wide opacity-55">Stage by Lumeo · lumeo.technology/stage</p>
          </div>
        )}

        {isLive && words && (
          <div key={`${setup.name}|${setup.topic}`} className="absolute bottom-24 left-24 flex max-w-[1180px] animate-in overflow-hidden rounded-3xl shadow-[0_24px_70px_#0008] fade-in slide-in-from-left-12 duration-700 motion-reduce:animate-none"
            style={{ background: `linear-gradient(180deg, #ffffff24, #ffffff00 45%), ${ground}` }}>
            <span className="w-4 shrink-0" style={{ background: accent }} />
            <div className="min-w-0 px-12 py-8">
              {setup.name && <p className="truncate text-[60px] leading-[1.05] font-extrabold tracking-[-0.03em]" style={{ fontFamily: display }}>{setup.name}</p>}
              {setup.topic && <p className={cn("text-[34px] leading-snug opacity-85", setup.name && "mt-1.5")}>{setup.topic}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
