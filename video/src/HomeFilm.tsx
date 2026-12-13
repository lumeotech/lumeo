import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { formatById, type FormatId } from "../../src/lib/formats.ts";
import { CANVAS, checkCallouts, HOME_SEED, POST as POST_BOX, QUEST_LINES } from "../../src/lib/home-demo.ts";
import { colorOf, SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { onMaterial } from "../../src/lib/materials.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { planPoster } from "../../src/lib/poster.ts";
import { proofLine } from "../../src/lib/proof.ts";
import { C, DISPLAY, MONO, TEXT } from "./Ad";
import { CA } from "./Demo";
import { ALL, clamp01, Fly, Grid, INK, knock, mix, PAPER, Say, spr, Type, World } from "./HolderFilm";
import { SUNSET } from "./HubFilm";
import { Env, sunsetAt } from "./Logo3D";
import { Post, starter } from "./RecapMotion";

/**
 * The new home page in 35 seconds: "Don't read our homepage. Use it." The object of this film is the full stop of that
 * sentence. It is a ball, and what it lands on happens: it bounces over the words as they are typed, sets off the six
 * checks, presses the kits, opens the proof and, on the page's own logo grid, bursts into the twelve rays. Every cut is a
 * circle that opens where it lands.
 * What is real: the window, the footer and the proof page are pictures of lumeo.technology (scripts/record-home-film.mjs),
 * the window once for every word. The other posts are drawn by the site's engine, the six labels point where the home
 * page points them, and their ticks are the engine's own results. All of it is a function of `t` in seconds.
 * 120 BPM: a beat is half a second. The melody is the ball: scripts/home-film-music.mjs has the same landings, so change
 * HOPS and that file together.
 */

const S = { type: 4, checks: 10, kits: 14, wall: 20, proof: 24, foot: 28, end: 31, over: 35 };
export const HOME_FPS = 60;
export const HOME_FILM_FRAMES = S.over * HOME_FPS;
const SOFT = "#5F5A53";
const out3 = (p: number) => 1 - (1 - clamp01(p)) ** 3;
type At = { x: number; y: number };

/* ---------- words on a line, so the ball knows where to land ---------- */

// advance widths of Bricolage Grotesque 500 as the film loads it, per 1000 px (canvas measureText)
const ADV: Record<string, number> = { D: 691, o: 604, n: 608, "’": 176, t: 380, " ": 246, r: 411, e: 570, a: 567, d: 617, u: 599, h: 608, m: 912, p: 618, g: 588, U: 719, s: 535, i: 259, O: 716, w: 827, l: 257, v: 546, ":": 207, y: 591, c: 555 };
const wide = (s: string, size: number) => [...s].reduce((n, c) => { if (!ADV[c]) throw new Error(`no width for "${c}"`); return n + (ADV[c] / 1000 - 0.05) * size; }, 0);
type Word = { w: string; x: number; u0: number; u1: number };
/** The words of a centred line: each one's centre, and the part of the sunset it covers. */
const words = (text: string, size: number): Word[] => {
  const total = wide(text, size);
  let x = -total / 2;
  return text.split(" ").map((w) => { const n = wide(w, size), r = { w, x: x + n / 2, u0: (x + total / 2) / total, u1: (x + n + total / 2) / total }; x += n + wide(" ", size); return r; });
};
const hex = (u: number) => `#${sunsetAt(u).getHexString()}`;
const slice = ({ u0, u1 }: { u0: number; u1: number }) => `linear-gradient(100deg, ${hex(u0)}, ${hex((u0 + u1) / 2)}, ${hex(u1)})`;
/** From a line's centre: down to its baseline, and up to the top of its capitals. */
const BASE = 0.33, CAP = 0.37;

/* ---------- the posts, from the site's engine ---------- */

const SAY = "Our new homepage is live: you can type in it";
const TX = "0x6d1bc1b692e01ec2edc5740f4ea09de233f9eb8e46b31a59a9a032c3982532de"; // a public WETH mint; its page is proof.webp
const LUMEO: Kit = { ...SAMPLE_KIT, logo: { src: staticFile("teaser/lumeo-icon.svg"), aspect: 1 } };
const material = (id: string) => staticFile(`materials/${id}.webp`);
const passed = (l: Layout | null | undefined, text: string): Layout => { if (!l?.pass) throw new Error(`no layout passes for ${text}`); return l; };
/** The poster Studio and the home page show for a sentence, on the picture they pick for the home page's seed. */
const draw = (id: string, kit: Kit, text: string, format: FormatId = "post-16x9") => passed(planPoster(kit, formatById(format)!, parseAnnouncement(text)!, HOME_SEED, material(`${id}-1`)), text);
/** A post with its QR code, from the same engine. */
const minted = (text: string) => passed(planLayouts(LUMEO, formatById("post-16x9")!, parseAnnouncement(text), HOME_SEED, { proof: proofLine(TX), qr: `https://lumeo.technology/p/${TX}` }).find((l) => l.variant === "float" && l.pass), text);
const KITS = ["midnight", "paper", "neon", "forest", "sunset"].map((id) => { const kit = starter(id); return { id, kit, ground: colorOf(kit, "ground")!, accent: colorOf(kit, "accent")!, ink: colorOf(kit, "text")! }; });
// The site's own headline font file: it has the optical size axis, so big letters are narrower than in the film's copy.
const font = delayRender("headline font"), face = new FontFace("Site Display", `url(${staticFile("fonts/bricolage-site.woff2")})`, { weight: "200 800" });
face.load().then(() => { document.fonts.add(face); continueRender(font); });
const flush = (c: string) => `.${c} svg { display: block; --font-display: "Site Display"; }`; // and no gap under the picture
const SHADE = "0 60px 110px -40px rgba(0,0,0,.6)", WINDOW_SHADE = "0 70px 130px -50px rgba(20,12,8,.7), 0 0 0 1px rgba(20,18,17,.2)";

/* ---------- the scenes' fixed points, in pixels from the centre, y down ---------- */

const ASK = 262, ASK_Y = [-165, 150], DOT = 34, ASK_X = -(DOT + 5); // the second line makes room for the ball at its end
const PERIOD = { x: ASK_X + wide("our homepage", ASK) / 2 + DOT + 10, y: ASK_Y[1] + BASE * ASK - DOT };
const USE = 480, USE_DOT = 56, USE_X = -(USE_DOT + 8), USE_PERIOD = { x: USE_X + wide("Use it", USE) / 2 + USE_DOT + 10, y: BASE * USE - USE_DOT };

const SIZE = 132, ROW_Y = [-330, -188], BOUNCE = 24;
const TYPED = [4, 4.5, 5, 5.5, 5.75, 6.5, 6.75, 7, 7.25, 7.5];
const WORDS = SAY.split(/(?<=:) /).map((l) => words(l, SIZE)).flatMap((r, row) => r.map((w) => ({ ...w, row }))).map((w, i) => ({ ...w, i, at: TYPED[i] }));
if (WORDS.length !== TYPED.length) throw new Error("one landing for each word");
const onWord = (w: (typeof WORDS)[number]) => ({ x: w.x, y: ROW_Y[w.row] - CAP * SIZE - BOUNCE });

const PUSH = 8.75, POST_AT = { x: 0, y: 62, w: 1010 }, K = POST_AT.w / POST_BOX.w;
const onCanvas = (x: number, y: number): At => ({ x: POST_AT.x + (x - CANVAS.w / 2) * K, y: POST_AT.y + (y - POST_BOX.y - POST_BOX.h / 2) * K });
const CHECKED = draw(KITS[0].id, KITS[0].kit, SAY);
// the home page's own labels, in the order the ball hits them: from side to side
const MARKS = (() => { const m = checkCallouts(CHECKED); return [0, 3, 1, 4, 2, 5].map((i, n) => ({ ...m[i], at: S.checks + n * 0.5, ok: CHECKED.checks.find((c) => c.name === m[i].name)!.pass })); })();
if (MARKS.length !== 6 || MARKS.some((m) => !m.ok)) throw new Error("the film says six checks pass");
const tickAt = (m: (typeof MARKS)[number]) => onCanvas(m.side === "l" ? 146 : CANVAS.w - 146, m.y);
const COUNT = { x: 0, y: 462 };

const DISC = { y: 424, r: 56, step: 172 }, discX = (i: number) => (i - 2) * DISC.step, kitAt = (i: number) => S.kits + i;
const onDisc = (i: number) => ({ x: discX(i), y: DISC.y - DISC.r - 34 });
const WALL_KITS = [KITS[4], KITS[2], KITS[1]], WALL_AT = [S.wall, S.wall + 1.5, S.wall + 2.5], TILE = { x: -542, y: -172, w: 1321, h: 328 };

const PROOF = { x: -466, y: 40, w: 900 }, PAGE = { x: 474, y: 40, w: 860, h: 506 }, ALONE = { x: 0, y: 70, s: 1.34 }; // the post is alone and larger until its page opens
const MINTED = onMaterial(minted("0.23 WETH minted: new supply, on-chain on Robinhood Chain"), material("lumeo-1"));
const PROOF_K = PROOF.w / MINTED.width, onProof = (x: number, y: number): At => ({ x: PROOF.x + (x - MINTED.width / 2) * PROOF_K, y: PROOF.y + (y - MINTED.height / 2) * PROOF_K });
const QR = (() => { const l = MINTED.layers.find((x) => x.type === "qr"); if (l?.type !== "qr") throw new Error("the proof post needs its QR"); return { ...onProof(l.rect.x + l.rect.w / 2, l.rect.y + l.rect.h / 2), w: l.rect.w * PROOF_K }; })();
// proof.webp is 2880 x 2000; the part from here, CROP.w wide, fills the page card
const CROP = { x: 656, y: 40, w: 1560 }, PK = PAGE.w / CROP.w, onPage = (x: number, y: number): At => ({ x: PAGE.x - PAGE.w / 2 + (x - CROP.x) * PK, y: PAGE.y - PAGE.h / 2 + (y - CROP.y) * PK });
const FIGURE = onPage(718, 226), STOP = onPage(1522, 196); // under the page's figure, and the end of that line, where the ball is a full stop again

const FOOT_K = 1920 / 1440, FOOT_H = 377 * FOOT_K, FOOT_KITS = ["lumeo", "midnight", "neon", "forest", "sunset"];
const FOOT_AT = FOOT_KITS.map((_, i) => S.foot + i * 0.5);
const swatch = (i: number) => ({ x: (182 + i * 44) * FOOT_K - 960, y: 540 - FOOT_H + 335 * FOOT_K });

// the footer's construction sheet, in its own units (Chrome.tsx): the icon is 280, with half of that clear on every side
const SHEET = { w: 1268, h: 560, k: 0.98, y: -118 }, ICON = { at: 280, r: 406.4 * (280 / 1024), hole: 135.4 * (280 / 1024) };
const CENTER = { x: (ICON.at - SHEET.w / 2) * SHEET.k, y: SHEET.y }, BURST = S.end + 0.75;

const QR_ALONE = { x: ALONE.x + (QR.x - PROOF.x) * ALONE.s, y: ALONE.y + (QR.y - PROOF.y) * ALONE.s - (QR.w * ALONE.s) / 2 - 28 };

/* ---------- the ball: where it lands, when, how big, in which color, and how high it came from ---------- */

type Hop = At & { t: number; r: number; c: string; h: number };
const hop = (t: number, p: At, r: number, c: string, h = 100): Hop => ({ t, x: p.x, y: p.y, r, c, h });
const up = (p: At, dy: number) => ({ x: p.x, y: p.y - dy });
const TOP = (x: number) => ({ x, y: TILE.y - 40 });
const HOPS: Hop[] = [
  hop(0, PERIOD, DOT, C.violet), hop(0.75, PERIOD, DOT, C.violet, 0), hop(1.25, PERIOD, DOT, C.violet, 130),
  hop(2, { x: 40, y: -60 }, 60, C.ember, 330), hop(3, USE_PERIOD, USE_DOT, C.violet, 330), hop(3.5, USE_PERIOD, USE_DOT, C.violet, 90),
  ...WORDS.map((w) => hop(w.at, onWord(w), BOUNCE, C.ember, w.i === 0 ? 120 : w.i === 5 ? 150 : 104)),
  hop(8, onWord(WORDS[9]), BOUNCE, C.ember, 104), hop(8.5, { x: -90, y: 128 }, 30, C.ember, 60), hop(9.25, { x: -90, y: 128 }, 30, C.ember, 120),
  ...MARKS.map((m, i) => hop(m.at, tickAt(m), 34, C.cream, i ? 46 : 240)),
  hop(13, up(COUNT, 78), 34, C.cream, 180), hop(13.5, up(COUNT, 78), 34, C.cream, 90),
  ...KITS.flatMap((k, i) => [hop(kitAt(i), onDisc(i), 34, k.accent, i ? 110 : 160), hop(kitAt(i) + 0.5, onDisc(i), 34, k.accent, 70)]),
  hop(19.25, onDisc(4), 34, KITS[4].accent, 0),
  hop(20, TOP(-330), 40, KITS[4].accent, 330), hop(20.75, TOP(60), 40, KITS[4].accent, 130), hop(21.5, TOP(480), 40, KITS[2].accent, 150), hop(22.5, TOP(80), 40, KITS[1].accent, 190), hop(23.25, TOP(80), 40, KITS[1].accent, 80),
  hop(24, QR_ALONE, 30, C.amber, 260), hop(24.5, QR_ALONE, 30, C.amber, 90), hop(25, QR_ALONE, 30, C.amber, 130),
  hop(26, STOP, 16, C.amber, 250), hop(26.5, STOP, 16, C.amber, 80), hop(27.25, STOP, 16, C.amber, 0),
  ...FOOT_KITS.map((id, i) => hop(FOOT_AT[i], up(swatch(i), 42), 22, KITS.find((k) => k.id === id)?.accent ?? C.ember, i ? 80 : 340)),
  hop(30.4, up(swatch(4), 42), 22, KITS[4].accent, 46), hop(S.end, CENTER, 46, C.ember, 300), hop(BURST, CENTER, 46, C.ember, 210),
];
HOPS.forEach((h, i) => { if (i && h.t <= HOPS[i - 1].t) throw new Error(`the landing at ${h.t} is out of order`); });
const ballAt = (t: number) => {
  const i = Math.max(0, HOPS.findLastIndex((h) => h.t <= t)), a = HOPS[i], b = HOPS[i + 1] ?? a, u = b === a ? 0 : (t - a.t) / (b.t - a.t);
  return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) - 4 * b.h * u * (1 - u), r: mix(a.r, b.r, clamp01(u * 1.6 - 0.3)), from: a.c, to: b.c, u, age: t - a.t };
};
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const between = (a: string, b: string, p: number) => { const y = rgb(b); return `#${rgb(a).map((v, i) => Math.round(mix(v, y[i], p)).toString(16).padStart(2, "0")).join("")}`; };
const Ball: React.FC<{ t: number }> = ({ t }) => {
  if (t >= BURST) return null;
  const p = ballAt(t), q = ballAt(t - 1 / 240), v = Math.hypot(p.x - q.x, p.y - q.y) * 240, st = Math.min(0.32, v / 9000), turn = Math.atan2(q.y - p.y, p.x - q.x);
  const flat = t > 0.8 ? Math.exp(-p.age * 22) * 0.36 : 0, color = between(p.from, p.to, clamp01(p.u * 2 - 0.2)); // squashed on landing, at rest on the first frame
  return (
    <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 1600) * 180) / Math.PI, position: [0, 0, 1600], near: 10, far: 5000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
      <Env />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-5, 8, 9]} intensity={1.6} color="#FFFFFF" />
      <group position={[p.x, -p.y - p.r * flat, 0]} scale={[p.r * (1 + flat * 0.6), p.r * (1 - flat), p.r]}>
        <group rotation={[0, 0, turn]} scale={[1 + st, 1 - st * 0.5, 1]}>
          <mesh><sphereGeometry args={[1, 64, 48]} /><meshPhysicalMaterial color={color} roughness={0.22} metalness={0.05} clearcoat={1} clearcoatRoughness={0.06} emissive={color} emissiveIntensity={0.16} /></mesh>
        </group>
      </group>
    </ThreeCanvas>
  );
};

/** The next scene opens as a circle from where the ball lands. */
const Open: React.FC<{ t: number; at: number; until?: number; children: React.ReactNode }> = ({ t, at, until = 99, children }) => {
  if (t < at || t > until + 0.62) return null;
  const c = HOPS.find((h) => h.t === at)!, k = (t - at) / 0.6;
  return <AbsoluteFill style={{ clipPath: k < 1 ? `circle(${30 + out3(k) * 2250}px at ${960 + c.x}px ${540 + c.y}px)` : undefined }}>{children}</AbsoluteFill>;
};

/* ---------- 1 don't read it, use it ---------- */

const HIT = 2, D1 = words("Don’t read", ASK), D2 = words("our homepage", ASK), USE_IT = words("Use it", USE);
/** Thrown away from where the ball hits. */
const thrown = (w: Word, y: number, i: number) => { const a = Math.atan2(y + 60, w.x - 40); return { x: Math.cos(a) * 1500, y: Math.sin(a) * 900 + (y > 0 ? 260 : -260), rz: (i % 2 ? 1 : -1) * 50, z: 260 }; };
const SayIt: React.FC<{ t: number }> = ({ t }) => (
  <World t={t} sway={0.4 * clamp01(t - 0.2)}>
    {D1.map((w, i) => <Fly key={w.w} t={t} at={-9} to={{ x: w.x, y: ASK_Y[0] }} nudge={(u) => ({ y: knock(u, 1.25, 3, 8) * -10 })} out={HIT} away={thrown(w, ASK_Y[0], i)}><Type size={ASK}>{w.w}</Type></Fly>)}
    {D2.map((w, i) => <Fly key={w.w} t={t} at={-9} to={{ x: w.x + ASK_X, y: ASK_Y[1] }} nudge={(u) => ({ y: knock(u, 1.25, 3, 8) * -14, rz: knock(u, 1.25, 3, 8) * 0.8 })} out={HIT} away={thrown(w, ASK_Y[1], i)}><Type size={ASK} sun={slice(w)}>{w.w}</Type></Fly>)}
    {USE_IT.map((w, i) => <Fly key={w.w} t={t} at={HIT + 0.22 + i * 0.28} kind="loose" to={{ x: w.x + USE_X }} from={{ y: 260, s: -0.5, rz: i ? 18 : -18 }} nudge={(u) => ({ y: knock(u, 3, 3, 7) * -16 })} out={S.type - 0.36 + i * 0.04} away={{ y: -900, rz: i ? 12 : -12 }}><Type size={USE} sun={slice(w)}>{w.w}</Type></Fly>)}
  </World>
);

/* ---------- 2 the window on the home page, a picture for every word ---------- */

// the window is 1104 x 559.5 on the page; its canvas starts at 270, 40 and is 834 wide
const WK = 834 / CANVAS.w, WIN = { w: 1104, h: 559.5, post: { x: 270 + (POST_BOX.x + POST_BOX.w / 2) * WK, y: 40 + (POST_BOX.y + POST_BOX.h / 2) * WK, w: POST_BOX.w * WK } };
const Window: React.FC<{ src: string; w: number; shade?: string }> = ({ src, w, shade = WINDOW_SHADE }) => (
  <div style={{ width: w, height: (w * WIN.h) / WIN.w, borderRadius: (16 * w) / WIN.w, overflow: "hidden", boxShadow: shade }}><Img src={staticFile(`home-film/${src}.webp`)} style={{ width: "100%", height: "100%", display: "block" }} /></div>
);
const TypeIt: React.FC<{ t: number }> = ({ t }) => {
  // at the end it moves in until the window's post is the one the checks scene opens on
  const p = spr(t, PUSH, "soft"), n = Math.max(1, WORDS.filter((w) => w.at <= t).length), k = POST_AT.w / WIN.post.w, w = mix(1500, WIN.w * k, p);
  const to = { x: mix(0, (WIN.w / 2 - WIN.post.x) * k + POST_AT.x, p), y: mix(312, (WIN.h / 2 - WIN.post.y) * k + POST_AT.y, p), rx: mix(15, 0, p) };
  return (
    <World t={t} sway={0.5 * (1 - clamp01(p))}>
      <Fly t={t} at={S.type - 0.35} to={to} from={{ y: 900, rx: 34 }} nudge={(u) => ({ y: WORDS.reduce((s, x) => s + knock(u, x.at, 4, 12), 0) * 7 + knock(u, 8.5, 3, 8) * 14 })}><Window src={`word-${String(n).padStart(2, "0")}`} w={w} /></Fly>
      {WORDS.map((x) => <Fly key={x.i} t={t} at={x.at - 0.03} kind="snap" to={{ x: x.x, y: ROW_Y[x.row] }} from={{ y: 46, s: -0.35 }} nudge={(u) => ({ y: knock(u, x.at + 0.04, 4, 10) * 12 })} out={PUSH - 0.1 + x.row * 0.05} away={{ y: -700 }}><Type size={SIZE} sun={x.row ? slice(x) : undefined}>{x.w}</Type></Fly>)}
    </World>
  );
};

/** From here on each scene has one headline in the same place: two short sentences on one line. */
const Head: React.FC<{ t: number; at: number; a: string; b: string; color: string; second: string }> = ({ t, at, a, b, color, second }) => (
  <Fly t={t} at={at} to={{ y: -432 }} from={{ y: -300, rx: 40 }}><span style={{ display: "flex", gap: 14 }}><Type size={112} color={color}>{a}</Type><Type size={112} color={second}>{b}</Type></span></Fly>
);
const Lines: React.FC<{ children: React.ReactNode }> = ({ children }) => <svg width="1920" height="1080" viewBox="-960 -540 1920 1080" style={{ position: "absolute", left: -960, top: -540, overflow: "visible" }}>{children}</svg>;

/* ---------- 3 the six checks, where the home page points them ---------- */

const Checks: React.FC<{ t: number }> = ({ t }) => {
  const n = MARKS.filter((m) => m.at <= t).length, hits = (u: number) => MARKS.reduce((s, m) => s + knock(u, m.at, 3.2, 9) * (m.side === "l" ? 1 : -1), 0);
  return (
    <AbsoluteFill style={{ background: C.ember }}>
      <World t={t} sway={0.25 * clamp01(t - S.checks)}>
        <Head t={t} at={S.checks + 0.05} a="Six checks," b="while you type." color={INK} second="#FFFFFF" />
        <Fly t={t} at={S.checks - 1} to={POST_AT} nudge={(u) => ({ rz: hits(u) * 0.7, x: hits(u) * -10 })}><Post css={flush} kit={KITS[0].kit} layout={CHECKED} width={POST_AT.w} radius={12} shadow={SHADE} /></Fly>
        <Lines>
          {MARKS.map((m) => { const a = tickAt(m), e = onCanvas(...m.to), knee = onCanvas(m.side === "l" ? 172 : CANVAS.w - 172, m.y), p = out3((t - m.at) / 0.3); return p > 0 && <g key={m.name}><polyline points={`${a.x},${a.y} ${knee.x},${knee.y} ${e.x},${e.y}`} fill="none" stroke="#FFFFFF" strokeWidth={3.5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} /><circle cx={e.x} cy={e.y} r={8 * p} fill="#FFFFFF" /></g>; })}
        </Lines>
        {MARKS.map((m) => {
          const p = tickAt(m), hit = spr(t, m.at, "loose"), l = m.side === "l";
          return (
            <React.Fragment key={m.name}>
              <div style={{ position: "absolute", left: p.x, top: p.y, width: 48, height: 48, transform: `translate(-50%,-50%) scale(${0.7 + hit * 0.3})`, borderRadius: 99, background: hit ? "#15803D" : "rgba(20,18,17,.22)", display: "grid", placeItems: "center" }}>{hit > 0 && <svg width="27" height="27" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>
              <div style={{ position: "absolute", left: p.x + (l ? -40 : 40), top: p.y, transform: `translate(${l ? -100 : 0}%,-50%) translateX(${knock(t, m.at, 3, 8) * (l ? -16 : 16)}px)` }}><Say size={37}>{m.name}</Say></div>
            </React.Fragment>
          );
        })}
        <Fly t={t} at={S.checks + 0.1} to={COUNT} from={{ y: 300 }} nudge={(u) => ({ y: knock(u, 13, 3, 8) * 16 })}><span style={{ display: "block", fontFamily: TEXT, fontWeight: 600, fontSize: 44, color: C.cream, background: INK, padding: "14px 34px", borderRadius: 18, whiteSpace: "nowrap" }}>{n} of 6 checks passed</span></Fly>
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 4 pick a kit: the page's own window in each of its five ---------- */

const KitWorld: React.FC<{ t: number; i: number }> = ({ t, i }) => {
  const k = KITS[i], first = i === 0;
  return (
    <AbsoluteFill style={{ background: k.ground }}>
      <World t={t} sway={0.3 * clamp01(t - S.kits)}>
        <Head t={t} at={first ? S.kits + 0.05 : -9} a="Pick a kit." b="Watch it change." color={k.ink} second={k.accent} />
        <Fly t={t} at={first ? S.kits + 0.08 : -9} to={{ y: -26 }} from={{ y: 700, rx: -30 }} nudge={(u) => ({ y: KITS.reduce((s, _, j) => s + knock(u, kitAt(j), 3, 9), 0) * 12 })}><Window src={`kit-${k.id}`} w={1190} shade="0 60px 110px -40px rgba(0,0,0,.7), 0 0 0 1px rgba(128,128,128,.28)" /></Fly>
        {KITS.map((d, j) => {
          const at = kitAt(j), down = Math.max(0, knock(t, at, 3, 9)) + Math.max(0, knock(t, at + 0.5, 3, 11)) * 0.5;
          return (
            <Fly key={d.id} t={t} at={first ? S.kits - 0.02 + j * 0.06 : -9} kind="loose" to={{ x: discX(j), y: DISC.y + down * 26 }} from={first && j ? { y: 300 } : {}}>
              <span style={{ display: "block", width: DISC.r * 2, height: DISC.r * 2, borderRadius: 999, background: `linear-gradient(135deg, ${d.ground} 50%, ${d.accent} 50%)`, boxShadow: `0 0 0 5px ${k.ground}, 0 0 0 ${j === i ? 10 : 7}px ${j === i ? k.ink : `${k.ink}55`}` }} />
            </Fly>
          );
        })}
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 5 one kit, every visual: the same wall in three kits ---------- */

const [EN, ID, ES] = QUEST_LINES.map((q) => q.line);
const TILES: { f: FormatId; s: string; x: number; y: number; w: number }[] = [
  { f: "post-16x9", s: ES, x: -1010, y: -512, w: 544 }, { f: "x-banner", s: EN, x: -438, y: -512, w: 918 }, { f: "square", s: EN, x: 508, y: -512, w: 271 }, { f: "story", s: EN, x: 807, y: -512, w: 376 },
  { f: "post-16x9", s: EN, x: -1153, y: -178, w: 583 }, { f: "square", s: ES, x: -1174, y: 184, w: 328 }, { f: "link-preview", s: EN, x: -818, y: 184, w: 625 }, { f: "post-16x9", s: ID, x: -165, y: 184, w: 583 }, { f: "x-banner", s: ES, x: 446, y: 184, w: 984 },
];
const WALLS = WALL_KITS.map((k) => TILES.map((c) => draw(k.id, k.kit, c.s, c.f)));
const Wall: React.FC<{ t: number; i: number }> = ({ t, i }) => {
  const k = WALL_KITS[i], p = out3((t - S.wall) / 1.1), z = mix(2.1, 1, p) * (1 + (t - S.wall) * 0.008), bump = HOPS.reduce((s, h) => (h.t >= S.wall && h.t < S.proof ? s + knock(t, h.t, 3, 10) : s), 0) * 9;
  return (
    <AbsoluteFill style={{ background: k.id === "paper" ? "#E4DDD0" : "#050407" }}>
      <AbsoluteFill style={{ transform: `scale(${z}) rotate(${mix(-5, 0, p)}deg)` }}>
        {TILES.map((c, j) => <div key={j} style={{ position: "absolute", left: 960 + c.x, top: 540 + c.y }}><Post css={flush} kit={k.kit} layout={WALLS[i][j]} width={c.w} radius={14} /></div>)}
        <div style={{ position: "absolute", left: 960 + TILE.x, top: 540 + TILE.y, width: TILE.w, height: TILE.h, borderRadius: 14, background: k.accent, display: "grid", placeItems: "center", transform: `translateY(${bump}px)` }}><Type size={136} color={k.id === "paper" ? "#FFFFFF" : k.ground}>One kit, every visual.</Type></div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 6 scan the post, see the proof ---------- */

const FIGURE_LINE = MINTED.layers.flatMap((x) => (x.type === "text" ? [x.block] : [])).sort((x, y) => y.size - x.size)[0];
const UNDER = onProof(FIGURE_LINE.lines[0].x, FIGURE_LINE.lines[0].y + FIGURE_LINE.size * 0.13);
const Proof: React.FC<{ t: number }> = ({ t }) => {
  const a = S.proof, bump = (u: number) => knock(u, a, 3, 8) + knock(u, a + 1, 3, 8), p = out3((t - a - 2.1) / 0.35), alone = (u: number) => 1 - spr(u, a + 1, "soft");
  return (
    <AbsoluteFill style={{ background: C.violet }}>
      <World t={t} sway={0.35}>
        <Head t={t} at={a + 0.05} a="Scan the post." b="See the proof." color={C.cream} second={C.amber} />
        <Fly t={t} at={a - 1} to={PROOF} nudge={(u) => ({ x: alone(u) * (ALONE.x - PROOF.x), y: alone(u) * (ALONE.y - PROOF.y) + bump(u) * 14, s: alone(u) * (ALONE.s - 1), rz: bump(u) * 0.8 })}><Post css={flush} kit={LUMEO} layout={MINTED} width={PROOF.w} radius={16} shadow={SHADE} /></Fly>
        <Fly t={t} at={a + 1} kind="loose" to={{ x: PAGE.x, y: PAGE.y }} from={{ x: QR_ALONE.x - PAGE.x, y: QR_ALONE.y - PAGE.y, s: -0.95, rz: -24 }} nudge={(u) => ({ y: knock(u, a + 2, 3, 8) * 12 })}>
          <div style={{ width: PAGE.w, height: PAGE.h, borderRadius: 16, overflow: "hidden", position: "relative", boxShadow: `${SHADE}, 0 0 0 1px rgba(255,255,255,.16)` }}><Img src={staticFile("home-film/proof.webp")} style={{ position: "absolute", left: -CROP.x * PK, top: -CROP.y * PK, width: 2880 * PK, maxWidth: "none" }} /></div>
        </Fly>
        {p > 0 && <Lines>{[[UNDER, 336], [{ x: FIGURE.x, y: FIGURE.y + 13 }, 246]].map(([q, n], i) => <path key={i} d={`M${(q as At).x} ${(q as At).y}h${(n as number) * p}`} stroke={C.amber} strokeWidth={7} strokeLinecap="round" />)}</Lines>}
        <Fly t={t} at={a + 2.3} to={{ y: 408 }} from={{ y: 260 }}><Say size={46} color={C.cream}>Read from Robinhood Chain, not from the image.</Say></Fly>
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 7 even the footer ---------- */

const Foot: React.FC<{ t: number; id: string }> = ({ t, id }) => {
  const k = KITS.find((x) => x.id === id);
  return (
    <AbsoluteFill style={{ background: k?.ground ?? C.cream }}>
      <Img src={staticFile(`home-film/foot-${id}.webp`)} style={{ position: "absolute", left: 0, bottom: 0, width: 1920, height: FOOT_H }} />
      <World t={t} sway={0.3}>
        <Fly t={t} at={S.foot + 0.05} to={{ y: -352 }} from={{ y: -360 }}><Type size={176} color={k?.ink ?? INK}>Even the footer</Type></Fly>
        <Fly t={t} at={S.foot + 0.15} to={{ y: -158 }} from={{ x: 1500 }}><Type size={176} color={k?.accent} sun={k ? undefined : ALL}>wears your kit.</Type></Fly>
      </World>
    </AbsoluteFill>
  );
};

/* ---------- 8 the footer's logo grid, and the ball becomes the twelve rays ---------- */

const WORDMARK: [string, number][] = [["l", 0], ["u", 55.7], ["m", 186], ["e", 385.5], ["o", 507.6]];
const End: React.FC<{ t: number }> = ({ t }) => {
  const a = S.end, p = (d: number) => out3((t - a - d) / 0.55), { w, h } = SHEET, o = ICON.at, base = 357;
  const thin = { stroke: INK, strokeOpacity: 0.3, strokeWidth: 1.6 };
  return (
    <AbsoluteFill>
      <Grid />
      <svg viewBox={`0 0 ${w} ${h}`} width={w * SHEET.k} height={h * SHEET.k} style={{ position: "absolute", left: 960 - (w * SHEET.k) / 2, top: 540 + SHEET.y - (h * SHEET.k) / 2, overflow: "visible" }}>
        <g fill="none">
          {Array.from({ length: 6 }, (_, i) => { const g = (i * Math.PI) / 6, r = 200 * p(0); return <line key={i} {...thin} x1={o - Math.cos(g) * r} y1={o - Math.sin(g) * r} x2={o + Math.cos(g) * r} y2={o + Math.sin(g) * r} />; })}
          <circle {...thin} cx={o} cy={o} r={ICON.r * p(0.05)} /><circle {...thin} cx={o} cy={o} r={ICON.hole * p(0)} />
          {[140, 420, 500, 1128].map((x, i) => <line key={x} {...thin} x1={x} x2={x} y1={o - o * p(0.1 + i * 0.05)} y2={o + o * p(0.1 + i * 0.05)} />)}
          {[140, 420].map((y) => <line key={y} {...thin} x1={o - o * p(0.1)} x2={o + (w - o) * p(0.1)} y1={y} y2={y} />)}
          {[base, base - 117, base - 158].map((y) => <line key={y} {...thin} x1={420} x2={420 + (w - 420) * p(0.2)} y1={y} y2={y} />)}
          <rect {...thin} strokeOpacity={0.75 * p(0.3)} strokeDasharray="9 9" width={w} height={h} />
        </g>
        {t >= BURST && Array.from({ length: 12 }, (_, i) => {
          const g = (i * Math.PI) / 6, q = spr(t, BURST + (i % 2) * 0.03, "loose"), c = Math.cos(g), s = Math.sin(g), half = 11.6, r0 = ICON.hole * q + half, r1 = mix(30, ICON.r, q) - half;
          return <line key={i} x1={o + c * r0} y1={o + s * r0} x2={o + c * r1} y2={o + s * r1} stroke={hex((c + 1) / 2)} strokeWidth={half * 2 * clamp01(0.4 + q * 0.6)} strokeLinecap="round" />;
        })}
        {t > BURST && WORDMARK.map(([c, x], i) => { const q = spr(t, BURST + 0.06 + i * 0.05, "loose"); return <text key={c} x={500 + x} y={base + (1 - q) * 190} opacity={clamp01(q * 3)} fontSize={220} fill={INK} style={{ fontFamily: DISPLAY, fontWeight: 800 }}>{c}</text>; })}
      </svg>
      <World t={t} sway={0}>
        <Fly t={t} at={a + 1.25} kind="loose" to={{ y: 258 }} from={{ y: 420 }}><span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 800, height: 118, borderRadius: 36, background: C.ember, fontFamily: MONO, fontWeight: 600, fontSize: 56, letterSpacing: "-0.02em", color: INK, whiteSpace: "nowrap" }}>lumeo.technology</span></Fly>
        <Fly t={t} at={a + 1.5} to={{ y: 366 }} from={{ y: 300 }}><Say size={42} color={SOFT}>Go type in it. No sign-up.</Say></Fly>
        <Fly t={t} at={a + 1.75} to={{ y: 470 }} from={{ y: 240 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 24px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 30px 60px -30px rgba(40,25,15,.45), 0 0 0 1px rgba(20,18,17,.07)", whiteSpace: "nowrap" }}>
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.1em", color: INK, background: SUNSET, padding: "8px 16px", borderRadius: 999 }}>$LUMEO CA</span>
            <span style={{ fontFamily: MONO, fontSize: 25, color: INK }}>{CA}</span>
          </span>
        </Fly>
      </World>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SFX: Sound[] = [
  ["boom", HIT, 0.4], ["whoosh", S.type - 0.35, 0.4], ...WORDS.map((w): Sound => ["key", w.at, 0.4]), ["whoosh", PUSH, 0.4],
  ...MARKS.map((m): Sound => ["tick", m.at, 0.5]), ["lock", 13, 0.4], ...KITS.map((_, i): Sound => ["click", kitAt(i), 0.5]),
  ["whoosh", S.wall, 0.45], ...WALL_AT.slice(1).map((at): Sound => ["flip", at, 0.45]), ["scan", S.proof + 0.5, 0.35], ["flip", S.proof + 1, 0.5], ["lock", S.proof + 2.1, 0.4],
  ...FOOT_AT.map((at): Sound => ["click", at, 0.5]), ["whoosh", S.end - 0.45, 0.35], ["boom", BURST, 0.4], ["lock", BURST, 0.35],
];

export const HomeFilm: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <Grid />
      <Audio src={staticFile("audio/lumeo-home-film.wav")} volume={0.76} />
      {SFX.map(([file, at, volume]) => <Sequence key={`${file}${at}`} from={Math.round(at * HOME_FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t > S.type - 0.4 && t < S.checks + 0.62 && <TypeIt t={t} />}
      {t < S.type + 0.1 && <SayIt t={t} />}
      <Open t={t} at={S.checks} until={S.kits}><Checks t={t} /></Open>
      {KITS.map((k, i) => <Open key={k.id} t={t} at={kitAt(i)} until={i < 4 ? kitAt(i + 1) : S.wall}><KitWorld t={t} i={i} /></Open>)}
      {WALL_AT.map((at, i) => <Open key={at} t={t} at={at} until={WALL_AT[i + 1] ?? S.proof}><Wall t={t} i={i} /></Open>)}
      <Open t={t} at={S.proof} until={S.foot}><Proof t={t} /></Open>
      {FOOT_KITS.map((id, i) => <Open key={id} t={t} at={FOOT_AT[i]} until={FOOT_AT[i + 1] ?? S.end}><Foot t={t} id={id} /></Open>)}
      <Open t={t} at={S.end}><End t={t} /></Open>
      <Ball t={t} />
    </AbsoluteFill>
  );
};
