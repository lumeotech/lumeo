import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { FORMATS, type FormatId } from "../../src/lib/formats.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { Burst, C, DISPLAY, EASE, MONO, TEXT } from "./Ad";
import { Decode, GatherMark, INK, IsoBlock, Label, Pill, PixelGrid, PixelWipe, SOFT, clamp01 } from "./Pixel";
import { Post, starter } from "./RecapMotion";

/**
 * Update 48 (one post, every channel) as motion graphics in the pixel look on warm paper, like the update 42 video.
 * Every post on screen is laid out live by the site's engine (src/lib/layout.ts), so each size is the real Lumeo layout
 * for that format, with its real checks. Four chapters split by pixel wipes: the X post and what a plain crop does to it;
 * one frame re-laid for LinkedIn, Instagram, Farcaster, Discord and Telegram with each app's safe area; every size with
 * its checks, flying into one ZIP; the mark, the URL and the CA.
 * Render: npx remotion render src/index-48p.tsx Update48Pixel ../brand/video/lumeo-update-48-every-channel.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const SHADOW = "0 30px 70px -30px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.08)";
const WIPES = [250, 530, 770];
export const UPDATE_48P_FRAMES = 1000;

const KIT = starter("midnight");
const LINE = "Orbit 2.0 is live: sync is 40% faster";
const fmt = (id: FormatId) => FORMATS.find((f) => f.id === id)!;
// The layout the Studio exports for each format: the stack layout when it passes, as in the "All formats" ZIP.
const LAYOUTS = new Map<FormatId, Layout>(FORMATS.map((f) => {
  const ls = planLayouts(KIT, f, f.text ? parseAnnouncement(LINE) : null, 3);
  return [f.id, ls.find((l) => l.pass && l.variant === "stack") ?? ls.find((l) => l.pass) ?? ls[0]];
}));
const lay = (id: FormatId) => LAYOUTS.get(id)!;
const passed = (id: FormatId) => lay(id).checks.filter((c) => c.pass).length;

const ease = (v: number) => EASE(clamp01(v));
const up = (f: number, at: number, len = 16) => ease((f - at) / len);
const rise = (p: number): React.CSSProperties => ({ opacity: p, transform: `translateY(${(1 - p) * 24}px)` });

/** A small chip for a check result: green dot and "6/6 checks". */
const Checks: React.FC<{ id: FormatId; style?: React.CSSProperties }> = ({ id, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: MONO, fontSize: 16, letterSpacing: "0.08em", color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)", padding: "5px 12px 5px 9px", borderRadius: 999, whiteSpace: "nowrap", ...style }}>
    <span style={{ width: 10, height: 10, borderRadius: 3, background: C.green }} />{passed(id)}/{lay(id).checks.length} checks
  </span>
);

const Tags: React.FC = () => (
  <div style={{ position: "absolute", left: 120, top: 64, display: "flex", gap: 12, alignItems: "center" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 22, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "8px 18px 8px 12px", borderRadius: 12 }}><Burst size={24} />Update 48</span>
    <span style={{ fontFamily: MONO, fontSize: 22, color: SOFT, background: "#F5F2EC", boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "8px 18px", borderRadius: 12 }}>Every channel</span>
  </div>
);

/** Chapter 1: the post for X, a plain 4:5 crop that cuts the headline, and Lumeo's own 4:5 layout. */
const CropOrRelay: React.FC = () => {
  const f = useCurrentFrame();
  const PW = 820, PH = PW * 9 / 16, CW = PH * 0.8;
  const crop = up(f, 112, 18);
  const path = "M 980 500 C 1060 560, 1150 560, 1240 500";
  const dash = 1 - up(f, 150, 24);
  const packet = clamp01((f - 160) / 24);
  const ig = up(f, 172, 22);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 140, top: 250 }}>
        <Post kit={KIT} layout={lay("post-16x9")} width={PW} radius={18} shadow={SHADOW} />
        {crop > 0 && (
          <svg width={PW} height={PH} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <path d={`M0 0H${PW}V${PH}H0Z M${(PW - CW) / 2} 0V${PH}H${(PW + CW) / 2}V0Z`} fill="#F5F2EC" fillRule="evenodd" opacity={0.78 * crop} />
            <rect x={(PW - CW) / 2} y={1} width={CW} height={PH - 2} fill="none" stroke={C.ember} strokeWidth={4} strokeDasharray="14 10" pathLength={1000} strokeDashoffset={(1 - crop) * 1000} />
          </svg>
        )}
      </div>
      <Label x={140 + PW / 2} y={PH + 278} show={1 - crop}>The post · X 16:9</Label>
      <Label x={140 + PW / 2} y={PH + 278} show={crop}>A plain 4:5 crop</Label>
      <div style={{ position: "absolute", left: 140 + (PW - CW) / 2 + 18, top: 250 + PH - 60, ...rise(up(f, 132)) }}>
        <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.14em", color: "#fff", background: C.ember, padding: "7px 14px", borderRadius: 999 }}>HEADLINE CUT</span>
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <path d={path} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="8 10" opacity={0.6 * (1 - dash)} />
        {packet > 0 && packet < 1 && <rect width={14} height={14} rx={3} fill={C.ember} x={-7} y={-7} style={{ offsetPath: `path("${path}")`, offsetDistance: `${packet * 100}%` } as React.CSSProperties} />}
      </svg>
      <div style={{ position: "absolute", left: 1060, top: 300, fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, lineHeight: 1.02, letterSpacing: "-0.05em", whiteSpace: "nowrap", opacity: 1 - up(f, 96, 14), transform: `translateY(${-20 * up(f, 96, 14)}px)` }}>
        <div style={{ color: INK }}>One post,</div>
        <div style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingBottom: 14 }}>every channel.</div>
      </div>
      <div style={{ position: "absolute", left: 1290, top: 200, ...rise(ig) }}>
        <Post kit={KIT} layout={lay("instagram-portrait")} width={440} radius={18} shadow={SHADOW} />
      </div>
      <Label x={1510} y={770} show={ig}>Lumeo · 4:5, laid out again</Label>
      <div style={{ position: "absolute", left: 1290 + 220, top: 812, transform: "translateX(-50%)", ...rise(up(f, 198)) }}><Checks id="instagram-portrait" /></div>
    </AbsoluteFill>
  );
};

/** The channel tour: one frame that re-lays the post for each app, with what that app keeps clear. */
const TOUR: { id: FormatId; at: number; name: string; note: string }[] = [
  { id: "post-16x9", at: 250, name: "X", note: "The post you wrote" },
  { id: "linkedin-post", at: 300, name: "LinkedIn", note: "Feed image" },
  { id: "instagram-portrait", at: 340, name: "Instagram", note: "Grid view shows the middle 3:4" },
  { id: "farcaster", at: 385, name: "Farcaster", note: "3:2, as embeds require" },
  { id: "discord-banner", at: 425, name: "Discord", note: "Server name sits on top" },
  { id: "telegram-post", at: 465, name: "Telegram", note: "1280 px, kept sharp" },
];
const STAGE = { cx: 660, cy: 500, w: 1000, h: 590 };
const fit = (id: FormatId) => {
  const f = fmt(id), r = f.width / f.height;
  return r >= STAGE.w / STAGE.h ? { w: STAGE.w, h: STAGE.w / r } : { w: STAGE.h * r, h: STAGE.h };
};

/** What each app draws over the image, shown on the frame once it has settled. */
const Overlay: React.FC<{ id: FormatId; w: number; h: number; show: number }> = ({ id, w, h, show }) => {
  const f = fmt(id), l = lay(id), k = w / l.width;
  const s = l.safe;
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0, opacity: show }}>
      <rect x={s.x * k} y={s.y * k} width={s.w * k} height={s.h * k} fill="none" stroke="#F4F1EA" strokeWidth={2} strokeDasharray="10 8" opacity={0.7} />
      {id === "discord-banner" && (
        <g>
          <rect x={0} y={0} width={w} height={h * f.safe.top} fill="rgba(0,0,0,.55)" />
          <text x={22} y={h * f.safe.top / 2 + 9} fill="#F4F1EA" fontFamily={TEXT} fontWeight={600} fontSize={26}>Your server name</text>
        </g>
      )}
      {id === "instagram-portrait" && [0, 1].map((i) => {
        const side = w * (1 - 1012 / 1080) / 2;
        return <rect key={i} x={i ? w - side : 0} y={0} width={side} height={h} fill="rgba(245,242,236,.55)" />;
      })}
    </svg>
  );
};

const Tour: React.FC = () => {
  const f = useCurrentFrame();
  let i = 0;
  while (i + 1 < TOUR.length && f >= TOUR[i + 1].at) i++;
  const cur = TOUR[i], prev = TOUR[Math.max(0, i - 1)];
  const p = i === 0 ? 1 : up(f, cur.at, 18);
  const a = fit(prev.id), b = fit(cur.id);
  const w = interpolate(p, [0, 1], [a.w, b.w]), h = interpolate(p, [0, 1], [a.h, b.h]);
  const settle = up(f, cur.at + 20, 12);
  const one = (id: FormatId, o: number) => {
    const s = fit(id);
    return <div style={{ position: "absolute", left: (w - s.w) / 2, top: (h - s.h) / 2, opacity: o }}><Post kit={KIT} layout={lay(id)} width={s.w} radius={0} /></div>;
  };
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: STAGE.cx - w / 2, top: STAGE.cy - h / 2, width: w, height: h, borderRadius: 18, overflow: "hidden", boxShadow: SHADOW, background: "#0D1B2A" }}>
        {p < 1 && one(prev.id, 1 - p)}
        {one(cur.id, p)}
        <Overlay id={cur.id} w={w} h={h} show={settle} />
      </div>
      <Label x={STAGE.cx} y={STAGE.cy + h / 2 + 26} show={settle}>{`${cur.name} · ${fmt(cur.id).width} × ${fmt(cur.id).height}`}</Label>
      {/* the channel list */}
      <div style={{ position: "absolute", left: 1300, top: 190, width: 500, background: "#FFFFFF", borderRadius: 22, boxShadow: SHADOW, padding: "18px 14px 14px", ...rise(up(f, 262, 18)) }}>
        <div style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.2em", color: SOFT, padding: "0 14px 10px" }}>ONE POST · SIX CHANNELS</div>
        {TOUR.map((t, j) => {
          const on = j === i, done = j < i || (j === i && settle > 0.5);
          return (
            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px", borderRadius: 12, background: on ? "rgba(255,107,53,.09)" : "transparent" }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: done ? C.green : "rgba(20,18,17,.15)" }} />
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK }}>{t.name}</span>
                {on && <span style={{ display: "block", fontFamily: TEXT, fontWeight: 500, fontSize: 17, color: SOFT, marginTop: 2, opacity: settle }}>{t.note}</span>}
              </span>
              <span style={{ fontFamily: MONO, fontSize: 16, color: SOFT }}>{fmt(t.id).width}×{fmt(t.id).height}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Chapter 3: every size at once with its checks, then all of them into one ZIP. */
const GRID: { id: FormatId; x: number; y: number; h: number }[] = (() => {
  const rows: [FormatId[], number, number][] = [
    [["story", "instagram-portrait", "square", "post-16x9", "linkedin-post"], 180, 250],
    [["farcaster", "discord-banner", "telegram-post", "x-banner"], 548, 190],
  ];
  return rows.flatMap(([ids, y, h]) => {
    let x = 125;
    return ids.map((id) => { const f = fmt(id), t = { id, x, y, h }; x += h * f.width / f.height + 24; return t; });
  });
})();
// The tiles land on the lid of the ZIP box (its top face centre).
const BOX = { x: 1560, y: 510 };
const SHORT: Partial<Record<FormatId, string>> = { story: "Story", "instagram-portrait": "Instagram", square: "Square", "post-16x9": "X post", "linkedin-post": "LinkedIn", farcaster: "Farcaster", "discord-banner": "Discord", "telegram-post": "Telegram", "x-banner": "X banner" };
const RATIO: Partial<Record<FormatId, string>> = { "instagram-portrait": "4:5", farcaster: "3:2", "x-banner": "3:1" };

const AllSizes: React.FC = () => {
  const f = useCurrentFrame();
  const box = up(f, 640, 18);
  const files = [...FORMATS.map((x) => `midnight-${x.id}-${lay(x.id).variant}.png`), "receipts.json"];
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: box, transform: `translateY(${(1 - box) * 30}px)` }}>
        <IsoBlock id="zip" x={BOX.x} y={540} s={150} w={1.2} d={1.2} h={0.8} glow={up(f, 694, 16)} />
      </svg>
      {GRID.map((t, i) => {
        const fl = fmt(t.id), w = t.h * fl.width / fl.height;
        const inP = up(f, 540 + i * 5, 18);
        const fly = up(f, 664 + i * 3, 22);
        const x = interpolate(fly, [0, 1], [t.x, BOX.x - w / 2]), y = interpolate(fly, [0, 1], [t.y, BOX.y - t.h / 2]);
        return (
          <div key={t.id} style={{ position: "absolute", left: x, top: y, opacity: inP * (1 - clamp01((fly - 0.75) / 0.25)), transform: `translateY(${(1 - inP) * 30}px) scale(${1 - 0.9 * fly})` }}>
            <div style={{ position: "absolute", left: 0, top: -30, fontFamily: MONO, fontSize: 17, color: INK, whiteSpace: "nowrap", opacity: 1 - fly }}>
              {SHORT[t.id]} <span style={{ color: SOFT }}>{RATIO[t.id] ?? fl.size}</span>
            </div>
            <Post kit={KIT} layout={lay(t.id)} width={w} radius={12} shadow={SHADOW} />
            <div style={{ position: "absolute", left: 0, top: t.h + 12, ...rise(up(f, 596 + i * 4, 12)), opacity: up(f, 596 + i * 4, 12) * (1 - fly) }}><Checks id={t.id} /></div>
          </div>
        );
      })}
      <Label x={BOX.x} y={850} show={up(f, 700)}>One ZIP</Label>
      <div style={{ position: "absolute", left: 160, top: 210, width: 760, background: "#FFFFFF", borderRadius: 22, boxShadow: SHADOW, padding: "20px 28px", ...rise(up(f, 700, 18)) }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 16, letterSpacing: "0.2em", color: SOFT, paddingBottom: 10 }}>
          <span>MIDNIGHT-ALL-FORMATS.ZIP</span><span>{files.length} FILES</span>
        </div>
        {files.map((n, j) => (
          <div key={n} style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 19, lineHeight: "30px", color: INK, opacity: up(f, 708 + j * 2, 8) }}>
            <span>{n}</span>{n.endsWith(".png") && <span style={{ color: SOFT }}>{fmt(FORMATS[j].id).width}×{fmt(FORMATS[j].id).height}</span>}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Chapter 4: the mark gathers from particles, then the URL and the CA. */
const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <GatherMark at={780} cx={960} cy={380} size={300} Mark={({ size }) => <Burst size={size} />} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 590, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(up(f, 850, 18)) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#F4F1EA", background: INK, padding: "14px 28px", borderRadius: 14 }}>lumeo.technology/studio</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update48Pixel: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <PixelGrid />
      {f < WIPES[0] && <CropOrRelay />}
      {f >= WIPES[0] && f < WIPES[1] && <Tour />}
      {f >= WIPES[1] && f < WIPES[2] && <AllSizes />}
      {f >= WIPES[2] && <End />}
      {f < WIPES[2] && <Tags />}
      <Decode text="You write one post for X." at={18} out={100} />
      <Decode text="A plain crop to another size cuts the headline." at={112} out={176} />
      <Decode text="Lumeo lays the post out again instead." at={186} out={238} />
      <Decode text="Every channel gets its own layout." at={262} out={380} />
      <Decode text="Inside the space each app keeps clear." at={392} out={512} />
      <Decode text="Every size passes the same brand checks." at={545} out={650} />
      <Decode text="Export all, and you get one ZIP." at={662} out={760} />
      <Decode text="One post, every channel." at={862} out={1100} />
      {WIPES.map((w) => <PixelWipe key={w} at={w} />)}
    </AbsoluteFill>
  );
};
