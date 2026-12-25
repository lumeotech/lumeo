import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY } from "./Ad";
import { Coin } from "./RealShared";

/**
 * "Reply with your project's logo": three made-up marks (a B of two Ds, a W of two Vs, an O that calls out) fall into
 * place in marbles, one after another. 15 s at 30 frames a second, 120 beats a minute.
 * Real: every fall, the marble counts, the plain marbles and the color each marble gets come from the site's own engine
 * (src/lib/marbles.ts, the code behind /marbles), baked by scripts/idea-reply-bake.mjs, which checks them against it.
 * As on the page, a marble's color is the spot of the logo it comes to rest on, so nothing is steered.
 * Not from the page: the look, the speed (the first drop starts 62% in; the drops play 1 to 4 times the page's
 * speed) and the floor that opens, for which the same engine simply runs on.
 * Its look is "enamel arcade": thick lacquer in one loud color per logo, chrome pegs, a hard spotlight; the cut is the
 * tray's floor snapping open. Everything but the glossy coin is a flat canvas drawing.
 */
export const REPLY_FRAMES = 450;
/** When each floor lets go (the camera is down in the next tray 15 frames later), and when each logo is complete. */
export const SNAP = [105, 225, 345], REST = [84, 204, 324];
const PITCH = 1240, DOWN = 15;

type Drop = { look: { shape: string }; a: number; n: number; d: number; rest: number; frames: number; colors: string[]; neutral: string; color: string; bars: { x1: number; y1: number; r: number }[]; at: Int16Array };
type View = { s: number; x: number; floor: number }; // pixels in one height of the window, its middle, its floor
type World = { drop: string; lacquer: string; deep: string; ray: string; well: string; lit: string; door: string; ink: string; words: [string, string]; from: View; to: View };
const SIDE: View = { s: 868, x: 1432, floor: 972 }, FULL: View = { s: 942, x: 960, floor: 984 };
const WORLDS: World[] = [
  { drop: "b", lacquer: "#BF1B0C", deep: "#8E0F05", ray: "#A31306", well: "#A81407", lit: "#E33019", door: "#FFD21A", ink: "#1A1206", words: ["Lumeo", "Marble drop"], from: { ...SIDE, s: 820 }, to: SIDE },
  { drop: "w", lacquer: "#1338D6", deep: "#0A1F8F", ray: "#0E2AB0", well: "#0E2CB8", lit: "#2C58FF", door: "#C9210F", ink: "#FFFFFF", words: ["3,718 marbles", "Nobody steers them"], from: { s: 700, x: 960, floor: 1004 }, to: FULL },
  { drop: "o", lacquer: "#FFC800", deep: "#E39A00", ray: "#FFB000", well: "#FF9A0A", lit: "#FFE03A", door: "#1338D6", ink: "#FFFFFF", words: ["Each one takes its color", "from where it lands"], from: { s: 1500, x: 960, floor: 2150 }, to: FULL },
  { drop: "few", lacquer: "#BF1B0C", deep: "#8E0F05", ray: "#A31306", well: "#A81407", lit: "#E33019", door: "#FFD21A", ink: "#1A1206", words: ["Lumeo", "Marble drop"], from: SIDE, to: SIDE },
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const mix = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => { const p = parseInt(a.slice(i, i + 2), 16), q = parseInt(b.slice(i, i + 2), 16); return Math.round(p + (q - p) * k).toString(16).padStart(2, "0"); }).join("");

/** The engine's frame (60 a second) that the film shows at `f`. */
export function clock(w: number, f: number, rest: number): number {
  if (w === 3) return Math.max(0, f - 346) * 3.4;
  if (f >= SNAP[w]) return rest + (f - SNAP[w]) * 4.4;
  if (w === 0) return rest * (0.62 + 0.38 * clamp(f / REST[0]));
  const start = SNAP[w - 1] + 4, u = clamp((f - start) / (REST[w] - start));
  // the third starts close to the pegs, so it starts slower
  return 30 + (rest - 30) * (w === 2 ? u * 0.72 + 0.28 * ease(u) : 1 - (1 - u) ** 1.45);
}
/** How far down the stack of trays the camera is: it falls after the marbles and lands with one small bounce. */
const cameraY = (f: number) => SNAP.reduce((y, at) => { const u = clamp((f - at - 4) / (DOWN - 4)), b = f - at - DOWN; return y + PITCH * u ** 2.3 + (b > 0 && b < 14 ? 26 * Math.sin((b / 14) * Math.PI * 2) * (1 - b / 14) : 0); }, 0);

type Ctx = CanvasRenderingContext2D;
type Pics = { body: HTMLCanvasElement[]; gloss: HTMLCanvasElement; size: number };
const sheet = (size: number) => { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d")!] as const; };

/** Glass marbles painted for one size: a body with a lighter twist inside, which rolls, and the spotlight on top, which does not. */
function paint(colors: string[], r: number): Pics {
  const size = Math.ceil(r * 2 + 3), m = size / 2, disc = (x: Ctx, fill: string | CanvasGradient, R = r) => { x.fillStyle = fill; x.beginPath(); x.arc(m, m, R, 0, Math.PI * 2); x.fill(); };
  const body = colors.map((c) => {
    const [pic, x] = sheet(size);
    disc(x, c);
    // a pale marble needs a shaded side, or its glint does not show
    if (parseInt(c.slice(3, 5), 16) > 200) { const p = x.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.3, m - r * 0.1, m - r * 0.1, r * 1.15); p.addColorStop(0, c); p.addColorStop(1, mix(c, c === "#FFD21A" ? "#C76A00" : "#77706A", 0.42)); disc(x, p); }
    x.save(); x.beginPath(); x.arc(m, m, r * 0.99, 0, 7); x.clip(); x.translate(m, m);
    x.fillStyle = mix(c, "#FFFFFF", 0.42); x.globalAlpha = 0.6; x.beginPath(); x.moveTo(-r, -r * 0.1); x.bezierCurveTo(-r * 0.3, -r * 0.75, r * 0.3, r * 0.6, r, r * 0.05); x.bezierCurveTo(r * 0.35, r * 1.05, -r * 0.35, -r * 0.2, -r, -r * 0.1); x.fill();
    x.restore();
    return pic;
  });
  const [gloss, x] = sheet(size), g = x.createRadialGradient(m + r * 0.22, m + r * 0.28, r * 0.1, m, m, r);
  g.addColorStop(0, "rgba(255,255,255,.3)"); g.addColorStop(0.42, "rgba(255,255,255,0)"); g.addColorStop(0.72, "rgba(0,0,0,.06)"); g.addColorStop(0.9, "rgba(0,0,0,.3)"); g.addColorStop(1, "rgba(0,0,0,.52)");
  disc(x, g);
  x.lineCap = "round"; x.strokeStyle = "rgba(255,255,255,.62)"; x.lineWidth = r * 0.11; x.beginPath(); x.arc(m, m, r * 0.76, Math.PI * 0.08, Math.PI * 0.44); x.stroke();
  x.fillStyle = "#FFFFFF"; x.beginPath(); x.ellipse(m - r * 0.33, m - r * 0.42, r * 0.3, r * 0.19, -0.72, 0, 7); x.fill();
  x.beginPath(); x.arc(m - r * 0.62, m - r * 0.02, r * 0.07, 0, 7); x.fill();
  return { body, gloss, size };
}

const round = (x: Ctx, l: number, t: number, w: number, h: number, r: number | number[], fill: string | CanvasGradient) => { x.fillStyle = fill; x.beginPath(); x.roundRect(l, t, w, h, r); x.fill(); };
const chrome = (x: Ctx, t: number, h: number, warm: string) => { const g = x.createLinearGradient(0, t, 0, t + h); ([[0, "#FFFFFF"], [0.2, "#E9EEF3"], [0.44, "#8D98A4"], [0.5, "#161B22"], [0.6, "#4B5561"], [0.76, mix("#DDE4EA", warm, 0.35)], [0.9, "#FFFFFF"], [1, "#8A949E"]] as const).forEach(([k, c]) => g.addColorStop(k, c)); return g; };
/** A chrome peg, or a bolt: a dark horizon, the room's color coming up from below, one hard glint. */
function peg(x: Ctx, px: number, py: number, r: number, warm: string) {
  x.fillStyle = "rgba(0,0,0,.34)"; x.beginPath(); x.ellipse(px + r * 0.75, py + r * 0.95, r * 1.06, r * 1.06, 0, 0, 7); x.fill();
  x.fillStyle = "#11151B"; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  x.fillStyle = chrome(x, py - r, r * 2, warm); x.beginPath(); x.arc(px, py, r * 0.93, 0, 7); x.fill();
  x.fillStyle = "#FFFFFF"; x.beginPath(); x.ellipse(px - r * 0.36, py - r * 0.46, r * 0.26, r * 0.15, -0.7, 0, 7); x.fill();
}
const type = (x: Ctx, text: string, px: number, py: number, size: number, fill: string, align: CanvasTextAlign = "left") => { x.font = `800 ${size}px ${DISPLAY}`; x.letterSpacing = `${-size * 0.04}px`; x.textAlign = align; x.textBaseline = "alphabetic"; x.fillStyle = fill; x.fillText(text, px, py); };
/** Letters cast in enamel: a hard shadow, a dark side, the face, and a light along the top. */
const sign = (x: Ctx, text: string, px: number, py: number, size: number, face: string, side: string) => {
  type(x, text, px + size * 0.075, py + size * 0.085, size, "rgba(60,4,0,.45)");
  for (let k = 5; k > 0; k--) type(x, text, px + size * 0.007 * k, py + size * 0.008 * k, size, side);
  type(x, text, px, py, size, face);
};

/** One tray in its own color, at the film's frame `f`. */
function drawWorld(x: Ctx, w: number, f: number, drops: Record<string, Drop>, keep: Map<string, Pics>) {
  const W = WORLDS[w], drop = drops[W.drop], { a, n, d, at } = drop, begin = w === 0 ? 0 : SNAP[w - 1] + DOWN;
  const k = ease((f - begin - (w === 0 ? 0 : 3)) / (w === 0 ? 96 : w === 1 ? 62 : 46)), s = W.from.s * (W.to.s / W.from.s) ** k, zoom = (s - W.from.s) / (W.to.s - W.from.s || 1), cx = W.from.x + (W.to.x - W.from.x) * zoom, floor = W.from.floor + (W.to.floor - W.from.floor) * zoom;
  const left = cx - (a * s) / 2, right = left + a * s, X = (v: number) => left + v * s, Y = (v: number) => floor + (v - 1) * s, T = 0.046 * s, H = PITCH, r = (d / 2) * s;
  // the lacquer board
  let g = x.createLinearGradient(0, 0, 500, H); g.addColorStop(0, mix(W.lacquer, W.deep, 0.1)); g.addColorStop(0.5, W.lacquer); g.addColorStop(1, W.deep);
  x.fillStyle = g; x.fillRect(0, 0, 1920, H);
  // painted rays, as on an old pinball cabinet, turning very slowly behind the tray
  const rays = (fill: string) => { x.fillStyle = fill; x.beginPath(); for (let q = 0; q < 22; q += 2) { const p = ((q + f * 0.012) / 22) * Math.PI * 2; x.moveTo(cx, 540); for (const o of [p, p + Math.PI / 11]) x.lineTo(cx + Math.cos(o) * 2400, 540 + Math.sin(o) * 2400); } x.fill(); };
  rays(W.ray);
  // the studio's strip lamps mirrored in the gloss
  for (const [l, wide, alpha] of [[24, 20, 0.5], [54, 6, 0.32], [1874, 12, 0.42]]) round(x, l, 60, wide, 900, 10, `rgba(255,255,255,${alpha})`);
  for (const px of [104, 1816]) for (const py of [84, 1010]) if (px < left - T - 40 || px > right + T + 40) peg(x, px, py, 19, W.lit);
  // the tray: its hard shadow, its thick rim, its back
  x.fillStyle = "rgba(0,0,0,.36)"; x.beginPath(); x.moveTo(left - T + 50, 0); x.lineTo(right + T + 50, 0); x.lineTo(right + T + 50, H); x.lineTo(left - T + 50, H); x.fill();
  x.save(); x.beginPath(); x.rect(left, 0, right - left, H); x.clip();
  x.fillStyle = W.well; x.fillRect(left, 0, right - left, H); rays(mix(W.well, W.deep, 0.45));
  x.fillStyle = "rgba(0,0,0,.26)"; x.fillRect(left, 0, T * 0.62, H);
  if (w === 3) slot(x, X(a / 2), Y(0.47), s * 0.66, W);
  for (const b of drop.bars) peg(x, X(b.x1), Y(b.y1), b.r * s, W.lit);

  // the marbles
  const all = [...drop.colors, drop.neutral], q = Math.max(3, Math.round(r * 8) / 8), key = `${all}|${q}`;
  if (!keep.has(key)) { if (keep.size > 24) keep.clear(); keep.set(key, paint(all, q)); }
  const pics = keep.get(key)!, half = pics.size / 2;
  const now = Math.min(drop.frames - 1.001, Math.max(0, clock(w, f, drop.rest))), frame = Math.floor(now) * n * 2, part = now % 1, place = (k: number) => at[frame + k] + (at[frame + n * 2 + k] - at[frame + k]) * part;
  x.fillStyle = "rgba(0,0,0,.34)"; x.beginPath();
  for (let i = 0; i < n; i++) { if (at[frame + i * 2] === -9999) continue; const u = place(i * 2); const px = X(u / 8000) + r * 0.62, py = Y(place(i * 2 + 1) / 8000) + r * 0.78; if (py < H + r && py > -r) { x.moveTo(px + r, py); x.arc(px, py, r * 0.98, 0, 7); } }
  x.fill();
  const lit = w < 3 && f > REST[w] ? (f - REST[w]) / 15 : 0; // the spotlight runs over the finished logo once
  for (let i = 0; i < n; i++) {
    if (at[frame + i * 2] === -9999) continue; const u = place(i * 2);
    const px = X(u / 8000), py = Y(place(i * 2 + 1) / 8000), c = drop.color.charCodeAt(i) - 66; if (py > H + r || py < -r) continue;
    const roll = (u / 8000 / (d / 2)) + i * 2.4, C = Math.cos(roll), S = Math.sin(roll);
    x.save(); x.transform(C, S, -S, C, px, py); x.drawImage(pics.body[c < 0 ? all.length - 1 : c], -half, -half); x.restore();
    x.drawImage(pics.gloss, px - half, py - half);
    if (lit > 0 && lit < 1 && c >= 0) { const band = 1 - Math.abs(u / 8000 / a * 0.75 + (place(i * 2 + 1) / 8000) * 0.25 - (lit * 1.4 - 0.2)) / 0.07; if (band > 0) { x.fillStyle = `rgba(255,255,255,${Math.min(0.85, band * 1.6)})`; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); } }
  }
  x.restore();

  // the rim: rounded enamel, so the lamps run down it as lines
  for (const l of [left - T, right]) {
    g = x.createLinearGradient(l, 0, l + T, 0); ([[0, W.deep], [0.12, W.lacquer], [0.2, W.lit], [0.72, W.lacquer], [1, W.deep]] as const).forEach(([p, c]) => g.addColorStop(p, c));
    x.fillStyle = g; x.fillRect(l, 0, T, H); x.fillStyle = "rgba(255,255,255,.92)"; x.fillRect(l + T * 0.26, 0, T * 0.13, H); x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(l + T * 0.8, 0, T * 0.06, H);
  }
  // the floor: two leaves on hinges at the walls; they swing as they do in the engine
  const swing = w < 3 && f > SNAP[w] ? Math.min(1, ((f - SNAP[w]) * 4.4) / 26) ** 2 * 1.5 : 0, thick = 0.098 * s, long = (a * s) / 2 + T;
  for (const side of [0, 1]) {
    x.save(); x.translate(side ? right + T : left - T, floor); x.rotate(side ? -swing : swing); if (side) x.translate(-long, 0);
    x.fillStyle = "rgba(0,0,0,.36)"; x.fillRect(26, thick * 0.3, long, thick);
    g = x.createLinearGradient(0, 0, 0, thick); ([[0, mix(W.door, "#FFFFFF", 0.35)], [0.12, W.door], [0.8, W.door], [1, mix(W.door, "#000000", 0.35)]] as const).forEach(([p, c]) => g.addColorStop(p, c));
    round(x, side ? 1.5 : 0, 0, long - 1.5, thick, 7, g); round(x, 10, thick * 0.07, long - 20, thick * 0.07, 4, "rgba(255,255,255,.8)");
    peg(x, side ? long - thick * 0.42 : thick * 0.42, thick * 0.54, thick * 0.2, W.door);
    type(x, W.words[side], long / 2 + (side ? -1 : 1) * thick * 0.25, thick * 0.71, thick * 0.52, W.ink, "center");
    x.restore();
  }
  // the lip the marbles leave through, into the next color
  if (w < 3) { x.fillStyle = "#0B0D11"; x.fillRect(0, H - 60, 1920, 60); x.fillStyle = chrome(x, H - 78, 30, W.lit); x.fillRect(0, H - 78, 1920, 30); }
  if (w > 0) { x.fillStyle = chrome(x, 0, 24, W.lit); x.fillRect(0, 0, 1920, 24); }

  if (w === 0) { sign(x, "Your logo.", 92, 758, 172, "#FFF6E6", "#6E0A02"); sign(x, "2,180 marbles.", 92, 916, 128, "#FFD92E", "#6E0A02"); }
  if (w === 3) { sign(x, "Yours next?", 92, 690, 158, "#FFF6E6", "#6E0A02"); sign(x, "Reply with your logo", 94, 816, 87, "#FFD92E", "#6E0A02"); type(x, "lumeo.technology/marbles", 98, 916, 48, "#FFF6E6"); }
}
/** The empty place in the last tray: a square cut into the lacquer, with a chrome edge. */
function slot(x: Ctx, cx: number, cy: number, z: number, W: World) {
  const l = cx - z / 2, t = cy - z / 2;
  round(x, l - 12, t - 12, z + 24, z + 24, 50, chrome(x, t - 12, z + 24, W.lit)); round(x, l, t, z, z, 40, "#3B0500");
  x.save(); x.beginPath(); x.roundRect(l, t, z, z, 40); x.clip(); round(x, l + 34, t + 40, z, z, 40, "#6E0A02"); x.restore();
  for (const [dx, dy, c] of [[7, 9, "#3B0500"], [0, 0, "#FFF6E6"]] as const) { const q = z * 0.17, e = z * 0.042; x.fillStyle = c; x.beginPath(); x.roundRect(cx + 10 - q + dx, cy + 12 - e + dy, q * 2, e * 2, 8); x.roundRect(cx + 10 - e + dx, cy + 12 - q + dy, e * 2, q * 2, 8); x.fill(); }
}

export const IdeaReplyFilm: React.FC = () => {
  const f = useCurrentFrame(), canvas = useRef<HTMLCanvasElement>(null), keep = useRef(new Map<string, Pics>()), [drops, setDrops] = useState<Record<string, Drop> | null>(null), [wait] = useState(() => delayRender("the drops"));
  useEffect(() => {
    (async () => {
      const file = (n: string) => fetch(staticFile(`idea-reply/${n}`)), all = (await (await file("drops.json")).json()) as Record<string, Drop>;
      await document.fonts.load(`800 100px ${DISPLAY}`);
      await Promise.all(Object.entries(all).map(async ([name, d]) => {
        const at = new Int16Array(await new Response((await file(`${name}.bin`)).body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), two = d.n * 2;
        for (let k = two; k < at.length; k++) at[k] += at[k - two];
        d.at = at;
      }));
      setDrops(all); continueRender(wait);
    })();
  }, [wait]);
  // Each frame is the mean of a few moments inside it, so fast marbles and the falling camera blur as film does.
  useLayoutEffect(() => {
    const x = canvas.current?.getContext("2d", { willReadFrequently: true });
    if (!x || !drops) return;
    const [, m] = MOMENT ?? (MOMENT = (() => { const c = document.createElement("canvas"); c.width = 1920; c.height = 1080; return [c, c.getContext("2d", { willReadFrequently: true })!] as const; })());
    const falls = SNAP.some((s) => f >= s + 3 && f <= s + DOWN), N = 9;
    for (let k = 0; k < N; k++) {
      const t = f + (k / N) * 0.55, y = cameraY(t);
      for (let w = 0; w < 4; w++) { const top = w * PITCH - y; if (top > 1080 || top < -PITCH) continue; m.save(); m.beginPath(); m.rect(0, Math.max(0, top), 1920, PITCH); m.clip(); m.translate(0, Math.round(top)); drawWorld(m, w, t, drops, keep.current); m.restore(); }
      x.globalAlpha = 1 / (k + 1); x.drawImage(m.canvas, 0, 0);
    }
    x.globalAlpha = 1;
  }, [f, drops]);
  const y = cameraY(f + 0.25), end = 3 * PITCH - y;
  return (
    <AbsoluteFill style={{ background: "#BF1B0C", overflow: "hidden" }}>
      <canvas ref={canvas} width={1920} height={1080} style={{ position: "absolute", inset: 0 }} />
      {y < 700 && <Coin x={300} y={318 - y} size={196} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.62 + f * 0.012]} />}
      {end < 800 && <Coin x={280} y={296 + end} size={176} turn={[0.2 + Math.sin(f / 24) * 0.05, -4.9 + f * 0.012]} />}
      <Audio src={staticFile("idea-reply/lumeo-idea-reply.wav")} />
    </AbsoluteFill>
  );
};
let MOMENT: readonly [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;
