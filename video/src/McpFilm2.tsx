import React from "react";
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from "remotion";
import { STARTER_KITS } from "../../src/lib/starter-kits.ts";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { Coin, Label, PixelWipe, SUNSET, SUNSET_STOPS, type From } from "./HubFilm";
import { Frame } from "./HubFilm2";
import { P } from "./IdlexBadges";
import { DARK_CARD, SHADOW, grad, pop, up } from "./IdlexCollab";
import { Ground, LIGHT } from "./StyleStudy";
import data from "../../brand/x/mcp-fun-fact/v2/calls.json";
import candy from "../../brand/x/mcp-fun-fact/v2/candy.png";
import forest from "../../brand/x/mcp-fun-fact/v2/forest.png";
import lime from "../../brand/x/mcp-fun-fact/v2/lime.png";
import midnight from "../../brand/x/mcp-fun-fact/v2/midnight.png";
import mono from "../../brand/x/mcp-fun-fact/v2/mono.png";
import neon from "../../brand/x/mcp-fun-fact/v2/neon.png";
import ocean from "../../brand/x/mcp-fun-fact/v2/ocean.png";
import paper from "../../brand/x/mcp-fun-fact/v2/paper.png";
import signal from "../../brand/x/mcp-fun-fact/v2/signal.png";
import sunset from "../../brand/x/mcp-fun-fact/v2/sunset.png";
import midnightMark from "../../public/kits/midnight.svg";

/**
 * The MCP fun fact film, second version (13 Dec 2026), in the Hub v2 film's composition (its Frame: title and facts on
 * top, a hairline, the object large below and off the edge; the same wipes and end card) with scenes of its own.
 * Every call, word and picture of a post comes from brand/x/mcp-fun-fact/v2, written by scripts/mcp-calls.mjs: the raw
 * make_post answers and captures of the image links they returned. The caption names the live address only when the calls
 * went to it. The marquee of the open and the tiles that show the request are drawn for the film.
 * Music: scripts/mcp-music.mjs 18 (120 BPM, one bar = 60 frames; the drums stop for the refusal).
 * Render: npx remotion render src/index-mcp-film-2.tsx McpFilm2 ../brand/video/lumeo-mcp-refuses-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const MCP2_FPS = 30;
const BEAT = 15, BAR = 60;
const BARS = [2, 3, 4, 3, 3, 3];
const STARTS = BARS.map((_, i) => BARS.slice(0, i).reduce((a, b) => a + b, 0) * BAR);
export const MCP2_FRAMES = BARS.reduce((a, b) => a + b, 0) * BAR;
const WIPES: From[] = ["tl", "c", "l", "br", "tl"];
const INK = P.ink, DIM = "#B3AEA6", RED = "#FF7A66", HOT = C.ember;

const PICTURES: Record<string, string> = { midnight, paper, neon, forest, signal, sunset, ocean, mono, candy, lime };
const { refused, passed } = data;
const ask = refused.request.params.arguments, kit = STARTER_KITS.find((k) => k.id === ask.kit)!, [GROUND, ACCENT, WORDS, EXTRA] = kit.colors;
const answer = refused.response.result.content[0].text.split("\n");
const [count, limit] = answer.find((l) => l.includes("FAIL"))!.match(/(\d+)\/(\d+)/)!.slice(1).map(Number);
const first = passed.find((c) => c.request.params.arguments.kit === ask.kit)!, { checks, format } = first.response.result.structuredContent;
const allPass = passed.every((c) => c.response.result.structuredContent.checks.length === 6 && c.response.result.structuredContent.checks.every((x) => x.pass));
if (!allPass || !refused.response.result.isError) throw new Error("calls.json does not hold what the film says");

const stamp = `${new Date(refused.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}, ${refused.at.slice(11, 16)} UTC`;
const plain: React.CSSProperties = { textTransform: "none", letterSpacing: "0.04em" };
const Source = () => <Label color={INK} style={plain}>{data.endpoint.startsWith("https://lumeo.technology/") ? data.endpoint : `${refused.request.params.name} · Lumeo's MCP server`}</Label>;

type S = { f: number; g: number };

/* ---------- 00 the fun fact: a marquee of the ask, and the answer across the middle ---------- */

const Row: React.FC<{ word: string; top: number; h: number; x: number; color: string; bg?: string }> = ({ word, top, h, x, color, bg }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top, height: h, overflow: "hidden", background: bg }}>
    <div style={{ position: "absolute", left: 0, top: 0, whiteSpace: "nowrap", fontFamily: LIGHT, fontWeight: 600, fontSize: h * 0.98, lineHeight: `${h * 0.97}px`, letterSpacing: "-0.055em", color, transform: `translateX(${x}px)` }}>{Array(8).fill(word).join(" ")}</div>
  </div>
);

const Open: React.FC<S> = ({ f, g }) => {
  const h = 237, no = io(f, BEAT * 2, BEAT * 3), c = pop(f, BEAT * 2, 13);
  return (
    <Frame f={f} g={g} n="00" label="FUN FACT" a="Your AI asks for an image." b="Lumeo can say no." facts={<><Label color={INK}>Lumeo's MCP server</Label><Label>Six brand checks per post</Label></>}>
      <div style={{ position: "absolute", inset: 0, opacity: io(f, 0, 10) }}>
        <Row word="MAKE ME A POST" top={0} h={h} x={-260 - f * 5} color={INK} />
        <Row word="MAKE ME A POST" top={h} h={h} x={-1300 + f * 5} color="rgba(20,18,17,.16)" />
        <Row word="MAKE ME A POST" top={2 * h} h={h} x={-760 - f * 5} color={INK} />
      </div>
      <div style={{ position: "absolute", inset: 0, clipPath: `inset(${h}px ${(1 - no) * 100}% ${708 - 2 * h}px 0)` }}><Row word="NO." top={h} h={h} x={-120 - f * 3} color="#FFFFFF" bg={SUNSET} /></div>
      <div style={{ position: "absolute", left: 960 - 190, top: h * 1.5 - 190, opacity: Math.min(1, c * 2), transform: `scale(${0.4 + c * 0.6})`, filter: "drop-shadow(0 30px 34px rgba(20,12,8,.45))" }}><Coin kind="lumeo" size={380} turn={(1 - c) * -220 + Math.sin(f / 24) * 14} /></div>
    </Frame>
  );
};

/* ---------- 01 the request: what the AI sends, one tile per field ---------- */

const Tile: React.FC<{ f: number; at: number; x: number; y: number; w: number; h: number; bg: string; k: string; ink: string; children: React.ReactNode }> = ({ f, at, x, y, w, h, bg, k, ink, children }) => {
  const t = pop(f, at, 15);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box", borderRadius: 26, overflow: "hidden", background: bg, boxShadow: "0 40px 80px -40px rgba(40,25,15,.55)", opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 110}px)` }}>
      {children}
      <span style={{ position: "absolute", left: 34, top: 28, fontFamily: MONO, fontWeight: 600, fontSize: 26, color: ink }}>{k}</span>
    </div>
  );
};

const Request: React.FC<S> = ({ f, g }) => {
  const said = ask.text.slice(0, Math.round(ask.text.length * io(f, BEAT, BEAT * 5))), big: React.CSSProperties = { position: "absolute", left: 34, bottom: 24, fontFamily: LIGHT, fontWeight: 600, fontSize: 66, lineHeight: 1, letterSpacing: "-0.04em" };
  return (
    <Frame f={f} g={g} n="01" label="THE CALL" a="One sentence," b="one X banner." facts={<><Source /><Label>What the AI sent</Label><Label>{stamp}</Label></>}>
      <Tile f={f} at={0} x={128} y={40} w={1000} h={720} bg={GROUND} k="text" ink={ACCENT}>
        <div style={{ position: "absolute", left: 34, right: 30, top: 92, fontFamily: LIGHT, fontWeight: 600, fontSize: 112, lineHeight: 1.02, letterSpacing: "-0.045em", color: WORDS }}>{said}<span style={{ color: ACCENT, opacity: f < BEAT * 6 && Math.floor(f / 8) % 2 === 0 ? 1 : 0 }}>|</span></div>
      </Tile>
      <Tile f={f} at={BEAT} x={1156} y={40} w={636} h={300} bg={ACCENT} k="kit" ink={GROUND}>
        <div style={{ position: "absolute", right: -34, top: -10, width: 320, height: 320, borderRadius: 999, background: GROUND, display: "flex", alignItems: "center", justifyContent: "center" }}><Img src={midnightMark} style={{ width: 190 }} /></div>
        <span style={{ ...big, color: GROUND }}>{ask.kit}</span>
      </Tile>
      <Tile f={f} at={BEAT * 2} x={1156} y={368} w={304} h={300} bg={EXTRA} k="look" ink="#FFFFFF">
        <svg width={304} height={300} style={{ position: "absolute", inset: 0 }}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M${150 + i * 62} 0h31L${-90 + i * 62 + 121} 300h-31Z`} transform="translate(60 0)" fill={GROUND} opacity={0.22} />)}</svg>
        <span style={{ ...big, color: "#FFFFFF" }}>{ask.look}</span>
      </Tile>
      <Tile f={f} at={BEAT * 3} x={1488} y={368} w={304} h={300} bg={HOT} k="format" ink={INK}>
        <div style={{ position: "absolute", left: 34, right: 34, top: 102, height: 78, borderRadius: 8, border: `5px solid ${INK}`, boxSizing: "border-box" }} />
        <span style={{ ...big, fontSize: 52, color: INK }}>{ask.format}</span>
      </Tile>
    </Frame>
  );
};

/* ---------- 02 the refusal: the sentence counted out, then the answer word for word ---------- */

const CELL = 1664 / count;

const Refusal: React.FC<S> = ({ f, g }) => {
  const n = Math.round(io(f, 6, BEAT * 3) * count), over = n > limit, says = BEAT * 3, typed = Math.round(io(f, says, says + BEAT * 3) * answer[0].length), fail = pop(f, BEAT * 7, 13), t = pop(f, BEAT, 15), b = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} n="02" label="THE ANSWER" a={`${count} characters.`} b={`The limit is ${limit}.`} facts={<><Source /><Label>The answer, word for word</Label><Label>{stamp}</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 36, width: 1664, height: 92, display: "flex" }}>
        {[...ask.text].map((ch, i) => {
          const on = i < n, bad = i >= limit;
          return <span key={i} style={{ width: CELL, boxSizing: "border-box", padding: "0 1.5px" }}><span style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", borderRadius: 5, background: on ? (bad ? HOT : INK) : "rgba(20,18,17,.08)", fontFamily: MONO, fontWeight: 600, fontSize: 30, color: bad ? INK : C.cream }}>{on ? ch : ""}</span></span>;
        })}
      </div>
      <div style={{ position: "absolute", left: 128, top: 156, width: 1096, height: 600, boxSizing: "border-box", ...DARK_CARD, borderRadius: 26, padding: "40px 48px", fontFamily: MONO, fontSize: 41, lineHeight: 1.42, color: C.cream, opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 110}px)` }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}><span style={{ color: DIM }}>{refused.request.params.name}</span><span style={{ color: RED, opacity: io(f, says - 8, says) }}>isError: {String(refused.response.result.isError)}</span></div>
        <div style={{ marginTop: 22, minHeight: 234 }}>{answer[0].slice(0, typed)}</div>
        <div style={{ marginTop: 34, color: RED, fontWeight: 600, whiteSpace: "nowrap", fontSize: 35, opacity: Math.min(1, fail * 1.5), transform: `translateX(${(1 - fail) * -50}px)` }}>{answer[1]}</div>
      </div>
      <div style={{ position: "absolute", left: 1252, top: 156, width: 540, height: 600, borderRadius: 26, overflow: "hidden", background: over ? HOT : INK, boxShadow: "0 40px 80px -40px rgba(40,25,15,.55)", opacity: Math.min(1, b * 1.6), transform: `translateY(${(1 - b) * 110}px)` }}>
        <div style={{ position: "absolute", left: 30, top: 10, fontFamily: LIGHT, fontWeight: 600, fontSize: 400, lineHeight: 1, letterSpacing: "-0.07em", color: over ? INK : C.cream }}>{n}</div>
        <div style={{ position: "absolute", left: 40, right: 40, top: 412, height: 6, background: over ? INK : C.cream }} />
        <div style={{ position: "absolute", left: 40, top: 436, fontFamily: LIGHT, fontWeight: 600, fontSize: 72, lineHeight: 1, letterSpacing: "-0.045em", color: over ? INK : C.cream }}>of {limit} allowed</div>
      </div>
    </Frame>
  );
};

/* ---------- 03 the same sentence as a 16:9 post: the returned picture and its six checks ---------- */

const Post: React.FC<{ id: string; w: number; style?: React.CSSProperties }> = ({ id, w, style }) => (
  <Img src={PICTURES[id]} style={{ display: "block", width: w, height: (w * 9) / 16, borderRadius: Math.min(24, w * 0.02 + 6), boxShadow: "0 40px 80px -34px rgba(40,25,15,.55), 0 0 0 1px rgba(20,18,17,.08)", ...style }} />
);

const Passes: React.FC<S> = ({ f, g }) => {
  const img = pop(f, 2, 15), t = pop(f, BEAT, 15), at = (i: number) => BEAT * 2 + i * BEAT, done = checks.filter((c, i) => c.pass && f >= at(i)).length;
  return (
    <Frame f={f} g={g} n="03" label="SAME SENTENCE" a="Asked as a 16:9 post," b="it passes all six." facts={<><Source /><Label>The image it returned, {format.width} × {format.height}</Label><Label>{stamp}</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 40, perspective: 2000, opacity: Math.min(1, img * 1.5) }}><Post id={ask.kit} w={1124} style={{ transform: `translateY(${(1 - img) * 140}px) rotateX(${(1 - img) * 22}deg)` }} /></div>
      <div style={{ position: "absolute", left: 1280, top: 40, width: 512, height: 632, boxSizing: "border-box", borderRadius: 24, background: ACCENT, color: GROUND, padding: "26px 38px 30px", display: "flex", flexDirection: "column", justifyContent: "space-between", boxShadow: "0 40px 80px -40px rgba(40,25,15,.55)", opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 110}px)` }}>
        <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 168, lineHeight: 0.95, letterSpacing: "-0.06em" }}>{done}/{checks.length}</div>
        <div style={{ height: 5, background: GROUND }} />
        {checks.map((c, i) => {
          const s = pop(f, at(i), 14);
          return <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: TEXT, fontWeight: 600, fontSize: 38, lineHeight: "46px", opacity: 0.35 + Math.min(1, s) * 0.65 }}><svg width="36" height="36" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke={GROUND} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" strokeDashoffset={24 * (1 - Math.min(1, c.pass ? s : 0))} /></svg>{c.name}</div>;
        })}
      </div>
    </Frame>
  );
};

/* ---------- 04 one sentence in every ready-made kit ---------- */

const NAMES = passed.map((c) => c.request.params.arguments.kit);
const WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][NAMES.length];

const Kits: React.FC<S> = ({ f, g }) => {
  const w = 560, gap = 26, h = (w * 9) / 16, rows = [NAMES.slice(0, 5), NAMES.slice(5)], lap = 5 * (w + gap);
  return (
    <Frame f={f} g={g} n="04" label="READY-MADE KITS" a="One sentence," b={`${WORD} kits, ${WORD} passes.`} facts={<><Source /><Label>{NAMES.length} real answers, 6/6 each</Label><Label>{stamp}</Label></>}>
      {rows.map((row, r) => {
        const x = r ? -lap - 60 + f * 5.7 : -60 - f * 5.7;
        return (
          <div key={r} style={{ position: "absolute", left: x, top: 34 + r * (h + gap), display: "flex", gap }}>
            {[...row, ...row, ...row].map((id, i) => {
              const t = pop(f, 1 + (i % 5) * 4 + r * 3, 15);
              return <div key={i} style={{ opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 120}px) scale(${0.88 + t * 0.12})` }}><Post id={id} w={w} /></div>;
            })}
          </div>
        );
      })}
    </Frame>
  );
};

/* ---------- 05 end: the Hub film's end card ---------- */

const End: React.FC<S> = ({ f, g }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} n="05" label="LUMEO MCP" a="No passing layout," b="no post." facts={
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 48, paddingBottom: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={168} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 160, letterSpacing: "-0.05em", lineHeight: 1.1, color: INK, ...up(f, 10, 50) }}>lumeo<span style={{ color: "#8E887F" }}> / </span><span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>mcp</span></span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 44, color: C.cream, background: INK, padding: "24px 42px", borderRadius: 20, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology/docs#mcp</span>
      </div>
    </Frame>
  );
};

export const McpFilm2: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {[Open, Request, Refusal, Passes, Kits, End].map((Scene, i) => {
        const start = STARTS[i], end = STARTS[i + 1] ?? MCP2_FRAMES;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} /></AbsoluteFill> : null;
      })}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, MCP2_FRAMES - 20, MCP2_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-mcp-18.wav")} />
    </AbsoluteFill>
  );
};
