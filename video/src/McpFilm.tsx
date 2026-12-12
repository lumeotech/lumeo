import React from "react";
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { Coin, Frame, Label, PixelWipe, SUNSET, SUNSET_STOPS, type From } from "./HubFilm";
import { P } from "./IdlexBadges";
import { DARK_CARD, SHADOW, WHITE_CARD, grad, pop, up } from "./IdlexCollab";
import { Ground, LIGHT } from "./StyleStudy";
import data from "../../brand/x/mcp-fun-fact/calls.json";
import returned from "../../brand/x/mcp-fun-fact/returned-image.png";

/**
 * The MCP fun fact film (12 Dec 2026), the moving version of McpRefuses.tsx in the house frame of the Hub film: an AI
 * asks for an X banner, Lumeo's MCP server refuses it and names the check, and the same sentence passes as a 16:9 post.
 * Both calls and both answers are read from brand/x/mcp-fun-fact/calls.json (real answers of
 * https://lumeo.technology/api/mcp); returned-image.png is a capture of the link the second answer gave. The dashed
 * frame is ours: it marks where an image would be.
 * Music: scripts/mcp-music.mjs (120 BPM, one bar = 60 frames, every cut on a downbeat; the drums stop for the refusal).
 * Render: npx remotion render src/index-mcp-film.tsx McpFilm ../brand/video/lumeo-mcp-refuses.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const MCP_FPS = 30;
const BEAT = 15, BAR = 60;
const BARS = [2, 3, 4, 4, 3];
const STARTS = BARS.map((_, i) => BARS.slice(0, i).reduce((a, b) => a + b, 0) * BAR);
export const MCP_FRAMES = BARS.reduce((a, b) => a + b, 0) * BAR;
const WIPES: From[] = ["tl", "c", "br", "l"];
const INK = P.ink, DIM = "#B3AEA6", RED = "#FF7A66", RED_INK = "#C8321B", LINE = "rgba(244,241,234,.14)";

const [refused, passed] = data.calls;
const sentence = refused.request.params.arguments.text;
const refusal = refused.response.result.content[0].text.split("\n");
const [count, limit] = refusal.find((l) => l.includes("FAIL"))!.match(/(\d+)\/(\d+)/)!.slice(1).map(Number);
const { checks, layout, format } = passed.response.result.structuredContent!;
const passCount = checks.find((c) => c.name === "Text limits")!.detail;
const stamp = `${new Date(refused.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}, ${refused.at.slice(11, 16)} UTC`;

type S = { f: number; g: number };
const plain: React.CSSProperties = { textTransform: "none", letterSpacing: "0.04em" };
const Endpoint = () => <Label color={INK} style={plain}>{data.endpoint}</Label>;
const Check: React.FC<{ t: number; size?: number }> = ({ t, size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.green} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="22" strokeDashoffset={22 * (1 - Math.min(1, t))} /></svg>
);

/* ---------- 00 an AI asks, Lumeo answers no ---------- */

const Open: React.FC<S> = ({ f, g }) => {
  const go = io(f, BEAT, BEAT * 2.5), back = io(f, BEAT * 3, BEAT * 4.5), no = back > 0;
  const card: React.CSSProperties = { position: "absolute", top: 130, width: 500, height: 330, boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 };
  return (
    <Frame f={f} g={g} glow={50} n="00" label="FUN FACT" a="Your AI asks for an image." b="Lumeo can say no." facts={<><Label color={INK}>Lumeo's MCP server</Label><Label>Six brand checks per post</Label></>}>
      <div style={{ ...card, left: 128, ...WHITE_CARD, ...up(f, 0, 40) }}>
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 76, letterSpacing: "-0.04em", color: INK }}>Your AI</span>
        <Label>Claude · ChatGPT</Label>
      </div>
      <div style={{ position: "absolute", left: 628, width: 664, top: 294, height: 3, background: "rgba(20,18,17,.16)" }} />
      <div style={{ position: "absolute", left: 628, width: 664 * go, top: 294, height: 3, background: C.ember, opacity: 1 - back }} />
      <div style={{ position: "absolute", right: 628, width: 664 * back, top: 294, height: 3, background: RED }} />
      <span style={{ position: "absolute", top: 262, left: no ? 1150 - 450 * back : 700 + 450 * go, transform: "translateX(-50%) translateZ(60px)", fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#FFFFFF", background: no ? RED_INK : INK, padding: "12px 24px", borderRadius: 999, whiteSpace: "nowrap", boxShadow: SHADOW, opacity: io(f, BEAT - 8, BEAT) }}>{no ? "no image" : "make_post"}</span>
      <div style={{ ...card, right: 128, ...DARK_CARD, ...up(f, 5, 40) }}>
        <Coin kind="lumeo" size={128} turn={Math.sin(f / 36) * 12} />
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 60, letterSpacing: "-0.04em", color: C.cream, lineHeight: 1 }}>lumeo</span>
      </div>
    </Frame>
  );
};

/* ---------- 01 the request, as it was sent ---------- */

const Request: React.FC<S> = ({ f, g }) => {
  const t = pop(f, 0, 16), args = Object.entries(refused.request.params.arguments);
  const from = [BEAT, BEAT * 5.5, BEAT * 7]; // the sentence types for four beats, then the kit and the format land
  return (
    <Frame f={f} g={g} glow={50} n="01" label="THE CALL" a="One sentence," b="one X banner." facts={<><Endpoint /><Label>A real call to the live server</Label><Label>{stamp}</Label></>}>
      <div style={{ position: "absolute", left: 128, right: 128, top: 60, height: 500, boxSizing: "border-box", ...DARK_CARD, padding: "42px 56px", opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -300}px) rotateX(${(1 - t) * 14}deg)` }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <Label color={DIM} style={{ ...plain, fontSize: 28 }}>{refused.request.method} · <span style={{ color: C.cream }}>{refused.request.params.name}</span></Label>
          <Label color={C.ember} style={{ ...plain, fontSize: 28 }}>your AI → Lumeo</Label>
        </div>
        <div style={{ height: 1.5, background: LINE, margin: "34px 0 36px" }} />
        <div style={{ display: "grid", gridTemplateColumns: "190px 1fr", rowGap: 26, fontFamily: MONO, fontSize: 40, lineHeight: 1.4, color: C.cream }}>
          {args.map(([k, v], i) => {
            const shown = v.slice(0, Math.round(v.length * io(f, from[i], from[i] + (i ? 10 : BEAT * 4))));
            return <React.Fragment key={k}>
              <span style={{ color: DIM, ...up(f, from[i] - 8, 16) }}>{k}</span>
              <span style={{ color: k === "format" ? C.amber : C.cream }}>{shown}<span style={{ opacity: f >= from[i] && (i === args.length - 1 || f < from[i + 1]) && Math.floor(f / 8) % 2 === 0 ? 1 : 0, color: C.ember }}>|</span></span>
            </React.Fragment>;
          })}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 02 the refusal: the sentence counted out, then the answer word for word ---------- */

const CELL_W = 1552 / count;

const Refusal: React.FC<S> = ({ f, g }) => {
  const t = pop(f, 0, 16), n = Math.round(io(f, 6, BEAT * 3) * count), over = n > limit;
  const says = BEAT * 3, typed = Math.round(io(f, says, says + BEAT * 3) * refusal[0].length), fail = pop(f, BEAT * 7, 13), none = pop(f, BEAT * 8, 16);
  return (
    <Frame f={f} g={g} glow={50} n="02" label="THE ANSWER" a={`${count} characters.`} b={`The limit is ${limit}.`} facts={<><Endpoint /><Label>The server's answer, word for word</Label><Label>{stamp}</Label></>}>
      <div style={{ position: "absolute", left: 128, right: 128, top: 10, height: 584, boxSizing: "border-box", ...DARK_CARD, padding: "34px 56px", opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -300}px) rotateX(${(1 - t) * 14}deg)` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <Label color={DIM} style={{ ...plain, fontSize: 28 }}>x-banner headline</Label>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 44, color: over ? RED : C.cream }}>{n}<span style={{ color: DIM }}>/{limit}</span></span>
        </div>
        <div style={{ position: "relative", marginTop: 20, height: 62, display: "flex" }}>
          {[...sentence].map((ch, i) => {
            const on = i < n, bad = i >= limit;
            return <span key={i} style={{ width: CELL_W, height: 62, boxSizing: "border-box", padding: "0 1.5px" }}><span style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", borderRadius: 5, background: on ? (bad ? "rgba(255,122,102,.26)" : "rgba(244,241,234,.12)") : "rgba(244,241,234,.04)", fontFamily: MONO, fontWeight: 500, fontSize: 27, color: bad ? RED : C.cream }}>{on ? ch : ""}</span></span>;
          })}
          <span style={{ position: "absolute", left: CELL_W * limit - 1.5, top: -14, height: 90, width: 3, background: C.amber, transformOrigin: "50% 0", transform: `scaleY(${io(f, 4, 18)})` }} />
        </div>
        <div style={{ height: 1.5, background: LINE, margin: "34px 0 28px" }} />
        <div style={{ display: "flex", gap: 48 }}>
          <div style={{ width: 1010, fontFamily: MONO, fontSize: 30, lineHeight: 1.45, color: C.cream }}>
            <Label color={RED} style={{ ...plain, fontSize: 28, opacity: io(f, says - 10, says) }}>isError: {String(refused.response.result.isError)}</Label>
            <div style={{ marginTop: 12, minHeight: 130 }}>{refusal[0].slice(0, typed)}</div>
            <div style={{ marginTop: 14, color: RED, fontWeight: 500, opacity: Math.min(1, fail * 1.5), transform: `translateX(${(1 - fail) * -40}px)` }}>{refusal[1]}</div>
          </div>
          <div style={{ flex: 1, height: 272, borderRadius: 18, border: "2.5px dashed rgba(244,241,234,.3)", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: DIM, opacity: Math.min(1, none), transform: `scale(${0.92 + none * 0.08})` }}>No image<br />returned</div>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 03 the same sentence as a 16:9 post ---------- */

const Passes: React.FC<S> = ({ f, g }) => {
  const img = pop(f, 2, 15), all = checks.every((c) => c.pass) && checks.length === 6, at = (i: number) => BEAT * 3 + i * BEAT;
  const done = checks.filter((c, i) => c.pass && f >= at(i)).length;
  return (
    <Frame f={f} g={g} glow={40} n="03" label="SAME SENTENCE" a="Asked as a 16:9 post," b={all ? "it passes all six." : ""} facts={<><Endpoint /><Label>{format.width} × {format.height} · {passCount.replace("headline ", "")}</Label><Label>{stamp}</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 10, width: 1000, height: 562, transformStyle: "preserve-3d", opacity: Math.min(1, img * 1.5), transform: `translateZ(${(1 - img) * -400}px) rotateY(${4 + (1 - img) * 26}deg)` }}>
        <Img src={returned} style={{ width: "100%", height: "100%", borderRadius: 22, boxShadow: "0 60px 110px -40px rgba(20,12,8,.6)" }} />
      </div>
      <div style={{ position: "absolute", right: 128, top: 10, width: 616, height: 562, boxSizing: "border-box", ...DARK_CARD, padding: "34px 44px", display: "flex", flexDirection: "column", justifyContent: "space-between", ...up(f, BEAT, 40) }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingBottom: 20, borderBottom: `1.5px solid ${LINE}` }}>
          <Label color={C.amber} style={{ ...plain, fontSize: 28 }}>{format.id}</Label>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 44, color: done === checks.length ? C.green : C.cream }}>{done}<span style={{ color: DIM }}>/{checks.length}</span></span>
        </div>
        {checks.map((c, i) => {
          const s = pop(f, at(i), 14);
          return <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 22, fontFamily: TEXT, fontWeight: 600, fontSize: 38, lineHeight: "46px", color: C.cream, opacity: 0.35 + Math.min(1, s) * 0.65 }}><Check t={c.pass ? s : 0} />{c.name}</div>;
        })}
      </div>
    </Frame>
  );
};

/* ---------- 04 end: the docs address and the CA ---------- */

const End: React.FC<S> = ({ f, g }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} glow={50} n="04" label="LUMEO MCP" a="No passing layout," b="no post." facts={
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>
    }>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={130} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 120, letterSpacing: "-0.05em", color: INK, ...up(f, 10, 50) }}>lumeo<span style={{ color: "#8E887F" }}> / </span><span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>mcp</span></span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.cream, background: INK, padding: "20px 36px", borderRadius: 18, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology/docs#mcp</span>
      </div>
    </Frame>
  );
};

export const McpFilm: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {[Open, Request, Refusal, Passes, End].map((Scene, i) => {
        const start = STARTS[i], end = STARTS[i + 1] ?? MCP_FRAMES;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} /></AbsoluteFill> : null;
      })}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, MCP_FRAMES - 20, MCP_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-mcp.wav")} />
    </AbsoluteFill>
  );
};
