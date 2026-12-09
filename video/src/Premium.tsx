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
const AppCard: React.FC<{ theme: Theme }> = ({ theme }) => {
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
      {/* taskbar menu */}
      <div style={{ position: "absolute", right: -46, bottom: -96, width: 300, borderRadius: 16, background: t.menu, boxShadow: t.cardShadow, padding: "14px 10px 10px" }}>
        <div style={{ fontFamily: MONO, fontSize: 13, letterSpacing: "0.16em", color: t.muted, padding: "0 12px 8px" }}>TASKS</div>
        {["Studio", "Design", "Check an image"].map((s, i) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 10, background: i === 0 ? t.chipBg : "transparent" }}>
            <Burst size={18} /><span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 18, color: t.ink }}>{s}</span>
          </div>
        ))}
      </div>
    </div>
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
