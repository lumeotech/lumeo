import React from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame } from "remotion";
import { FORMATS, type FormatId } from "../../src/lib/formats.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { Coin, Frame, Label, PixelWipe, SUNSET, SUNSET_STOPS, Tick, type From } from "./HubFilm";
import { P } from "./IdlexBadges";
import { DARK_CARD, SHADOW, WHITE_CARD, pop, up } from "./IdlexCollab";
import { Post } from "./RecapMotion";
import { LUMEO } from "./series-data";
import { LIGHT, Ground } from "./StyleStudy";

/**
 * "One post, every channel" (update 48) remade in the house style of the Hub and bio films: the object across the top,
 * a hairline, the numbered chapter and the two-line title bottom left, the facts with their sources bottom right.
 * Every post is laid out live by the site's engine (src/lib/layout.ts) in Lumeo's own kit, so sizes, layouts and check
 * counts are the real ones. Figures as of 12 Dec 2026: 13 formats (src/lib/formats.ts), six checks per post size and
 * four for the logo mark, which has no text (src/lib/layout.ts); "Download all as ZIP" gives every passing format plus
 * receipts.json (src/components/Studio.tsx), so 14 files.
 * Music: scripts/every-channel-music.mjs (120 BPM, one bar = 60 frames, every cut on a downbeat).
 * Render: npx remotion render src/index-every-channel.tsx EveryChannelFilm ../brand/video/lumeo-every-channel-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const EC_FPS = 30;
const BEAT = 15, BAR = 60;
const BARS = [3, 4, 4, 3, 3, 3];
const STARTS = BARS.map((_, i) => BARS.slice(0, i).reduce((a, b) => a + b, 0) * BAR);
export const EC_FRAMES = BARS.reduce((a, b) => a + b, 0) * BAR;
export const EC_STILLS = { open: 120, crop: STARTS[1] + 200, channels: STARTS[2] + 140, checks: STARTS[3] + 150, zip: STARTS[4] + 140, end: STARTS[5] + 140 };
const WIPES: From[] = ["tl", "c", "br", "l", "tl"];
const INK = P.ink, SOFT = "#6F6A63", CARD_MUTED = "#B3AEA6", GREEN = "#3DDC97";

const LINE = "Update 48: one post, every channel";
const fmt = (id: FormatId) => FORMATS.find((f) => f.id === id)!;
// The layout the Studio exports per format: the stack layout when it passes, as in its "All formats" ZIP.
const LAYOUTS = new Map<FormatId, Layout>(FORMATS.map((f) => {
  const ls = planLayouts(LUMEO, f, f.text ? parseAnnouncement(LINE) : null, 3);
  return [f.id, ls.find((l) => l.pass && l.variant === "stack") ?? ls.find((l) => l.pass) ?? ls[0]];
}));
const lay = (id: FormatId) => LAYOUTS.get(id)!;
const score = (id: FormatId) => `${lay(id).checks.filter((c) => c.pass).length}/${lay(id).checks.length}`;
const allPass = FORMATS.every((f) => lay(f.id).pass);

type S = { f: number; g: number };
const typed = (text: string, f: number, at: number, speed = 1) => text.slice(0, Math.max(0, Math.floor((f - at) * speed)));
const shown = (f: number, at: number): React.CSSProperties => { const t = pop(f, at, 16); return { opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -260}px) translateY(${(1 - t) * 40}px)` }; };
const Pass: React.FC<{ id: FormatId; style?: React.CSSProperties }> = ({ id, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "4px 10px", borderRadius: 8, background: "rgba(11,10,10,.82)", fontFamily: MONO, fontWeight: 500, fontSize: 15, color: C.cream, whiteSpace: "nowrap", ...style }}>
    <span style={{ width: 8, height: 8, borderRadius: 2, background: GREEN }} />{score(id)}
  </span>
);
const CardHead: React.FC<{ children: React.ReactNode; right?: React.ReactNode; dark?: boolean }> = ({ children, right, dark = true }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
    <Label color={dark ? CARD_MUTED : SOFT} style={{ fontSize: 17 }}>{children}</Label>{right}
  </div>
);

/* ---------- 00 the post, in Lumeo's own kit ---------- */

const Open: React.FC<S> = ({ f, g }) => {
  const text = typed(LINE, f, BEAT, 1.3);
  return (
    <Frame f={f} g={g} glow={50} n="00" label="ONE BRAND, EVERY VISUAL" a="One post." b="Every channel." facts={<><Label color={INK}>Lumeo's own kit</Label><Label>Lumeo Studio · update 48</Label></>}>
      <div style={{ position: "absolute", left: 250, top: 30, width: 1420, ...DARK_CARD, padding: "28px 32px", display: "flex", gap: 32, ...up(f, 2, 40) }}>
        <div style={{ width: 520, display: "flex", flexDirection: "column", gap: 20 }}>
          <CardHead>Studio · one sentence</CardHead>
          <div style={{ background: "#221F1D", borderRadius: 12, padding: "16px 18px", fontFamily: TEXT, fontSize: 25, color: C.cream, minHeight: 64, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)" }}>
            {text}<span style={{ color: C.ember, opacity: text.length < LINE.length && Math.floor(f / 8) % 2 === 0 ? 1 : 0 }}>|</span>
          </div>
          <CardHead>Kit · locked</CardHead>
          <div style={{ display: "flex", gap: 10 }}>
            {LUMEO.colors.map((c, i) => (
              <div key={c.role} style={{ flex: 1, ...up(f, BEAT * 3 + i * 4, 20) }}>
                <div style={{ height: 52, borderRadius: 10, background: c.value, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.16)" }} />
                <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 14, color: CARD_MUTED }}>{c.value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, ...up(f, BEAT * 5, 20) }}>
            {["Bricolage Grotesque", "Instrument Sans"].map((t) => <span key={t} style={{ padding: "6px 12px", borderRadius: 8, background: "#1E1B19", fontFamily: TEXT, fontWeight: 500, fontSize: 17, color: "#E4DFD7" }}>{t}</span>)}
          </div>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
          <CardHead right={<span style={{ ...up(f, BEAT * 6, 16) }}><Pass id="post-16x9" /></span>}>X post · 1600 × 900</CardHead>
          <div style={{ ...shown(f, BEAT * 3) }}><Post kit={LUMEO} layout={lay("post-16x9")} width={804} radius={14} /></div>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 01 a crop cuts the headline; Lumeo lays the post out again ---------- */

const Crop: React.FC<S> = ({ f, g }) => {
  const PW = 780, PH = PW * 9 / 16, CW = PH * 0.8;
  const crop = io(f, BEAT * 2, BEAT * 3);
  const ig = lay("instagram-portrait");
  return (
    <Frame f={f} g={g} glow={30} n="01" label="NO CROPS" a="A crop cuts the headline." b="Lumeo lays it out again." facts={<><Label color={INK}>Instagram 1080 × 1350 · {score("instagram-portrait")} checks</Label><Label>src/lib/layout.ts</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 40, width: PW + 64, ...DARK_CARD, padding: "26px 32px", display: "flex", flexDirection: "column", gap: 18, ...up(f, 2, 40) }}>
        <CardHead right={<span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.1em", color: "#fff", background: C.ember, padding: "6px 12px", borderRadius: 8, opacity: io(f, BEAT * 3, BEAT * 3 + 8) }}>HEADLINE CUT</span>}>A plain 4:5 crop</CardHead>
        <div style={{ position: "relative", width: PW, height: PH }}>
          <Post kit={LUMEO} layout={lay("post-16x9")} width={PW} radius={12} />
          <svg width={PW} height={PH} style={{ position: "absolute", inset: 0 }}>
            <path d={`M0 0H${PW}V${PH}H0Z M${(PW - CW) / 2} 0V${PH}H${(PW + CW) / 2}V0Z`} fill="#1A1715" fillRule="evenodd" opacity={0.82 * crop} />
            <rect x={(PW - CW) / 2} y={2} width={CW} height={PH - 4} fill="none" stroke={C.ember} strokeWidth={4} strokeDasharray="14 10" opacity={crop} />
          </svg>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1040, top: 20, width: 752, ...WHITE_CARD, padding: "26px 30px", display: "flex", flexDirection: "column", gap: 18, ...shown(f, BEAT * 5) }}>
        <CardHead dark={false} right={<Pass id="instagram-portrait" />}>Lumeo · Instagram 4:5</CardHead>
        <div style={{ display: "flex", gap: 28 }}>
          <Post kit={LUMEO} layout={ig} width={352} radius={12} shadow="0 30px 60px -30px rgba(20,12,8,.5)" />
          <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 6 }}>
            {ig.checks.map((c, i) => (
              <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 12, ...up(f, BEAT * 7 + i * 5, 16) }}>
                <Tick on={c.pass ? io(f, BEAT * 7 + i * 5, BEAT * 7 + i * 5 + 8) : 0} />
                <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: INK }}>{c.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 02 six channels, one frame re-laid for each ---------- */

const TOUR: { id: FormatId; at: number; name: string; note: string }[] = [
  { id: "post-16x9", at: 0, name: "X", note: "The post you wrote" },
  { id: "linkedin-post", at: BEAT * 3, name: "LinkedIn", note: "Feed image" },
  { id: "instagram-portrait", at: BEAT * 5, name: "Instagram", note: "Sides stay inside the 3:4 grid" },
  { id: "farcaster", at: BEAT * 7, name: "Farcaster", note: "3:2, as embeds require" },
  { id: "discord-banner", at: BEAT * 9, name: "Discord", note: "Top kept clear for the server name" },
  { id: "telegram-post", at: BEAT * 11, name: "Telegram", note: "1280 px, kept sharp" },
];
const STAGE = { w: 900, h: 470 };
const fit = (id: FormatId) => {
  const r = fmt(id).width / fmt(id).height;
  return r >= STAGE.w / STAGE.h ? { w: STAGE.w, h: STAGE.w / r } : { w: STAGE.h * r, h: STAGE.h };
};

const Channels: React.FC<S> = ({ f, g }) => {
  let i = 0;
  while (i + 1 < TOUR.length && f >= TOUR[i + 1].at) i++;
  const cur = TOUR[i], prev = TOUR[Math.max(0, i - 1)];
  const p = i === 0 ? 1 : io(f, cur.at, cur.at + 12);
  const a = fit(prev.id), b = fit(cur.id);
  const w = interpolate(p, [0, 1], [a.w, b.w]), h = interpolate(p, [0, 1], [a.h, b.h]);
  const settle = io(f, cur.at + 12, cur.at + 22);
  const one = (id: FormatId, o: number) => { const s = fit(id); return <div style={{ position: "absolute", left: (w - s.w) / 2, top: (h - s.h) / 2, opacity: o }}><Post kit={LUMEO} layout={lay(id)} width={s.w} radius={0} /></div>; };
  const l = lay(cur.id), k = w / l.width, top = fmt(cur.id).safe.top;
  return (
    <Frame f={f} g={g} glow={60} n="02" label="SIX CHANNELS" a="Six channels." b="Six layouts." facts={<><Label color={INK}>Sizes and safe areas per app</Label><Label>src/lib/formats.ts</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 30, width: 560, ...WHITE_CARD, padding: "22px 16px 16px", ...up(f, 2, 40) }}>
        <div style={{ padding: "0 14px 10px" }}><Label style={{ fontSize: 17 }}>One post · six channels</Label></div>
        {TOUR.map((t, j) => (
          <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "11px 14px", borderRadius: 12, background: j === i ? "rgba(255,107,53,.09)" : "transparent" }}>
            <Tick on={j < i || (j === i && settle > 0.5) ? 1 : 0} />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK }}>{t.name}</span>
              {j === i && <span style={{ display: "block", fontFamily: TEXT, fontWeight: 500, fontSize: 17, color: SOFT, marginTop: 2, opacity: settle }}>{t.note}</span>}
            </span>
            <span style={{ fontFamily: MONO, fontSize: 17, color: SOFT }}>{fmt(t.id).width} × {fmt(t.id).height}</span>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 740, top: 20, width: 1052, height: 560, ...DARK_CARD, ...up(f, 6, 40) }}>
        <div style={{ position: "absolute", left: 30, top: 24, right: 30 }}><CardHead right={<span style={{ opacity: settle }}><Pass id={cur.id} /></span>}>{`${cur.name} · ${fmt(cur.id).width} × ${fmt(cur.id).height}`}</CardHead></div>
        <div style={{ position: "absolute", left: 526 - w / 2, top: 305 - h / 2, width: w, height: h, borderRadius: 12, overflow: "hidden", background: LUMEO.colors[0].value, boxShadow: "0 0 0 1px rgba(255,255,255,.1)" }}>
          {p < 1 && one(prev.id, 1 - p)}
          {one(cur.id, p)}
          <svg width={w} height={h} style={{ position: "absolute", inset: 0, opacity: settle }}>
            <rect x={l.safe.x * k} y={l.safe.y * k} width={l.safe.w * k} height={l.safe.h * k} fill="none" stroke={C.amber} strokeWidth={2} strokeDasharray="10 8" opacity={0.8} />
            {cur.id === "discord-banner" && <g><rect width={w} height={h * top} fill="rgba(0,0,0,.6)" /><text x={20} y={h * top / 2 + 9} fill={C.cream} fontFamily={TEXT} fontWeight={600} fontSize={24}>Your server name</text></g>}
            {cur.id === "instagram-portrait" && [0, 1].map((s) => { const side = w * (1 - 1012 / 1080) / 2; return <rect key={s} x={s ? w - side : 0} width={side} height={h} fill="rgba(245,196,81,.28)" />; })}
          </svg>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 03 every size, the same checks ---------- */

const ROWS: [FormatId[], number][] = [
  [["story", "instagram-portrait", "square", "token-logo", "post-16x9", "link-preview"], 196],
  [["linkedin-post", "farcaster", "discord-banner", "telegram-post", "x-banner"], 146],
  [["linkedin-banner", "dex-header"], 98],
];

const Checks: React.FC<S> = ({ f, g }) => {
  let n = 0;
  return (
    <Frame f={f} g={g} glow={45} n="03" label="SAME CHECKS" a="Every size." b="The same six checks." facts={<><Label color={INK}>{FORMATS.length} formats · {allPass ? "all pass" : "checked"}</Label><Label>Logo mark has no text: 4 checks</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 10, width: 1664, height: 590, ...DARK_CARD, padding: "22px 32px", ...up(f, 2, 40) }}>
        <CardHead right={<Label color={C.cream} style={{ fontSize: 17 }}>Logo integrity · Clear space · Color · Contrast · Safe area · Text limits</Label>}>{`${FORMATS.length} formats from one sentence`}</CardHead>
        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 18 }}>
          {ROWS.map(([ids, h]) => (
            <div key={ids[0]} style={{ display: "flex", gap: 16, alignItems: "flex-end", justifyContent: "center" }}>
              {ids.map((id) => {
                const at = 6 + n++ * 4, w = h * fmt(id).width / fmt(id).height;
                return (
                  <div key={id} style={{ position: "relative", ...shown(f, at) }}>
                    <Post kit={LUMEO} layout={lay(id)} width={w} radius={8} />
                    <Pass id={id} style={{ position: "absolute", right: 8, top: 8, fontSize: 13, padding: "3px 8px", opacity: io(f, at + BEAT * 2, at + BEAT * 2 + 8) }} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 04 export all: one ZIP ---------- */

const FILES = [...FORMATS.map((x) => ({ name: `lumeo-${x.id}-${lay(x.id).variant}.png`, size: `${x.width}×${x.height}` })), { name: "receipts.json", size: "SHA-256 per file" }];

const Zip: React.FC<S> = ({ f, g }) => {
  const press = f >= BEAT * 2 && f < BEAT * 2 + 6;
  const bar = io(f, BEAT * 2 + 6, BEAT * 6);
  const done = f >= BEAT * 6;
  return (
    <Frame f={f} g={g} glow={40} n="04" label="EXPORT ALL" a="Export all." b="One ZIP." facts={<><Label color={INK}>{FORMATS.length} PNGs + receipts.json</Label><Label>src/components/Studio.tsx</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 60, width: 640, ...DARK_CARD, padding: "28px 32px", display: "flex", flexDirection: "column", gap: 20, ...up(f, 2, 40) }}>
        <div style={{ display: "flex", gap: 8 }}>
          {["This format", "All formats", "Batch"].map((t) => <span key={t} style={{ padding: "8px 14px", borderRadius: 10, fontFamily: TEXT, fontWeight: 600, fontSize: 19, color: t === "All formats" ? INK : CARD_MUTED, background: t === "All formats" ? C.cream : "#221F1D" }}>{t}</span>)}
        </div>
        <div style={{ borderRadius: 999, background: SUNSET, color: "#fff", fontFamily: TEXT, fontWeight: 600, fontSize: 26, padding: "18px 0", textAlign: "center", transform: `scale(${press ? 0.96 : 1})` }}>Download all as ZIP ({FORMATS.length})</div>
        <div style={{ height: 10, borderRadius: 99, background: "#221F1D", overflow: "hidden" }}><div style={{ width: `${bar * 100}%`, height: "100%", background: SUNSET }} /></div>
        <span style={{ fontFamily: MONO, fontSize: 20, color: done ? GREEN : CARD_MUTED }}>{done ? `Downloaded ${FORMATS.length} images as one ZIP` : bar > 0 ? `Rendering ${FORMATS.length} images…` : "Every format that passes"}</span>
      </div>
      <div style={{ position: "absolute", left: 830, top: 0, width: 962, ...WHITE_CARD, padding: "24px 32px", ...shown(f, BEAT * 5) }}>
        <CardHead dark={false} right={<Label color={INK} style={{ fontSize: 17 }}>{FILES.length} files</Label>}>lumeo-all-formats.zip</CardHead>
        <div style={{ marginTop: 12 }}>
          {FILES.map((x, i) => (
            <div key={x.name} style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 19, lineHeight: "36px", color: INK, borderTop: i ? `1px solid ${P.hair}` : undefined, opacity: io(f, BEAT * 6 + i * 2, BEAT * 6 + i * 2 + 6) }}>
              <span>{x.name}</span><span style={{ color: SOFT }}>{x.size}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- end: lumeo / studio, the URL pill, the CA ---------- */

const End: React.FC<S> = ({ f, g }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} glow={50} n="05" label="LUMEO STUDIO" a="Lock your brand once." b="Post it everywhere." facts={
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>
    }>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={130} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 140, letterSpacing: "-0.05em", color: INK, ...up(f, 10, 50) }}>lumeo <span style={{ color: SOFT }}>/ studio</span></span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.cream, background: INK, padding: "20px 36px", borderRadius: 18, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology/studio</span>
      </div>
    </Frame>
  );
};

/* ---------- the film ---------- */

export const EveryChannelFilm: React.FC = () => {
  const f = useCurrentFrame();
  const scenes = [Open, Crop, Channels, Checks, Zip, End];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((Scene, i) => {
        const start = STARTS[i], end = STARTS[i + 1] ?? EC_FRAMES;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} /></AbsoluteFill> : null;
      })}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, EC_FRAMES - 20, EC_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-every-channel.wav")} />
    </AbsoluteFill>
  );
};
