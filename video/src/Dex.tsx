import React from "react";
import { AbsoluteFill } from "remotion";
import { Burst, C, DISPLAY, MONO, sunsetText } from "./Ad";
import { Card, Stage } from "./Teaser";
import { KITS, Visual, plan } from "./Visual";

/**
 * Images for the DexScreener paid token profile (Enhanced Token Info): a square icon (1:1) and a header (3:1).
 * No CA, no figures, no promises. Stills only; frame 0 is the image.
 */

/** Soft sunset glow, static (the video Backdrop animates from frame 0). */
const Glow: React.FC<{ from?: "top" | "left" }> = ({ from = "top" }) => {
  const mask = from === "top"
    ? "radial-gradient(70% 110% at 50% 0%, #000 0%, rgba(0,0,0,.7) 25%, rgba(0,0,0,.35) 50%, rgba(0,0,0,.1) 75%, transparent 100%)"
    : "radial-gradient(60% 120% at 22% 50%, #000 0%, rgba(0,0,0,.6) 30%, rgba(0,0,0,.25) 60%, transparent 100%)";
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: 0.6, backgroundImage: `linear-gradient(90deg, ${C.ember}, ${C.rose} 50%, ${C.violet})`, WebkitMaskImage: mask, maskImage: mask }} />
      <AbsoluteFill style={{ backgroundImage: "radial-gradient(rgba(244,241,234,.07) 1.5px, transparent 1.5px)", backgroundSize: "22px 22px", WebkitMaskImage: "radial-gradient(80% 80% at 50% 50%, #000 30%, transparent 100%)", maskImage: "radial-gradient(80% 80% at 50% 50%, #000 30%, transparent 100%)" }} />
    </AbsoluteFill>
  );
};

/** Icon, ink: the gradient mark on near-black, sized to survive a round crop at 32 px. */
export const DexIcon: React.FC = () => (
  <AbsoluteFill style={{ background: "#0A0A0A", alignItems: "center", justifyContent: "center" }}>
    <AbsoluteFill style={{ background: "radial-gradient(55% 55% at 50% 50%, rgba(255,107,53,.18), transparent 70%)" }} />
    <Burst size={820} />
  </AbsoluteFill>
);

/** Icon, sunset: the cream mark on the brand gradient, as the X profile picture. */
export const DexIconSunset: React.FC = () => (
  <AbsoluteFill style={{ backgroundImage: `linear-gradient(135deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`, alignItems: "center", justifyContent: "center" }}>
    <Burst size={820} color={C.cream} />
  </AbsoluteFill>
);

const CARDS = [
  { k: KITS.lumeo, f: "post-16x9" as const, line: "One brand. Every visual.", x: -170, y: 12, z: -140, ry: 20, w: 330 },
  { k: KITS.orbit, f: "square" as const, line: "Orbit 2.0 is live: sync is 40% faster", x: 60, y: -8, z: 0, ry: 8, w: 250 },
  { k: KITS.nova, f: "story" as const, line: "Season two starts today", x: 250, y: 4, z: -60, ry: -6, w: 160 },
];

/** Header, 1500×500: the mark and ticker on the left, real engine visuals on the right. */
export const DexHeader: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Glow from="left" />
    <div style={{ position: "absolute", left: 96, top: 0, bottom: 0, width: 780, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
        <Burst size={116} />
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 124, letterSpacing: "-0.045em", lineHeight: 1, ...sunsetText(0) }}>$LUMEO</span>
      </div>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 42, letterSpacing: "-0.03em", color: C.cream, lineHeight: 1.12 }}>
        The token of Lumeo,<br />the AI brand-visual studio.
      </div>
      <div style={{ display: "flex", gap: 14, marginTop: 6 }}>
        {["Robinhood Chain", "One brand kit. Every visual."].map((t, i) => (
          <span key={t} style={{ fontFamily: MONO, fontSize: 22, padding: "10px 20px", borderRadius: 999, color: i === 0 ? "#fff" : C.cream, background: i === 0 ? "linear-gradient(135deg,#ffb627,#ff6b35 45%,#e0348c)" : "rgba(20,18,17,.85)", boxShadow: i === 0 ? "none" : "0 0 0 1px rgba(255,255,255,.14)" }}>{t}</span>
        ))}
      </div>
    </div>
    <div style={{ position: "absolute", right: 20, top: 0, bottom: 0, width: 600 }}>
      <Stage perspective={1500} origin="50% 50%">
        {CARDS.map((c, i) => (
          <Card key={i} x={c.x} y={c.y} z={c.z} ry={c.ry} w={c.w} glow={i === 1}>
            <Visual layout={plan(c.k, c.f, c.line, undefined, 3 + i)} kit={c.k} seed={3 + i} />
          </Card>
        ))}
      </Stage>
    </div>
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, backgroundImage: `linear-gradient(90deg, ${C.amber}, ${C.ember}, ${C.rose}, ${C.violet})`, opacity: 0.9 }} />
  </AbsoluteFill>
);
