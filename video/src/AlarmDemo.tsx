import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { alarmMessage, helloMessage, type Alike, type Live } from "../../src/lib/brand-alarm.ts";
import { C, MONO, TEXT, io } from "./Ad";
import spots from "./alarm-demo-spots.json";
import { CA } from "./Demo";
import { Coin, Label, PixelWipe, SUNSET, SUNSET_STOPS, Tick, type From } from "./HubFilm";
import { LumeoDot, P } from "./IdlexBadges";
import { Head, SHADOW, grad, pop, up } from "./IdlexCollab";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";

/**
 * How to turn on Brand alarm, as a demo: the house styling rules (paper with the faint grid, a numbered mono eyebrow,
 * the second line in the sunset, pixel wipes, the CA on the end card) on a layout of its own, held for every scene: the
 * words and the four steps on the left, one window on the right that the camera moves in.
 * The site is the live one (scripts/record-alarm-demo.mjs). The Telegram window is drawn here, and what the bot says in
 * it is the product's own text, from src/lib/brand-alarm.ts; the copycat in the example is made up and says so.
 * 120 BPM, one bar is 60 of `f`, every cut on a downbeat. Music: scripts/hub-music.mjs alarm-demo. 16:9, 60 fps, 38 s.
 */

const BAR = 60, STARTS = [0, 2, 5, 9, 12, 16].map((b) => b * BAR), END = 19 * BAR;
export const ALARM_DEMO_FRAMES = END * 2;
const INK = P.ink, MUTED = "#6F6A63", VIEW = { w: 1180, h: 760 };
const WIN = { x: 744, y: 158, w: 1116, bar: 46 }, K = WIN.w / VIEW.w, BODY = VIEW.h * K;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const ease = (f: number, a: number, b: number) => inOut(clamp01((f - a) / (b - a)));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
type Box = keyof typeof spots;
const mid = (k: Box): [number, number] => [spots[k][0] + spots[k][2] / 2, spots[k][1] + spots[k][3] / 2];

/** Keyframes [at, ...values]: each move takes `len` and ends at its time. */
const track = (f: number, keys: number[][], len = 26) => keys.slice(1).reduce((v, k) => v.map((x, i) => mix(x, k[i + 1], ease(f, k[0] - len, k[0]))), keys[0].slice(1));

/* ---------- the window: pictures of the site, a camera, a pointer ---------- */

type Shot = [at: number, name: string];
const Frame: React.FC<{ address: string; children: React.ReactNode; f: number; still?: boolean }> = ({ address, children, f, still }) => (
  <div style={{ position: "absolute", left: WIN.x, top: WIN.y, width: WIN.w, height: BODY + WIN.bar, borderRadius: 22, overflow: "hidden", background: "#0B0A0A", boxShadow: "0 60px 110px -40px rgba(40,20,8,.6), 0 0 0 1px rgba(20,18,17,.2)", ...(still ? {} : up(f, 0, 44)) }}>
    <div style={{ height: WIN.bar, display: "flex", alignItems: "center", gap: 9, padding: "0 20px", background: "#1B1816" }}>
      {[0, 1, 2].map((i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 99, background: "#3A3532" }} />)}
      <span style={{ flex: 1, textAlign: "center", fontFamily: MONO, fontSize: 19, color: "#CFCAC2", paddingRight: 60 }}>{address}</span>
    </div>
    <div style={{ position: "relative", height: BODY, overflow: "hidden" }}>{children}</div>
  </div>
);

const Site: React.FC<{ f: number; address: string; shots: Shot[]; cam: number[][]; hand: number[][]; clicks: [at: number, on: Box][] }> = ({ f, address, shots, cam, hand, clicks }) => {
  const [cx, cy, z] = track(f, cam, 34), [hx, hy] = track(f, hand);
  // The camera never shows past the picture's edge.
  const half = { w: VIEW.w / 2 / z, h: VIEW.h / 2 / z }, x = Math.min(VIEW.w - half.w, Math.max(half.w, cx)), y = Math.min(VIEW.h - half.h, Math.max(half.h, cy));
  const last = shots.filter(([at]) => f >= at).length - 1;
  const to = (px: number, py: number) => ({ left: ((px - x) * z + VIEW.w / 2) * K, top: ((py - y) * z + VIEW.h / 2) * K });
  const hit = clicks.find(([at]) => f >= at && f < at + 22), press = hit ? Math.sin(clamp01((f - hit[0]) / 9) * Math.PI) : 0;
  return (
    <Frame address={address} f={f}>
      {shots.map(([at, name], i) => (i > last || i < last - 1 ? null : (
        <Img key={name} src={staticFile(`alarm-demo/${name}.webp`)} style={{ position: "absolute", left: 0, top: 0, width: VIEW.w * K, height: BODY, transformOrigin: "0 0", transform: `translate(${(VIEW.w / 2 - x * z) * K}px, ${(VIEW.h / 2 - y * z) * K}px) scale(${z})`, opacity: i && !name.startsWith("find") ? clamp01((f - at) / 5) : 1 }} />
      )))}
      {clicks.map(([at, on]) => {
        const p = clamp01((f - at) / 20), show = clamp01((f - at + 14) / 8) * (1 - clamp01((f - at - 4) / 8)), [bx, by, w, h] = spots[on], pad = 5;
        return (
          <React.Fragment key={at}>
            {show > 0 && <div style={{ position: "absolute", ...to(bx - pad, by - pad), width: (w + pad * 2) * z * K, height: (h + pad * 2) * z * K, boxSizing: "border-box", borderRadius: 15 * z, border: `4px solid ${C.ember}`, opacity: show }} />}
            {p > 0 && p < 1 && <div style={{ position: "absolute", ...to(hx, hy), width: 0, height: 0 }}><div style={{ position: "absolute", left: -70 * p, top: -70 * p, width: 140 * p, height: 140 * p, boxSizing: "border-box", borderRadius: 99, border: `${6 * (1 - p)}px solid ${C.ember}` }} /></div>}
          </React.Fragment>
        );
      })}
      <svg width="50" height="50" viewBox="0 0 24 24" style={{ position: "absolute", ...to(hx, hy), marginLeft: -8, marginTop: -5, transform: `scale(${1 - press * 0.18})`, transformOrigin: "8px 5px", filter: "drop-shadow(0 6px 8px rgba(0,0,0,.55))" }}><path d="M4 2.5l15.5 9-6.8 1.6-3.6 6.2z" fill="#FFFFFF" stroke="#0B0A0A" strokeWidth="1.6" strokeLinejoin="round" /></svg>
    </Frame>
  );
};

/* ---------- Telegram: a group, and what the bot writes in it ---------- */

const LUMEO: Live = { on: "lumeo.technology", looked: [], unread: false };
const COPY: Alike = { token: "0x1234567890123456789012345678901234567890", name: "Lumeo", symbol: "LUMEO", why: ["name", "ticker", "x"], openedAt: null, foundAt: "2026-12-13T12:00:00Z", live: { on: null, looked: ["@lumeotechnology"], unread: false } };
const HELLO = helloMessage("Lumeo"), ALARM = alarmMessage({ token: CA, name: "Lumeo", live: LUMEO }, [COPY]);

const CSS = ".tg b{font-weight:600;color:#fff}.tg code{font-family:inherit;color:#FFB98F}.tg a{color:#7CC4FF;text-decoration:none}.tg b.call{background:#FF6B35;color:#0B0A0A;border-radius:8px;padding:1px 10px 3px;margin-right:4px}";
const Bubble: React.FC<{ html: string; f: number; at: number; time: string }> = ({ html, f, at, time }) => {
  if (f < at) return null;
  const p = pop(f, at, 15);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 16, transform: `translateY(${(1 - p) * 50}px) scale(${0.94 + p * 0.06})`, transformOrigin: "0 100%", opacity: Math.min(1, p * 2) }}>
      <LumeoDot size={58} />
      <div style={{ maxWidth: 900, background: "#241F1C", borderRadius: "22px 22px 22px 6px", padding: "16px 24px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 30, fontFamily: TEXT, fontWeight: 600, fontSize: 23, color: C.ember, marginBottom: 6 }}>Lumeo<span style={{ fontWeight: 400, fontSize: 19, color: "#8F8A83" }}>{time}</span></div>
        <div className="tg" style={{ fontFamily: TEXT, fontSize: 26, lineHeight: 1.36, color: "#DAD5CD", whiteSpace: "pre-wrap" }} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
};
const Chat: React.FC<{ f: number; still?: boolean; children: React.ReactNode }> = ({ f, still, children }) => (
  <Frame address="Telegram" f={f} still={still}>
    <style>{CSS}</style>
    <div style={{ height: 78, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 16, padding: "0 28px", background: "#151210" }}>
      <span style={{ width: 48, height: 48, borderRadius: 99, background: SUNSET, display: "grid", placeItems: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK }}>T</span>
      <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: C.cream }}>Team chat</span>
    </div>
    <div style={{ position: "absolute", inset: "78px 0 0", padding: "30px 28px 0", display: "flex", flexDirection: "column", gap: 24 }}>{children}</div>
  </Frame>
);
/** The call is the point of the message, so it is marked. */
const marked = ALARM.replace("<b>Likely a copycat.</b>", '<b class="call">Likely a copycat.</b>');
const Example: React.FC<{ f: number; at: number }> = ({ f, at }) => <div style={{ position: "absolute", right: 28, top: 22, fontFamily: MONO, fontSize: 19, color: "#B3AEA6", opacity: io(f, at, at + 14) }}>Example: this token is made up</div>;

/** Telegram's own step: which group. */
const GROUPS = ["Team chat", "Community", "Design"];
const Pick: React.FC<{ f: number; at: number; press: number }> = ({ f, at, press }) => {
  const p = pop(f, at, 17), done = clamp01((f - press) / 8);
  return (
    <div style={{ position: "absolute", left: WIN.x, top: WIN.y + WIN.bar, width: WIN.w, height: BODY, borderRadius: "0 0 22px 22px", overflow: "hidden", background: `rgba(11,10,10,${0.72 * Math.min(1, p)})`, display: "grid", placeItems: "center" }}>
      <div style={{ width: 620, background: "#1E1A18", borderRadius: 26, padding: "30px 18px 20px", boxShadow: "0 50px 90px -20px rgba(0,0,0,.8)", opacity: Math.min(1, p * 2), transform: `translateY(${(1 - p) * 70}px)` }}>
        <div style={{ padding: "0 18px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: C.cream }}>Choose a group</span><span style={{ fontFamily: MONO, fontSize: 20, color: "#B3AEA6" }}>Telegram</span></div>
        {GROUPS.map((g, i) => (
          <div key={g} style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 18px", borderRadius: 18, background: i ? undefined : `rgba(255,107,53,${0.2 * done})` }}>
            <span style={{ width: 60, height: 60, borderRadius: 99, background: i ? "#39322E" : SUNSET, display: "grid", placeItems: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: i ? C.cream : INK }}>{g[0]}</span>
            <span style={{ flex: 1, fontFamily: TEXT, fontWeight: 500, fontSize: 30, color: C.cream }}>{g}</span>
            {!i && <Tick on={done} />}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------- the left column: words and the four steps ---------- */

const STEPS = ["Find your page", "Claim it", "Connect a group", "Get told"];
const Words: React.FC<{ f: number; n: string; label: string; a: string; b: string; note: string; step?: number; still?: boolean }> = ({ f, n, label, a, b, note, step = -1, still }) => {
  const t = still ? f + 60 : f;
  return (
    <div style={{ position: "absolute", left: 96, top: 158, width: 610, height: BODY + WIN.bar, display: "flex", flexDirection: "column" }}>
      <div style={up(t, 2)}><Eyebrow n={n} label={label} /></div>
      <div style={{ marginTop: 40 }}><Head f={t} a={a} b={b} g={SUNSET} at={5} size={92} /></div>
      <p style={{ margin: "18px 0 0", fontFamily: TEXT, fontSize: 32, lineHeight: 1.35, color: MUTED, maxWidth: 560, ...up(t, 20, 20) }}>{note}</p>
      <ol style={{ listStyle: "none", margin: "auto 0 0", padding: 0 }}>
        {STEPS.map((s, i) => (
          <li key={s} style={{ display: "flex", alignItems: "center", gap: 22, height: 62, borderTop: "1.5px solid rgba(20,18,17,.14)", fontFamily: TEXT, fontWeight: i === step ? 600 : 400, fontSize: 28, color: i === step ? INK : MUTED }}>
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, width: 30, color: i === step ? "#C2410C" : MUTED }}>{i + 1}</span>
            <span style={{ flex: 1 }}>{s}</span>
            <Tick on={i < step ? 1 : 0} color="#C2410C" />
          </li>
        ))}
      </ol>
    </div>
  );
};

/* ---------- the scenes ---------- */

const URL = "lumeo.technology/hub/robinhood";
const center = [VIEW.w / 2, VIEW.h / 2];
type S = { f: number };

/** Frame 0 is the thumbnail, so everything is already there. */
const Open: React.FC<S> = ({ f }) => (
  <>
    <Words f={f} still n="00" label="BRAND ALARM" a="They copy you." b="You get told." note="Set it up for your token on Robinhood Chain in four steps." />
    <Chat f={f} still><Bubble html={HELLO} f={60} at={0} time="12:00" /><Bubble html={marked} f={60} at={0} time="12:05" /></Chat>
    <div style={{ position: "absolute", left: WIN.x, top: WIN.y + WIN.bar, width: WIN.w, height: 78 }}><Example f={60} at={0} /></div>
  </>
);

const TYPE = 40;
const Find: React.FC<S> = ({ f }) => (
  <>
    <Words f={f} step={0} n="01" label="FIND YOUR PAGE" a="Search for" b="your project." note="Lumeo makes a page for active tokens from public data. Open yours." />
    <Site f={f} address={URL} shots={[[0, "find-0"], ...[1, 2, 3, 4, 5].map((i): Shot => [TYPE + i * 6, `find-${i}`])]}
      cam={[[0, ...center, 1], [44, 760, 200, 1.5], [112, 300, 330, 1.5]]} hand={[[0, 900, 560], [30, ...mid("search")], [128, ...mid("row")]]} clicks={[[32, "search"], [134, "row"]]} />
  </>
);

const Claim: React.FC<S> = ({ f }) => (
  <>
    <Words f={f} step={1} n="02" label="CLAIM IT" a="Prove it's" b="your brand." note="Save the key file, then pick one proof: your website, an X post or your wallet." />
    <Site f={f} address={`${URL}/…`} shots={[[0, "page"], [42, "claim"], [196, "claimed"]]}
      cam={[[0, ...center, 1], [34, 820, 260, 1.45], [78, 840, 240, 1.5], [124, 340, 330, 1.5], [172, 340, 430, 1.5], [226, 420, 200, 1.35]]}
      hand={[[0, 700, 520], [32, ...mid("claim")], [78, ...mid("key")], [122, ...mid("site")], [178, ...mid("check")], [226, 560, 260]]} clicks={[[36, "claim"], [82, "key"], [126, "site"], [184, "check"]]} />
  </>
);

const Connect: React.FC<S> = ({ f }) => (
  <>
    <Words f={f} step={2} n="03" label="CONNECT A GROUP" a="Add the bot" b="to your group." note="It doesn't need to be an admin." />
    <Site f={f} address={`${URL}/…`} shots={[[0, "alarm-off"], [148, "alarm-on"]]} cam={[[0, ...center, 1], [40, 400, 380, 1.5], [160, 430, 360, 1.4]]} hand={[[0, 800, 600], [42, ...mid("connect")], [170, 700, 520]]} clicks={[[48, "connect"]]} />
    {f >= 62 && f < 146 && <Pick f={f} at={62} press={108} />}
  </>
);

const Told: React.FC<S> = ({ f }) => (
  <>
    <Words f={f} step={3} n="04" label="GET TOLD" a="The bot tells" b="your team." note="“Likely a copycat” means it uses your name, but its CA isn't live on the X or website it lists." />
    <Chat f={f}><Bubble html={HELLO} f={f} at={16} time="12:00" /><Bubble html={marked} f={f} at={90} time="12:05" /></Chat>
    <div style={{ position: "absolute", left: WIN.x, top: WIN.y + WIN.bar, width: WIN.w, height: 78 }}><Example f={f} at={90} /></div>
  </>
);

const Last: React.FC<S> = ({ f }) => {
  const c = pop(f, 4, 15);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
        <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={150} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
        <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 132, letterSpacing: "-0.05em", color: INK, ...up(f, 10, 50) }}>lumeo<span style={{ color: "#8E887F" }}> / </span><span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>brand alarm</span></span>
      </div>
      <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 44, color: C.cream, background: INK, padding: "20px 38px", borderRadius: 18, boxShadow: SHADOW, ...up(f, 26, 30) }}>{URL}</span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "10px 26px 10px 10px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)`, ...up(f, 40, 24) }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 22, letterSpacing: "0.12em", color: INK, background: SUNSET, padding: "8px 16px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 25, color: INK }}>{CA}</span>
      </span>
      <div style={up(f, 54, 20)}><Label>Claim your page. Turn on the alarm.</Label></div>
    </AbsoluteFill>
  );
};

/* ---------- the film ---------- */

const SCENES = [Open, Find, Claim, Connect, Told, Last], WIPES: From[] = ["tl", "br", "l", "br", "c"];
const SFX: [file: string, at: number, volume: number][] = [
  ...STARTS.slice(1).map((s): [string, number, number] => ["whoosh", s - 14, 0.3]),
  ["click", STARTS[1] + 32, 0.5], ...[1, 2, 3, 4, 5].map((i): [string, number, number] => ["key", STARTS[1] + TYPE + i * 6, 0.4]), ["click", STARTS[1] + 134, 0.5],
  ...[36, 82, 126, 184].map((t): [string, number, number] => ["click", STARTS[2] + t, 0.5]), ["lock", STARTS[2] + 197, 0.45],
  ["click", STARTS[3] + 48, 0.5], ["flip", STARTS[3] + 62, 0.35], ["click", STARTS[3] + 108, 0.5], ["lock", STARTS[3] + 149, 0.45],
  ["flip", STARTS[4] + 16, 0.45], ["boom", STARTS[4] + 90, 0.35], ["flip", STARTS[4] + 91, 0.5], ["lock", STARTS[5] + 26, 0.35],
];

export const AlarmDemo: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {SCENES.map((Scene, i) => (f >= STARTS[i] && f < (STARTS[i + 1] ?? END) ? <AbsoluteFill key={i}><Scene f={f - STARTS[i]} /></AbsoluteFill> : null))}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} volume={0.85} />
      {SFX.map(([file, at, volume], i) => <Sequence key={i} from={Math.round(at * 2)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
