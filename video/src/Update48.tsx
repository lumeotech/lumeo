import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT } from "./Ad";
import { ListCard } from "./AdFrame";

/**
 * X still for update 48 (formats beyond X) in the light ad look. Every tile is a real PNG from one Studio export
 * ("All formats", then "Download all as ZIP"), the same post re-laid for each size. Files in public/u48/.
 */

const INK = "#141211";
const SOFT = "#6F6A63";
const SHADOW = "0 30px 70px -30px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.08)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;

type Tile = { file: string; label: string; size: string; ratio: number };
const ROW1: Tile[] = [
  { file: "story", label: "Story", size: "9:16", ratio: 1080 / 1920 },
  { file: "instagram-portrait", label: "Instagram", size: "4:5", ratio: 1080 / 1350 },
  { file: "square", label: "Square", size: "1:1", ratio: 1 },
  { file: "post-16x9", label: "X post", size: "16:9", ratio: 1600 / 900 },
  { file: "linkedin-post", label: "LinkedIn", size: "1200×627", ratio: 1200 / 627 },
];
const ROW2: Tile[] = [
  { file: "farcaster", label: "Farcaster", size: "3:2", ratio: 1200 / 800 },
  { file: "discord-banner", label: "Discord", size: "960×540", ratio: 960 / 540 },
  { file: "telegram-post", label: "Telegram", size: "1280×720", ratio: 1280 / 720 },
];

const Row: React.FC<{ tiles: Tile[]; h: number; top: number }> = ({ tiles, h, top }) => (
  <div style={{ position: "absolute", left: 120, top, display: "flex", gap: 24, alignItems: "flex-end" }}>
    {tiles.map((t) => (
      <div key={t.file} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontFamily: MONO, fontSize: 21, color: INK, whiteSpace: "nowrap" }}>
          {t.label} <span style={{ color: SOFT }}>{t.size}</span>
        </span>
        <Img src={staticFile(`u48/${t.file}.png`)} style={{ display: "block", width: Math.round(h * t.ratio), height: h, borderRadius: 12, boxShadow: SHADOW }} />
      </div>
    ))}
  </div>
);

export const Update48: React.FC = () => (
  <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
    <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 70% 92%, rgba(255,107,53,.36), transparent 70%), radial-gradient(38% 50% at 92% 70%, rgba(224,52,140,.26), transparent 70%), radial-gradient(30% 40% at 45% 100%, rgba(255,182,39,.26), transparent 70%)` }} />
    {/* tags */}
    <div style={{ position: "absolute", left: 120, top: 70, display: "flex", gap: 14, alignItems: "center" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />Studio</span>
      {["6 channels", "6 brand checks", "One ZIP"].map((s) => <span key={s} style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{s}</span>)}
    </div>
    {/* headline */}
    <div style={{ position: "absolute", left: 112, top: 140, fontFamily: DISPLAY, fontWeight: 800, fontSize: 128, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap" }}>
      <div style={{ color: INK }}>One post,</div>
      <div style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingBottom: 16 }}>every channel.</div>
    </div>
    {/* call to action, beside the headline */}
    <div style={{ position: "absolute", right: 120, top: 250, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 16 }}>
      <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: INK }}>Re-laid for each size, never cropped.</span>
      <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 26, color: "#F4F1EA", background: INK, padding: "13px 24px", borderRadius: 14 }}>lumeo.technology/studio</span>
    </div>
    {/* the exports */}
    <Row tiles={ROW1} h={262} top={432} />
    <Row tiles={ROW2} h={206} top={762} />
    <div style={{ position: "absolute", right: 120, top: 800, transform: "rotate(2deg)" }}>
      <ListCard title="EXPORT ALL · ONE ZIP" items={["13 sizes", "Every size checked", "receipts.json"]} scale={1.3} />
    </div>
  </AbsoluteFill>
);
