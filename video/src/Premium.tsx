import React from "react";
import { AbsoluteFill } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT } from "./Ad";

/**
 * Premium still style: calm and editorial. One idea per frame, lots of air, a two-tone headline (muted, then ink),
 * a small mono eyebrow, one floating product card with real UI, and the sunset used sparingly (one word, the mark, a glow).
 * Two themes: "light" (warm paper) and "dark" (Lumeo ink). 1920 x 1080.
 */

type Theme = "light" | "dark";

const T = {
  light: {
    bg: "#F5F2EC", glow: "rgba(255,107,53,.10)", ink: "#141211", muted: "#8C867E", soft: "#6F6A63",
    card: "#FFFFFF", cardLine: "rgba(20,18,17,.07)", cardShadow: "0 50px 120px -40px rgba(40,25,15,.28), 0 0 0 1px rgba(20,18,17,.06)",
    panel: "#F7F5F1", chipBg: "rgba(255,107,53,.09)", chipInk: "#B5481F", menu: "#FFFFFF", menuLine: "rgba(20,18,17,.08)",
  },
  dark: {
    bg: "#0E0C0B", glow: "rgba(224,52,140,.16)", ink: "#F4F1EA", muted: "#7E7871", soft: "#A29D95",
    card: "#171413", cardLine: "rgba(255,255,255,.07)", cardShadow: "0 60px 140px -40px rgba(0,0,0,.9), 0 0 0 1px rgba(255,255,255,.08), 0 50px 140px -70px rgba(255,107,53,.55)",
    panel: "#1E1A18", chipBg: "rgba(255,182,39,.10)", chipInk: "#FFB627", menu: "#221E1C", menuLine: "rgba(255,255,255,.08)",
  },
} as const;

const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const sunset: React.CSSProperties = { backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };

const Eyebrow: React.FC<{ theme: Theme; children: React.ReactNode }> = ({ theme, children }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
    <Burst size={26} />
    <span style={{ fontFamily: MONO, fontSize: 20, letterSpacing: "0.22em", textTransform: "uppercase", color: T[theme].soft }}>{children}</span>
  </div>
);

const Check: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.green} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

/** The app in its own window, a visual being made, and the taskbar menu with the three shortcuts. */
const AppCard: React.FC<{ theme: Theme; menu?: boolean }> = ({ theme, menu = true }) => {
  const t = T[theme];
  return (
    <div style={{ position: "relative", width: 860 }}>
      <div style={{ borderRadius: 24, background: t.card, boxShadow: t.cardShadow, overflow: "hidden" }}>
        {/* title bar */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 22px", borderBottom: `1px solid ${t.cardLine}` }}>
          <Burst size={22} />
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 19, color: t.ink }}>Lumeo</span>
          <span style={{ fontFamily: MONO, fontSize: 16, color: t.muted }}>· Studio</span>
          <span style={{ flex: 1 }} />
          {["—", "▢", "✕"].map((g) => <span key={g} style={{ fontFamily: TEXT, fontSize: 16, color: t.muted, width: 26, textAlign: "center" }}>{g}</span>)}
        </div>
        {/* body */}
        <div style={{ display: "flex", gap: 22, padding: 24 }}>
          <div style={{ flex: 1.25, borderRadius: 16, aspectRatio: "16 / 9", position: "relative", overflow: "hidden", background: "#120F0E" }}>
            <div style={{ position: "absolute", inset: 0, background: `radial-gradient(120% 90% at 20% 0%, rgba(255,107,53,.55), transparent 60%), radial-gradient(110% 90% at 100% 100%, rgba(123,63,228,.55), transparent 60%)` }} />
            <div style={{ position: "absolute", left: 28, top: 26, display: "flex", alignItems: "center", gap: 8 }}>
              <Burst size={18} color="#F4F1EA" /><span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 18, color: "#F4F1EA", letterSpacing: "-0.04em" }}>acme</span>
            </div>
            <div style={{ position: "absolute", left: 28, bottom: 26, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, lineHeight: 1.02, letterSpacing: "-0.035em", color: "#F4F1EA" }}>Weekend update.<br /><span style={{ color: "rgba(244,241,234,.6)" }}>v2 is live.</span></div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontFamily: MONO, fontSize: 14, letterSpacing: "0.16em", color: t.muted }}>BRAND CHECKS</span>
              <span style={{ fontFamily: MONO, fontSize: 15, color: C.green }}>6 / 6</span>
            </div>
            {["Logo", "Clear space", "Colors", "Contrast", "Safe area", "Text"].map((c) => (
              <div key={c} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 10, background: t.panel }}>
                <Check /><span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 17, color: t.ink }}>{c}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {menu && <TaskMenu theme={theme} style={{ position: "absolute", right: -46, bottom: -96 }} />}
    </div>
  );
};

/** The taskbar jump list: Studio, Design, Check an image. */
const TaskMenu: React.FC<{ theme: Theme; scale?: number; style?: React.CSSProperties }> = ({ theme, scale = 1, style }) => {
  const t = T[theme];
  return (
    <div style={{ width: 300 * scale, borderRadius: 16 * scale, background: t.menu, boxShadow: t.cardShadow, padding: `${14 * scale}px ${10 * scale}px ${10 * scale}px`, ...style }}>
      <div style={{ fontFamily: MONO, fontSize: 13 * scale, letterSpacing: "0.16em", color: t.muted, padding: `0 ${12 * scale}px ${8 * scale}px` }}>TASKS</div>
      {["Studio", "Design", "Check an image"].map((s, i) => (
        <div key={s} style={{ display: "flex", alignItems: "center", gap: 12 * scale, padding: `${10 * scale}px ${12 * scale}px`, borderRadius: 10 * scale, background: i === 0 ? t.chipBg : "transparent" }}>
          <Burst size={18 * scale} /><span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 18 * scale, color: t.ink }}>{s}</span>
        </div>
      ))}
    </div>
  );
};

/**
 * Ad cut of the same idea, built to be read at phone size in the X feed: two short lines at ad size (the second in the
 * sunset), three tags, and the app window as the hero, large, tilted back and running off the bottom edge on a warm glow.
 */
export const PremiumAd: React.FC = () => {
  const t = T.light;
  return (
    <AbsoluteFill style={{ background: t.bg, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 70% 92%, rgba(255,107,53,.42), transparent 70%), radial-gradient(38% 50% at 92% 70%, rgba(224,52,140,.30), transparent 70%), radial-gradient(30% 40% at 45% 100%, rgba(255,182,39,.30), transparent 70%)` }} />
      {/* tags */}
      <div style={{ position: "absolute", left: 120, top: 96, display: "flex", gap: 14, alignItems: "center" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: t.ink, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />Desktop app</span>
        {["Chrome", "Edge", "Safari"].map((s) => (
          <span key={s} style={{ fontFamily: MONO, fontSize: 24, color: t.soft, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{s}</span>
        ))}
      </div>
      {/* headline */}
      <div style={{ position: "absolute", left: 112, top: 178, fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: 1.0, letterSpacing: "-0.05em" }}>
        <div style={{ color: t.ink }}>Your brand studio,</div>
        <div style={sunset}>now on your desktop.</div>
      </div>
      {/* hero: the app window, large and tilted back, running off the bottom */}
      <div style={{ position: "absolute", left: 640, top: 600, transform: "perspective(2600px) rotateX(16deg) rotateZ(-2deg)", transformOrigin: "50% 0%" }}>
        <div style={{ transform: "scale(1.42)", transformOrigin: "0 0" }}>
          <AppCard theme="light" menu={false} />
        </div>
      </div>
      <TaskMenu theme="light" scale={1.35} style={{ position: "absolute", right: 70, top: 520, transform: "rotate(2deg)" }} />
      {/* call to action */}
      <div style={{ position: "absolute", left: 120, bottom: 110, display: "flex", flexDirection: "column", gap: 18 }}>
        <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: t.ink }}>Two clicks. Its own window.</span>
        <span style={{ alignSelf: "flex-start", fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#F4F1EA", background: "#141211", padding: "14px 26px", borderRadius: 14 }}>lumeo.technology/studio</span>
      </div>
    </AbsoluteFill>
  );
};

export const PremiumApp: React.FC<{ theme?: Theme }> = ({ theme = "light" }) => {
  const t = T[theme];
  return (
    <AbsoluteFill style={{ background: t.bg }}>
      <AbsoluteFill style={{ background: `radial-gradient(60% 70% at 78% 52%, ${t.glow}, transparent 70%)` }} />
      <AbsoluteFill style={{ padding: "0 120px", flexDirection: "row", alignItems: "center", gap: 70 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 34 }}>
          <Eyebrow theme={theme}>Lumeo · Desktop app</Eyebrow>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, lineHeight: 0.98, letterSpacing: "-0.045em" }}>
            <div style={{ color: t.muted }}>Lumeo is now</div>
            <div style={{ color: t.ink }}>an app on your <span style={sunset}>desktop.</span></div>
          </div>
          <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.4, color: t.soft, maxWidth: 680 }}>
            Install it from the browser in two clicks. It opens in its own window, with Studio, Design and Check a right-click away.
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            {["Chrome", "Edge", "Safari on Mac", "Phone home screen"].map((s) => (
              <span key={s} style={{ fontFamily: MONO, fontSize: 18, color: t.chipInk, background: t.chipBg, padding: "8px 16px", borderRadius: 10 }}>{s}</span>
            ))}
          </div>
        </div>
        <AppCard theme={theme} />
      </AbsoluteFill>
      <div style={{ position: "absolute", right: 120, bottom: 56, fontFamily: MONO, fontSize: 18, color: t.muted }}>lumeo.technology/studio</div>
    </AbsoluteFill>
  );
};
