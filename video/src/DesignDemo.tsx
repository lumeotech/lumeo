import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { adaptFrame, planFrame, X_FORMATS } from "../../src/lib/design/adapt.ts";
import { autoFixFrame, checkFrame } from "../../src/lib/design/checks.ts";
import { flattenFrame } from "../../src/lib/design/flatten.ts";
import { descendants, emptyDoc, type Doc, type Node } from "../../src/lib/design/model.ts";
import { formatById } from "../../src/lib/formats.ts";
import { colorOf, SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { TEXT_VARIANTS, VARIANT_LABEL, type Layout } from "../../src/lib/layout.ts";
import { LANGS } from "../../src/lib/translate.ts";
import { C, MONO, TEXT } from "./Ad";
import { CA } from "./Demo";
import { ALL, clamp01, Fly, Grid, INK, knock, mix, Say, spr, Type, World, type Kind } from "./HolderFilm";
import { SUNSET } from "./HubFilm";
import { Coin3D, D as COIN_D, Env, R, RAYS, sunsetAt } from "./Logo3D";
import { Post, starter } from "./RecapMotion";

/**
 * The new /design editor in 32 seconds, in the Holder film's styling rules with a story and an object of its own. The
 * object is one ray of Lumeo's mark. It is the caret that deletes "again and again" and types "once", then types the
 * sentence in the editor; it sweeps in each new scene, stands as the six checks, and ends as the twelve rays of the logo.
 * What is real: the editor is the live site, one picture for every second character typed; the eight language posts are
 * its own AI translations and downloads (scripts/record-design-demo.mjs); every other post is drawn by the site's engine,
 * and in the checks scene its checks and Auto-fix run on each frame. All of it is a function of `t` in seconds.
 * 100 BPM: a beat is 0.6 s. Music: scripts/design-demo-music.mjs, cut to LEN, so change both together.
 */

const BEAT = 0.6;
const LEN = { say: 6, type: 9, seven: 7, kits: 5, fix: 9, langs: 7, sizes: 5, end: 6 }; // beats
type SceneId = keyof typeof LEN;
const S = (() => { let b = 0; return Object.fromEntries(Object.entries(LEN).map(([k, n]) => { const s = b * BEAT; b += n; return [k, s]; })) as Record<SceneId, number>; })();
export const DEMO_FPS = 60;
export const DESIGN_DEMO_FRAMES = Math.round((S.end + LEN.end * BEAT) * DEMO_FPS);
const SOFT = "#5F5A53";
const ease = (p: number) => { const k = clamp01(p); return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; };

/* ---------- letters on a line, so the caret knows where the next one goes ---------- */

// advance widths of Bricolage Grotesque 500, per 1000 px (canvas measureText)
const ADV: Record<string, number> = { S: 641, a: 567, y: 591, " ": 246, i: 259, t: 380, g: 588, n: 608, d: 617, o: 604, c: 555, e: 570, O: 716, u: 599, r: 411, w: 827, v: 546, l: 257, ":": 207, 7: 493, m: 912, f: 380, k: 561, ".": 196, s: 500 };
type Letter = { c: string; x: number; w: number; u: number };
/** Each letter's centre and width. Starts at x0, or is centred on 0 without it. */
const line = (text: string, size: number, x0?: number): Letter[] => {
  const w = [...text].map((c) => { if (!ADV[c]) throw new Error(`no width for "${c}"`); return (ADV[c] / 1000 - 0.045) * size; }), total = w.reduce((a, b) => a + b, 0), start = x0 ?? -total / 2;
  let x = start;
  return [...text].map((c, i) => { const m = x + w[i] / 2; x += w[i]; return { c, x: m, w: w[i], u: (m - start) / total }; });
};
const slice = (u: number) => `linear-gradient(100deg, #${sunsetAt(u - 0.06).getHexString()}, #${sunsetAt(u + 0.06).getHexString()})`;
const Glyph: React.FC<{ l: Letter; size: number; sun?: boolean; color?: string }> = ({ l, size, sun, color }) => <Type size={size} color={color} sun={sun ? slice(l.u) : undefined}>{l.c === " " ? " " : l.c}</Type>;

/* ---------- the posts, from the site's engine ---------- */

const SAY = "Our new editor is live: 7 layouts from one sentence";
const LUMEO: Kit = { ...SAMPLE_KIT, logo: { src: staticFile("teaser/lumeo-icon.svg"), aspect: 1 } };
const made = (kit: Kit, variant: string) => { const r = planFrame(emptyDoc(), kit, SAY, "post-16x9", { variant, strict: true, seed: 7, scene: "bands" }); if (!r) throw new Error(`no ${variant} layout`); return r; };
const drawn = (kit: Kit, r: { doc: Doc; id: string }): Layout => flattenFrame(r.doc, kit, r.id).layout;
const SEVEN = TEXT_VARIANTS.map((v) => ({ name: VARIANT_LABEL[v], layout: drawn(LUMEO, made(LUMEO, v)) }));
if (SEVEN.length !== 7) throw new Error("the film says seven layouts");
const SIGNAL = starter("signal");
const KITS = [LUMEO, ...["paper", "neon", "forest", "lime"].map(starter), SIGNAL].map((kit) => ({ kit, layout: drawn(kit, made(kit, kit === SIGNAL ? "center" : "stack")), accent: colorOf(kit, "accent")! }));
const SHADE = "0 60px 110px -40px rgba(0,0,0,.75), 0 0 0 1px rgba(255,255,255,.12)", SHADE_LIGHT = "0 50px 90px -40px rgba(40,25,15,.55)";

/* ---------- 1 say it again and again, or once ---------- */

const L1 = line("Say it", 320), AGAIN = line("again and again.", 238), ONCE = line("once.", 320);
const Y1 = -185, Y2 = 165;
const DEL = S.say + BEAT * 1.5, KEY = 0.044, delAt = (i: number) => DEL + (AGAIN.length - 1 - i) * KEY;
const onceAt = (i: number) => S.say + BEAT * 3 + i * 0.15;
const SayIt: React.FC<{ t: number }> = ({ t }) => {
  const off = S.type - 0.2;
  return (
    <World t={t} sway={0.4}>
      {L1.map((l, i) => <Fly key={i} t={t} at={-1} to={{ x: l.x, y: Y1 }} nudge={(u) => { const k = ONCE.reduce((s, _, j) => s + knock(u, onceAt(j) + i * 0.02, 3, 9), 0); return { y: k * -20, rz: k * 1.4 }; }} out={off + i * 0.02} away={{ x: -1500, y: i % 2 ? 160 : -160, rz: i % 2 ? -40 : 30 }}><Glyph l={l} size={320} /></Fly>)}
      {AGAIN.map((l, i) => <Fly key={`a${i}`} t={t} at={-1} to={{ x: l.x, y: Y2 + 14 }} out={delAt(i)} away={{ x: 260 + (i % 4) * 90, y: i % 2 ? -620 : 560, z: 300, rz: (i % 2 ? 1 : -1) * (90 + i * 9) }}><Glyph l={l} size={238} sun /></Fly>)}
      {ONCE.map((l, i) => <Fly key={`o${i}`} t={t} at={onceAt(i)} kind="loose" to={{ x: l.x, y: Y2 }} from={{ s: -0.3, y: 130, rz: -16 }} out={off + 0.1 + i * 0.02} away={{ x: -1600, y: i % 2 ? -200 : 180, rz: i % 2 ? 30 : -40 }}><Glyph l={l} size={320} sun /></Fly>)}
    </World>
  );
};

/* ---------- 2 the post redraws while you type ---------- */

const TYPE = 112, TYPE_X = -872, TYPE_Y = [-262, -128, 6, 140];
const CHARS = (() => { let n = 0; return ["Our new ", "editor is live: ", "7 layouts from ", "one sentence"].flatMap((text, row) => line(text, TYPE, TYPE_X).map((l) => ({ ...l, row, n: n++ }))); })();
if (CHARS.map((l) => l.c).join("") !== SAY) throw new Error("the rows do not spell the sentence");
const typedAt = (n: number) => S.type + BEAT + n * 0.058;
const typed = (t: number) => Math.min(CHARS.length, Math.max(0, Math.floor((t - typedAt(0)) / 0.058) + 1));
// The picture's window is 1440 x 900 and its post sits at 429..1079 x 255..620. Pushing in puts that post on the front card.
const CARD = { w: 1000, y: 112 }, PUSH_K = CARD.w / 650, PUSH = { x: -(754 - 720) * PUSH_K, y: CARD.y - (437 - 450) * PUSH_K };
const Editor: React.FC<{ t: number }> = ({ t }) => {
  const p = spr(t, S.seven - 0.62, "soft"), shown = Math.ceil(typed(t) / 2), w = mix(1340, 1440 * PUSH_K, p), gone = clamp01((t - S.seven) / 0.08);
  return (
    <World t={t} sway={1 - clamp01(p)}>
      <Fly t={t} at={S.type - 0.12} to={{ x: mix(580, PUSH.x, p), y: mix(6, PUSH.y, p), ry: mix(-15, 0, p), rx: mix(4, 0, p), rz: mix(1.5, 0, p) }} from={{ x: 1700, rz: 10, ry: -30 }}>
        <div style={{ width: w, height: (w * 900) / 1440, borderRadius: 20, overflow: "hidden", boxShadow: "0 70px 130px -50px rgba(20,12,8,.7), 0 0 0 1px rgba(20,18,17,.2)", opacity: 1 - gone }}>
          <Img src={staticFile(`design-demo/type-${String(shown).padStart(2, "0")}.webp`)} style={{ width: "100%", height: "100%", display: "block" }} />
        </div>
      </Fly>
    </World>
  );
};
const Typing: React.FC<{ t: number }> = ({ t }) => {
  const n = typed(t), off = S.seven - 0.95;
  return (
    <World t={t} sway={0.3}>
      {CHARS.slice(0, n).map((l) => <Fly key={l.n} t={t} at={typedAt(l.n)} kind="snap" to={{ x: l.x, y: TYPE_Y[l.row] }} from={{ y: 34, s: -0.4 }} out={off + l.row * 0.04} away={{ x: -1300 }}><Glyph l={l} size={TYPE} sun={l.row > 1} /></Fly>)}
      <Fly t={t} at={S.type + BEAT * 2} left to={{ x: TYPE_X + 6, y: 300 }} from={{ y: 320, rx: -50 }} out={off + 0.16} away={{ x: -1300 }}><Say size={44} color={SOFT}>The post redraws while you type.</Say></Fly>
    </World>
  );
};

/* ---------- 3 one sentence, seven layouts ---------- */

const turnAt = (i: number) => S.seven + BEAT * (i + 1);
const Seven: React.FC<{ t: number }> = ({ t }) => {
  const a = S.seven, open = spr(t, a + 0.12, "soft"), turn = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + spr(t, turnAt(i) - 0.16, "snap"), 0), front = Math.min(6, Math.round(turn)), off = S.kits + 0.4;
  return (
    <AbsoluteFill style={{ opacity: clamp01((t - a + 0.1) / 0.12) }}>
      <AbsoluteFill style={{ background: C.violet }} />
      <World t={t} sway={0.7 * clamp01((t - a - 0.2) / 0.5)}>
        {SEVEN.map((v, i) => {
          const at = i - turn, d = ((at + 10.5) % 7) - 3.5, k = Math.abs(d); // places from the front card, the short way round
          if (k > 2.6) return null;
          return (
            <div key={v.name} style={{ position: "absolute", left: 0, top: 0, width: "max-content", transform: `translate3d(${d * 790 * open}px, ${CARD.y}px, ${-k * 430 - (i ? (1 - open) * 500 : 0)}px) rotateY(${-Math.max(-1, Math.min(1, d)) * 36 * open}deg) translate(-50%, -50%)`, opacity: clamp01((2.6 - k) * 2) * (i ? clamp01((open - 0.2) * 4) : 1) }}>
              <Post kit={LUMEO} layout={v.layout} width={CARD.w} radius={18} shadow={SHADE} />
            </div>
          );
        })}
      </World>
      <World t={t} sway={0.4}>
        <Fly t={t} at={a + 0.12} to={{ x: -426, y: -388 }} from={{ x: -1400, rz: -8 }} out={off} away={{ y: -600 }}><Type size={132} color={C.cream}>One sentence.</Type></Fly>
        <Fly t={t} at={a + 0.28} kind="loose" to={{ x: 428, y: -388 }} from={{ x: 1400, rz: 8 }} out={off} away={{ y: -600 }}><Type size={132} color={C.amber}>Seven layouts.</Type></Fly>
        <Fly key={front} t={t} at={front ? turnAt(front - 1) - 0.08 : a + 0.4} kind="loose" to={{ x: 0, y: 456 }} from={{ y: 60, s: -0.5 }}><span style={{ display: "block", fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: INK, background: C.cream, padding: "11px 26px", borderRadius: 14, whiteSpace: "nowrap" }}>{SEVEN[front].name}</span></Fly>
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 4 in your own colors ---------- */

const HEAD = 150, HEAD_X = -860, COLORS = line("own colors.", HEAD, HEAD_X);
const dealAt = (i: number) => S.kits + (i ? BEAT * (0.5 + i * 0.5) : 0.1);
const LEAN = [-4, 3, -2, 5, -5, 2];
const Kits: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill>
    <Grid />
    <World t={t} sway={0.8}>
      {KITS.map((k, i) => <Fly key={i} t={t} at={dealAt(i)} to={{ x: 425 + (i % 3) * 16, y: 10 + (i % 2) * 18, z: i * 2, rz: LEAN[i] }} from={{ x: 1100, y: i % 2 ? 620 : -620, rz: 40, z: 400 }} nudge={(u) => ({ y: i < 5 ? knock(u, dealAt(i + 1) + 0.16, 3, 8) * 12 : 0 })}><Post kit={k.kit} layout={k.layout} width={900} radius={18} shadow={SHADE_LIGHT} /></Fly>)}
      <Fly t={t} at={S.kits - 0.05} left to={{ x: HEAD_X, y: -120 }} from={{ x: -900, rz: -10 }}><Type size={HEAD}>In your</Type></Fly>
      {COLORS.map((l, i) => <Fly key={`c${i}`} t={t} at={S.kits + 0.12 + i * 0.03} kind="loose" to={{ x: l.x, y: 46 }} from={{ y: 420, rz: 30 }}><Glyph l={l} size={HEAD} sun /></Fly>)}
      <Fly t={t} at={S.kits + 0.6} left to={{ x: HEAD_X + 8, y: 190 }} from={{ y: 380 }}><Say size={44} color={SOFT}>Your kit: logo, colors, type.</Say></Fly>
    </World>
  </AbsoluteFill>
);

/* ---------- 5 break it, and one click fixes it: the real checks and the real Auto-fix, frame by frame ---------- */

const BREAK = S.fix + BEAT * 2, FIX = S.fix + BEAT * 5, POST = { x: 415, y: -10, w: 1010 }, K = POST.w / 1600;
const GOOD = made(SIGNAL, "center");
const part = (d: Doc, name: string) => descendants(d, GOOD.id).map((id) => d.nodes[id]).find((n) => n.name === name || n.type === name)!;
const HEADLINE = part(GOOD.doc, "Headline"), MARK = part(GOOD.doc, "logo"), BAD_AT = { x: HEADLINE.x, y: MARK.y + 22 };
const BAD: Doc = { ...GOOD.doc, nodes: { ...GOOD.doc.nodes, [HEADLINE.id]: { ...HEADLINE, ...BAD_AT } as Node } };
const FIXED = autoFixFrame(BAD, SIGNAL, GOOD.id);
/** Between two versions of the same frame: every layer's place and size part of the way. */
const between = (a: Doc, b: Doc, p: number): Doc => ({ ...b, nodes: Object.fromEntries(Object.entries(b.nodes).map(([id, n]) => {
  const m = a.nodes[id] as unknown as Record<string, number> | undefined;
  if (!m) return [id, n];
  const o = { ...n } as unknown as Record<string, unknown>;
  for (const k of ["x", "y", "w", "h", "size"]) if (typeof o[k] === "number") o[k] = mix(m[k], o[k] as number, p);
  return [id, o as unknown as Node];
})) });
const docAt = (t: number) => (t < FIX ? between(GOOD.doc, BAD, ease((t - BREAK) / 0.7)) : between(BAD, FIXED, spr(t, FIX + 0.06, "soft")));
// When each check last changed, sampled at the film's own frame rate while something moves.
const CHECKS = (() => {
  const at = (t: number) => checkFrame(docAt(t), SIGNAL, GOOD.id).checks, names = at(S.fix).map((c) => c.name), log = names.map(() => [{ t: -9, pass: true }]);
  for (const [a, b] of [[BREAK, BREAK + 0.75], [FIX, FIX + 1.2]]) for (let t = a; t <= b; t += 1 / DEMO_FPS) at(t).forEach((c, i) => { const l = log[i]; if (l[l.length - 1].pass !== c.pass) l.push({ t, pass: c.pass }); });
  return names.map((name, i) => ({ name, log: log[i] }));
})();
if (CHECKS.length !== 6 || CHECKS.every((c) => c.log.length === 1) || CHECKS.some((c) => !c.log[c.log.length - 1].pass)) throw new Error("the scene needs six checks, a real failure and a real fix");
/** 0 when check i passes, 1 when its ray has fallen over. */
const down = (i: number, t: number) => CHECKS[i].log.slice(1).reduce((p, c) => mix(p, c.pass ? 0 : 1, spr(t, c.t, "loose")), 0);
const passes = (i: number, t: number) => CHECKS[i].log.reduce((p, c) => (c.t <= t ? c.pass : p), true);
const ROW = { x: HEAD_X + 14, y: 62, step: 66 };
const onPost = (x: number, y: number) => ({ x: POST.x + (x - 800) * K, y: POST.y + (y - 450) * K });
const GRAB = onPost(HEADLINE.x + 980, HEADLINE.y + 300), DROP = onPost(BAD_AT.x + 980, BAD_AT.y + 300), BUTTON = { x: POST.x, y: 388 };
const pointer = (t: number) => {
  const d = ease((t - BREAK) / 0.7), stops: [number, { x: number; y: number }][] = [[S.fix + 0.35, { x: mix(GRAB.x, DROP.x, d), y: mix(GRAB.y, DROP.y, d) }], [BREAK + 1.05, { x: BUTTON.x + 40, y: BUTTON.y + 14 }], [FIX + 0.8, { x: 1250, y: 620 }]];
  return stops.reduce((p, [at, to]) => { const k = spr(t, at, "soft"); return { x: mix(p.x, to.x, k), y: mix(p.y, to.y, k) }; }, { x: 1150, y: 700 });
};
const Fix: React.FC<{ t: number }> = ({ t }) => {
  const a = S.fix, n = CHECKS.filter((_, i) => passes(i, t)).length, hit = knock(t, FIX, 2.4, 9);
  return (
    <AbsoluteFill>
      <Grid dark />
      <World t={t} sway={0.5}>
        <Fly t={t} at={a + 0.02} to={{ x: POST.x, y: POST.y }} from={{ x: 1300, rz: 12 }} nudge={(u) => ({ rz: knock(u, BREAK + 0.6, 4, 7) * 1.6 + knock(u, FIX, 3, 7) * -1.2 })}><Post kit={SIGNAL} layout={flattenFrame(docAt(t), SIGNAL, GOOD.id).layout} width={POST.w} radius={18} shadow={SHADE} /></Fly>
        <Fly t={t} at={a + 0.2} left to={{ x: POST.x - POST.w / 2 + 4, y: POST.y - 322 }} from={{ x: 1300 }}><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 34, color: n === 6 ? C.green : C.rose, whiteSpace: "nowrap" }}>{n}/6 {n === 6 ? "on brand" : "checks pass"}</span></Fly>
        <Fly t={t} at={a + 0.04} left to={{ x: HEAD_X, y: -300 }} from={{ x: -900, rz: -10 }} out={FIX - 0.06} away={{ x: -1200 }}><Type size={HEAD} color={C.cream}>Break it.</Type></Fly>
        <Fly t={t} at={FIX + 0.04} left to={{ x: HEAD_X, y: -300 }} from={{ x: -900, rz: -10 }}><Type size={HEAD} color={C.cream}>One click</Type></Fly>
        <Fly t={t} at={FIX + 0.16} kind="loose" left to={{ x: HEAD_X, y: -138 }} from={{ x: -900, rz: 12 }}><Type size={HEAD} sun={ALL}>fixes it.</Type></Fly>
        {CHECKS.map((c, i) => <Fly key={c.name} t={t} at={a + 0.3 + i * 0.06} left to={{ x: ROW.x + 42, y: ROW.y + i * ROW.step }} from={{ x: -700 }} nudge={(u) => ({ x: down(i, u) * 14 })}><Say size={42} color={passes(i, t) ? C.cream : C.rose}>{c.name}</Say></Fly>)}
        <Fly t={t} at={BREAK + 0.8} kind="loose" to={{ x: BUTTON.x, y: BUTTON.y }} from={{ y: 400 }} nudge={() => ({ s: -Math.max(0, hit) * 0.22 })}><span style={{ display: "block", fontFamily: TEXT, fontWeight: 600, fontSize: 42, color: INK, background: C.ember, padding: "18px 44px", borderRadius: 18, whiteSpace: "nowrap" }}>Auto-fix</span></Fly>
      </World>
    </AbsoluteFill>
  );
};
const Cursor: React.FC<{ t: number }> = ({ t }) => {
  const c = pointer(t), press = clamp01((t - BREAK + 0.1) / 0.08) - clamp01((t - BREAK - 0.75) / 0.08) + Math.max(0, knock(t, FIX - 0.05, 2.5, 9)), p = spr(t, FIX, "soft");
  return (
    <AbsoluteFill>
      {t > FIX && t < FIX + 0.5 && <div style={{ position: "absolute", left: 960 + BUTTON.x, top: 540 + BUTTON.y, width: 330 * p, height: 330 * p, transform: "translate(-50%, -50%)", borderRadius: "50%", border: `${6 * (1 - clamp01((t - FIX) / 0.5))}px solid ${C.ember}` }} />}
      <svg width="80" height="80" viewBox="0 0 24 24" style={{ position: "absolute", left: 960 + c.x - 12, top: 540 + c.y - 8, transform: `scale(${1 - press * 0.18})`, transformOrigin: "20% 12%", filter: "drop-shadow(0 8px 12px rgba(0,0,0,.6))" }}><path d="M4 2.5 20 11l-7 2-3.2 6.8Z" fill={INK} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" /></svg>
    </AbsoluteFill>
  );
};

/* ---------- 6 now in 14 languages ---------- */

const WORDS = line("languages.", HEAD, HEAD_X), COLS = [["ja", "es", "ar", "de"], ["hi", "fr", "ko", "zh"]];
const Langs: React.FC<{ t: number }> = ({ t }) => {
  const a = S.langs, W = 640, H = 360, gap = 30, loop = 12 * (H + gap);
  return (
    <AbsoluteFill style={{ background: C.ember }}>
      <World t={t} sway={0.8}>
        <div style={{ position: "absolute", left: 0, top: 0, transformStyle: "preserve-3d", transform: "rotateY(-14deg) rotateZ(7deg)" }}>
          {COLS.map((col, c) => [0, 1, 2].flatMap((lap) => col.map((l, i) => {
            const dir = c ? 1 : -1, y = ((((i + lap * 4) * (H + gap) + dir * (t - a) * 190) % loop) + loop) % loop - loop / 2;
            if (Math.abs(y) > 1000) return null;
            return <Fly key={`${l}${lap}`} t={t} at={a - 0.1 + c * 0.1} to={{ x: 290 + c * (W + gap), y }} from={{ y: dir * -1500 }}><Img src={staticFile(`design-demo/${l}.webp`)} style={{ width: W, height: H, borderRadius: 16, display: "block", boxShadow: "0 40px 70px -34px rgba(60,14,0,.75)" }} /></Fly>;
          })))}
        </div>
        <Fly t={t} at={a - 0.05} left to={{ x: HEAD_X, y: -120 }} from={{ x: -900, rz: -10 }}><Type size={HEAD}>Now in {LANGS.length}</Type></Fly>
        {WORDS.map((l, i) => <Fly key={i} t={t} at={a + 0.12 + i * 0.03} kind="loose" to={{ x: l.x, y: 46 }} from={{ y: 420, rz: 30 }}><Glyph l={l} size={HEAD} color="#FFFFFF" /></Fly>)}
        <Fly t={t} at={a + 0.6} left to={{ x: HEAD_X + 8, y: 190 }} from={{ y: 380 }}><Say size={44}>Translated by AI, then checked again.</Say></Fly>
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 7 every X size ---------- */

const PLACE: Record<string, { x: number; y: number; w: number; rz: number }> = {
  "post-16x9": { x: -540, y: 236, w: 640, rz: -2 }, square: { x: 14, y: 236, w: 362, rz: 2.5 }, "link-preview": { x: 428, y: 270, w: 390, rz: -2 }, story: { x: 792, y: 70, w: 270, rz: 3 }, "x-banner": { x: 410, y: -322, w: 760, rz: 1.5 },
};
const FIRST = made(LUMEO, "stack");
const SIZES = X_FORMATS.map((id) => {
  const r = adaptFrame(FIRST.doc, LUMEO, FIRST.id, id), f = formatById(id)!;
  if (!checkFrame(r.doc, LUMEO, r.id).pass) throw new Error(`${id} fails a check`);
  return { id, size: `${f.width} × ${f.height}`, layout: drawn(LUMEO, r), ...PLACE[id] };
});
const CLICKED = line("One click.", HEAD * 0.9, HEAD_X);
const Sizes: React.FC<{ t: number }> = ({ t }) => {
  const a = S.sizes, off = S.end - 0.2, first = PLACE["post-16x9"];
  return (
    <AbsoluteFill>
      <Grid />
      <World t={t} sway={0.8}>
        {SIZES.map((f, i) => (
          <Fly key={f.id} t={t} at={f.id === "post-16x9" ? a : a + BEAT * 0.75 + i * 0.09} kind="loose" to={{ x: f.x, y: f.y, rz: f.rz }} from={f.id === "post-16x9" ? { y: 700 } : { x: first.x - f.x, y: first.y - f.y, s: -0.7, rz: -30 }} out={off + i * 0.03} away={{ y: 1100, rz: 16 }} float={i + 1}>
            <div style={{ position: "relative" }}>
              <Post kit={LUMEO} layout={f.layout} width={f.w} radius={16} shadow={SHADE_LIGHT} />
              <span style={{ position: "absolute", left: 12, bottom: -22, fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: INK, background: "#FFFFFF", padding: "7px 15px", borderRadius: 11, whiteSpace: "nowrap", boxShadow: "0 14px 30px -16px rgba(40,25,15,.6)" }}>{f.size}</span>
            </div>
          </Fly>
        ))}
        <Fly t={t} at={a - 0.05} left to={{ x: HEAD_X, y: -360 }} from={{ x: -900, rz: -10 }} out={off} away={{ x: -1300 }}><Type size={HEAD * 0.9}>Every X size.</Type></Fly>
        {CLICKED.map((l, i) => <Fly key={i} t={t} at={a + 0.12 + i * 0.03} kind="loose" to={{ x: l.x, y: -212 }} from={{ y: 420, rz: 30 }} out={off + 0.05} away={{ x: -1300 }}><Glyph l={l} size={HEAD * 0.9} sun /></Fly>)}
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 8 the twelve rays are the logo ---------- */

const LOGO = { x: -372, y: -150, r: 158 }, LK = LOGO.r / (R + 0.1), LAND = S.end + BEAT * 1.5;
const End: React.FC<{ t: number }> = ({ t }) => (
  <World t={t} sway={0}>
    <Fly t={t} at={LAND - 0.1} kind="loose" to={{ x: 194, y: -168 }} from={{ x: 1300, rz: 12 }}><Type size={282}>lumeo</Type></Fly>
    <Fly t={t} at={LAND + 0.08} kind="loose" to={{ x: 0, y: 138 }} from={{ y: 560 }}><span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 980, height: 132, borderRadius: 40, background: C.ember, fontFamily: MONO, fontWeight: 600, fontSize: 56, letterSpacing: "-0.02em", color: INK, whiteSpace: "nowrap" }}>lumeo.technology/design</span></Fly>
    <Fly t={t} at={LAND + 0.35} to={{ x: 0, y: 268 }} from={{ y: 400 }}><Say size={42} color={SOFT}>No sign-up. It runs in your browser.</Say></Fly>
    <Fly t={t} at={LAND + 0.55} to={{ x: 0, y: 440 }} from={{ y: 300 }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 24px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 30px 60px -30px rgba(40,25,15,.45), 0 0 0 1px rgba(20,18,17,.07)", whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.1em", color: INK, background: SUNSET, padding: "8px 16px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 25, color: INK }}>{CA}</span>
      </span>
    </Fly>
  </World>
);

/* ---------- the rays: pixels from the centre, y down; `len` and `r` in pixels ---------- */

type Ray = { x: number; y: number; z: number; len: number; r: number; rz: number; color: THREE.Color };
type Phase = { at: number; kind?: Kind; f: (t: number) => Ray };
const ray = (p: Partial<Omit<Ray, "color">> & { color?: string | THREE.Color }): Ray => ({ x: 0, y: 0, z: 0, len: 100, r: 10, rz: 0, ...p, color: new THREE.Color(p.color ?? C.ember) });
const NUM = ["x", "y", "z", "len", "r", "rz"] as const;
/** Follows its phases one after another; each takes over on a spring, so a phase can itself be moving. */
const follow = (phases: Phase[], t: number): Ray => phases.slice(1).reduce((p, ph) => {
  if (t <= ph.at) return p;
  const k = spr(t, ph.at, ph.kind), q = ph.f(t), o = { ...q, color: p.color.clone().lerp(q.color, clamp01(k)) };
  for (const n of NUM) o[n] = mix(p[n], q[n], k);
  return o;
}, phases[0].f(t));
const blink = (t: number, from: number) => (t < from || Math.floor((t - from) / (BEAT / 2)) % 2 === 0 ? 1 : 0.001);
const edge = (ls: Letter[], n: number) => (n ? ls[n - 1].x + ls[n - 1].w / 2 : ls[0].x - ls[0].w / 2);

const SWEEPS: [at: number, color: string][] = [[S.kits, C.ember], [S.fix, C.rose], [S.langs, C.violet], [S.sizes, INK]];
const sweep = ([at, color]: (typeof SWEEPS)[number]): Phase => ({ at: at - 0.5, kind: "snap", f: (t) => ray({ x: mix(-985, 1010, ease((t - at + 0.2) / 0.5)), len: 1400, r: 20, color }) });
/** The caret after a headline's last letter. */
const after = (ls: Letter[], y: number, size: number, from: number, color?: string | THREE.Color) => (t: number) => ray({ x: edge(ls, ls.length) + size * 0.14, y: y + size * 0.02, len: size * 0.64, r: size * 0.05 * blink(t, from), color });
const ringed = (i: number) => (t: number): Ray => { const a = RAYS[i] + (1 - spr(t, LAND - 0.62, "soft")) * 2.4; return ray({ x: LOGO.x + Math.cos(a) * 1.63 * LK, y: LOGO.y - Math.sin(a) * 1.63 * LK, z: (COIN_D + 0.06) * LK, len: 1.12 * LK, r: 0.235 * LK, rz: (a * 180) / Math.PI - 90, color: sunsetAt((Math.cos(RAYS[i]) * 0.95 + 1) / 2) }); };
const stands = (i: number) => (t: number): Ray => { const d = down(i, t); return ray({ x: ROW.x + d * 4, y: ROW.y + i * ROW.step + d * 15, len: 32, r: 8.5, rz: -84 * d, color: sunsetAt(i / 5).lerp(new THREE.Color(C.rose), clamp01(d)) }); };

const MAIN: Phase[] = [
  { at: -9, f: (t) => {
    // after "again and again." it deletes every letter, and then types "once."
    const n = AGAIN.length - clamp01((t - DEL) / (AGAIN.length * KEY)) * AGAIN.length, i = Math.floor(n), x1 = mix(edge(AGAIN, i), edge(AGAIN, Math.min(AGAIN.length, i + 1)), n - i), k = spr(t, onceAt(0) - 0.2, "snap");
    const x2 = ONCE.reduce((x, l, j) => x + l.w * spr(t, onceAt(j), "snap"), edge(ONCE, 0));
    return ray({ x: mix(x1 + 32, x2 + 42, k), y: mix(Y2 + 18, Y2 + 6, k), len: mix(158, 212, k), r: mix(12, 16, k) * (t < DEL - 0.1 ? blink(t, 0) : blink(t, onceAt(4) + 0.35)) });
  } },
  { at: S.type - 0.28, kind: "loose", f: (t) => {
    const n = typed(t), l = CHARS[Math.max(0, n - 1)], row = CHARS[Math.min(n, CHARS.length - 1)].row, x = n && l.row === row ? l.x + l.w / 2 : TYPE_X;
    return ray({ x: x + 16, y: TYPE_Y[row] + 3, len: 76, r: 6.5 * blink(t, typedAt(CHARS.length) + 0.2) });
  } },
  { at: S.seven - 0.75, kind: "soft", f: (t) => {
    // hops on the front card, once for each layout
    const u = (t - S.seven) / BEAT, hop = u < 0.5 ? 0 : Math.abs(Math.sin(u * Math.PI));
    return ray({ y: CARD.y - (CARD.w * 9) / 32 - 46 - hop * 74, len: 58, r: 12, rz: ease(Math.min(6, Math.max(0, u)) % 1) * 180, color: C.amber });
  } },
  sweep(SWEEPS[0]),
  { at: S.kits + 0.34, kind: "loose", f: (t) => after(COLORS, 46, HEAD, 99, KITS[Math.max(0, KITS.filter((_, i) => t >= dealAt(i)).length - 1)].accent)(t) },
  sweep(SWEEPS[1]),
  { at: S.fix + 0.34, kind: "soft", f: stands(0) },
  sweep(SWEEPS[2]),
  { at: S.langs + 0.34, kind: "loose", f: after(WORDS, 46, HEAD, S.langs + 1.5, INK) },
  sweep(SWEEPS[3]),
  { at: S.sizes + 0.34, kind: "loose", f: after(CLICKED, -212, HEAD * 0.9, S.sizes + 1.2) },
  { at: S.end - 0.15, kind: "soft", f: ringed(0) },
];
/** Ray 0 runs through the whole film. The others leave it for the checks and for the logo. */
const rayAt = (i: number, t: number): Ray | null => {
  if (!i) return follow(MAIN, t);
  const born = (at: number, then: Phase): Ray => follow([{ at: -9, f: () => ({ ...follow(MAIN, at), r: 0.001 }) }, then], t);
  if (i < 6 && t > S.fix + 0.34 && t < S.langs - 0.1) { const r = born(S.fix + 0.34, { at: S.fix + 0.34 + i * 0.05, kind: "soft", f: stands(i) }); return { ...r, r: r.r * (1 - ease((t - S.langs + 0.5) / 0.3)) }; }
  return t > S.end - 0.15 ? born(S.end - 0.15, { at: S.end - 0.15 + i * 0.035, kind: "soft", f: ringed(i) }) : null;
};
const Rays: React.FC<{ t: number }> = ({ t }) => {
  const d = Math.PI / 180, on = t - LAND, turn = (1 - spr(t, LAND, "soft")) * -360 + clamp01(on / 0.6) * (14 + Math.sin(on * 1.7) * 7);
  return (
    <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 1600)) / d, position: [0, 0, 1600], near: 10, far: 5000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
      <Env />
      <ambientLight intensity={0.2} />
      <directionalLight position={[-5, 7, 9]} intensity={1.3} color="#FFFFFF" />
      {on < 0 && RAYS.map((_, i) => {
        const p = rayAt(i, t);
        if (!p || p.r < 0.3) return null;
        const skin = <meshPhysicalMaterial color={p.color} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.08} emissive={p.color} emissiveIntensity={0.1} />;
        return (
          <group key={i} position={[p.x, -p.y, p.z]} rotation={[0, 0, p.rz * d]}>
            <mesh scale={[p.r, Math.max(0.1, p.len), p.r]}><cylinderGeometry args={[1, 1, 1, 40, 1, true]} />{skin}</mesh>
            {[1, -1].map((s) => <mesh key={s} position={[0, (s * p.len) / 2, 0]} scale={p.r}><sphereGeometry args={[1, 40, 24]} />{skin}</mesh>)}
          </group>
        );
      })}
      {on >= 0 && <group position={[LOGO.x, -LOGO.y, 0]} rotation={[0, turn * d, 0]} scale={LK * mix(0.8, 1, spr(t, LAND - 0.02, "loose"))}><Coin3D /></group>}
    </ThreeCanvas>
  );
};

/** A scene the ray sweeps in: it shows left of the ray until the ray has crossed. */
const Swept: React.FC<{ t: number; at: number; until: number; children: React.ReactNode }> = ({ t, at, until, children }) => {
  if (t < at - 0.2 || t > until + 0.36) return null;
  const x = t > at + 0.32 ? 1920 : 960 + follow(MAIN, t).x;
  return <AbsoluteFill style={{ clipPath: x < 1920 ? `inset(0 ${Math.max(0, 1920 - x)}px 0 0)` : undefined }}>{children}</AbsoluteFill>;
};

type Sound = [file: string, at: number, volume: number];
const SFX: Sound[] = [
  ...Array.from({ length: 8 }, (_, i): Sound => ["key", DEL + i * 2 * KEY, 0.3]), ...ONCE.map((_, i): Sound => ["key", onceAt(i), 0.5]),
  ["whoosh", S.type - 0.2, 0.4], ...CHARS.filter((l) => l.c !== " " && l.n % 2 === 0).map((l): Sound => ["key", typedAt(l.n), 0.26]),
  ["whoosh", S.seven - 0.55, 0.45], ...[0, 1, 2, 3, 4, 5].map((i): Sound => ["flip", turnAt(i) - 0.1, 0.4]),
  ...SWEEPS.map(([at]): Sound => ["whoosh", at - 0.2, 0.45]), ...[1, 2, 3, 4, 5].map((i): Sound => ["flip", dealAt(i), 0.38]),
  ["click", BREAK - 0.05, 0.5], ["deny", BREAK + 0.62, 0.4], ["click", FIX, 0.7], ["lock", FIX + 0.3, 0.5],
  ["click", S.sizes + BEAT * 0.75, 0.6], ...[1, 2, 3, 4].map((i): Sound => ["tick", S.sizes + BEAT * 0.75 + i * 0.09, 0.3]),
  ["whoosh", S.end - 0.15, 0.4], ["boom", LAND, 0.35], ["lock", LAND, 0.4],
];

export const DesignDemo: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
      <Grid />
      <Audio src={staticFile("audio/lumeo-design-demo.wav")} volume={0.85} />
      {SFX.map(([file, at, volume]) => <Sequence key={`${file}${at}`} from={Math.round(at * DEMO_FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t < S.type + 0.4 && <SayIt t={t} />}
      {t > S.seven - 0.1 && t < S.kits + 0.36 && <Seven t={t} />}
      {t > S.type - 0.2 && t < S.seven + 0.26 && <><Editor t={t} /><Typing t={t} /></>}
      <Swept t={t} at={S.kits} until={S.fix}><Kits t={t} /></Swept>
      <Swept t={t} at={S.fix} until={S.langs}><Fix t={t} /></Swept>
      <Swept t={t} at={S.langs} until={S.sizes}><Langs t={t} /></Swept>
      <Swept t={t} at={S.sizes} until={99}><Sizes t={t} /></Swept>
      {t > S.end && <End t={t} />}
      <Rays t={t} />
      {t > S.fix + 0.35 && t < S.langs && <Cursor t={t} />}
    </AbsoluteFill>
  );
};
