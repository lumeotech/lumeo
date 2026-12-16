import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { C, MONO, io } from "./Ad";
import { A } from "./HelpFilms";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { film, Said, shadow, type Cue } from "./SceneFilms";
import { At, Coin, type Opening } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Pixel share, step by step (2026-12-16), for the quote of the 5M post: hold 3M, open /pixels, sign in, start drawing,
 * leave the tab open, each hour is counted, claim. The page captures are the live /pixels (cropped so the old
 * "no graphics card" line never shows); the wallet window is drawn plain, no wallet's brand. The claim number is
 * marked as an example; no rate, pool or vault figure. Times in thirtieths, like the other help films.
 */

const OPEN = 62, S1 = OPEN, S2 = S1 + 96, S3 = S2 + 96, S4 = S3 + 124, S5 = S4 + 104, S6 = S5 + 110, S7 = S6 + 104, SAID = S7 + 116, END = SAID + 54;
const STARTS = [S1, S2, S3, S4, S5, S6, S7];
const GUIDE = "rgba(123,63,228,.55)";
const tick = (at: number, v = 0.35): Cue => ["tick", at, v];
const click = (at: number, v = 0.5): Cue => ["click", at, v];
const fade = (f: number, at: number, d = 8) => io(f, at, at + d);
const n = (v: number) => Math.round(v).toLocaleString("en-US");

/** A box with a + on each corner, as in the other help films. */
const Box: React.FC<{ x: number; y: number; w: number; h: number; f: number; at: number; fill?: string; radius?: number; children?: React.ReactNode }> = ({ x, y, w, h, f, at, fill = "transparent", radius = 0, children }) => {
  const p = pop(f, at, 18), plus = (l: number, t: number, k: number) => <span key={k} style={{ position: "absolute", left: l - 14, top: t - 14, width: 28, height: 28, color: GUIDE, fontFamily: MONO, fontSize: 34, lineHeight: "28px", textAlign: "center" }}>+</span>;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: p }}>
      <div style={{ position: "absolute", inset: 0, background: fill, borderRadius: radius, overflow: "hidden", transform: `scale(${0.92 + 0.08 * p})`, boxShadow: fill === "transparent" ? "none" : shadow }}>{children}</div>
      {[plus(0, 0, 0), plus(w, 0, 1), plus(0, h, 2), plus(w, h, 3)]}
    </div>
  );
};
const Small: React.FC<{ size?: number; color?: string; children: React.ReactNode }> = ({ size = 46, color = INK, children }) => <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: size, color, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{children}</span>;
const Mono: React.FC<{ size?: number; color?: string; children: React.ReactNode }> = ({ size = 28, color = C.violet, children }) => <span style={{ fontFamily: MONO, fontSize: size, color, letterSpacing: "0.06em" }}>{children}</span>;

/** The pointer: glides to (x, y) by `at`, presses at `at`. */
const Cursor: React.FC<{ f: number; from: [number, number]; to: [number, number]; at: number }> = ({ f, from, to, at }) => {
  const t = io(f, at - 16, at - 2), x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t, press = f >= at && f < at + 5 ? 0.82 : 1;
  return (
    <svg width={64} height={64} viewBox="0 0 24 24" style={{ position: "absolute", left: x - 8, top: y - 6, transform: `scale(${press})`, transformOrigin: "8px 6px", filter: "drop-shadow(0 8px 10px rgba(0,0,0,.35))" }}>
      <path d="M4 2l15 9-6.5 1.5L16 20l-3 1.5-3.5-7.5L4 18z" fill="#fff" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
};
const Pill: React.FC<{ dark?: boolean; children: React.ReactNode; size?: number }> = ({ dark, children, size = 40 }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "20px 40px", borderRadius: 99, background: dark ? INK : C.cream, color: dark ? C.cream : INK, fontFamily: LIGHT, fontWeight: 600, fontSize: size, whiteSpace: "nowrap", boxShadow: "0 14px 30px -14px rgba(0,0,0,.45)" }}>{children}</span>
);
const Spin: React.FC<{ f: number; color?: string }> = ({ f, color = INK }) => <svg width={34} height={34} viewBox="0 0 24 24" style={{ transform: `rotate(${f * 24}deg)` }}><path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" /></svg>;
const Check: React.FC<{ color?: string; size?: number }> = ({ color = C.green, size = 40 }) => <svg width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill={color} /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/* ---------- every step: its number and name top left, the seven steps as a rail at the bottom ---------- */

const NAMES = ["Hold 3M $LUMEO", "Open /pixels", "Sign in", "Start drawing", "Leave the tab open", "Every hour, it's counted", "Claim"];
const Head: React.FC<{ f: number; i: number; sub?: string }> = ({ f, i, sub }) => {
  const at = STARTS[i];
  return (
    <>
      <At x={110} y={92}>
        <div style={{ opacity: fade(f, at + 2) }}><Mono size={30}>STEP {String(i + 1).padStart(2, "0")} / 07</Mono></div>
        <div style={{ marginTop: 14, opacity: fade(f, at + 4), transform: `translateY(${(1 - fade(f, at + 4, 10)) * 26}px)` }}><Type size={112}>{NAMES[i]}</Type></div>
        {sub && <div style={{ marginTop: 18, opacity: fade(f, at + 12) }}><Small size={40} color={C.muted}>{sub}</Small></div>}
      </At>
      <div style={{ position: "absolute", left: 110, right: 110, bottom: 62, display: "flex", gap: 14 }}>
        {NAMES.map((name, k) => (
          <div key={name} style={{ flex: 1 }}>
            <div style={{ height: 8, borderRadius: 8, background: k < i ? INK : k === i ? ALL : "rgba(20,18,17,.12)" }} />
            <div style={{ marginTop: 14, fontFamily: MONO, fontSize: 20, color: k === i ? INK : C.muted, whiteSpace: "nowrap" }}>{String(k + 1).padStart(2, "0")} {name}</div>
          </div>
        ))}
      </div>
    </>
  );
};

/* ---------- the opening, whole on frame 0: the coin and the promise of the video ---------- */

const OpenHow: Opening = ({ f }) => (
  <AbsoluteFill><Grid />
    <Box x={1400} y={60} w={420} h={420} f={f} at={-40} />
    <Coin f={f - 40} x={1610} y={270} size={230} lean={0.4} loses={false} glow="rgba(60,25,10,.35)" />
    <span style={{ position: "absolute", left: 110, top: 150, padding: "18px 36px", borderRadius: 99, background: `linear-gradient(100deg, ${C.amber}, ${C.ember} 40%, ${C.rose})`, color: "#fff", fontFamily: LIGHT, fontWeight: 600, fontSize: 44, boxShadow: shadow }}>Step by step</span>
    <At x={96} y={470}><Type size={146}>5M $LUMEO is waiting.</Type><Type size={146} sun={ALL}>Here's how to draw.</Type></At>
  </AbsoluteFill>
);

/* ---------- 01: the wallet holds 3M ---------- */

const Hold: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid /><Head f={f} i={0} sub="In the wallet you sign in with." />
    <Box x={1000} y={360} w={760} h={460} f={f} at={S1 + 10} fill={INK} radius={36}>
      <div style={{ padding: "56px 64px", color: C.cream, fontFamily: LIGHT }}>
        <Mono color={C.amber}>YOUR WALLET</Mono>
        <div style={{ marginTop: 30, fontSize: 120, fontWeight: 600, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>{n(io(f, S1 + 18, S1 + 52) * 3_000_000)}</div>
        <div style={{ fontSize: 46, color: "#A49C93", marginTop: 4 }}>$LUMEO</div>
        <div style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 18, opacity: fade(f, S1 + 56) }}><Check /><span style={{ fontSize: 40 }}>Enough to draw</span></div>
      </div>
    </Box>
    <Coin f={f - S1} x={720} y={640} size={150} lean={(f - S1) / 30} loses={false} turns={false} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);

/* ---------- 02: the address typed into a browser ---------- */

const URL = "lumeo.technology/pixels";
const Page: React.FC<{ f: number }> = ({ f }) => {
  const typed = URL.slice(0, Math.max(0, Math.floor((f - S2 - 14) * 1.3))), loaded = fade(f, S2 + 50, 12);
  return (
    <AbsoluteFill><Grid /><Head f={f} i={1} />
      <Box x={330} y={350} w={1260} h={560} f={f} at={S2 + 4} fill={C.ink} radius={28}>
        <div style={{ height: 96, background: "#1C1917", display: "flex", alignItems: "center", gap: 18, padding: "0 30px" }}>
          {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <span key={c} style={{ width: 20, height: 20, borderRadius: 99, background: c }} />)}
          <div style={{ marginLeft: 24, flex: 1, height: 58, borderRadius: 16, background: "#0B0A0A", display: "flex", alignItems: "center", padding: "0 26px", fontFamily: MONO, fontSize: 32, color: C.cream }}>
            {typed}{typed.length < URL.length && <span style={{ color: C.ember }}>|</span>}
          </div>
        </div>
        <div style={{ padding: "70px 80px", opacity: loaded, transform: `translateY(${(1 - loaded) * 30}px)` }}>
          <Type size={104} color={C.cream}>Lend your GPU.</Type><Type size={104} sun={ALL}>Draw for brands.</Type>
          <div style={{ marginTop: 34 }}><Pill>Sign in with your wallet</Pill></div>
        </div>
      </Box>
    </AbsoluteFill>
  );
};

/* ---------- 03: connect, then sign one message ---------- */

const Sign: React.FC<{ f: number }> = ({ f }) => {
  const second = f >= S3 + 58, done = f >= S3 + 96, at = second ? S3 + 58 : S3 + 24;
  return (
    <AbsoluteFill><Grid /><Head f={f} i={2} sub="One message. No transaction, no gas." />
      <At x={110} y={520}><div style={{ opacity: fade(f, S3 + 6) }}>{done ? <Pill dark><Check size={36} /> Signed in · 0x12ab…9f3c</Pill> : <Pill dark>Sign in with your wallet</Pill>}</div></At>
      <Box key={at} x={1060} y={300} w={700} h={560} f={f} at={at} fill={C.cream} radius={32}>
        <div style={{ padding: "48px 54px", fontFamily: LIGHT, color: INK, opacity: done ? 0.35 : 1 }}>
          <Mono>YOUR WALLET</Mono>
          <div style={{ marginTop: 26, fontSize: 56, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{second ? "Sign this message" : "Connect to this site"}</div>
          <div style={{ marginTop: 26, padding: "24px 28px", borderRadius: 18, background: "rgba(20,18,17,.06)", fontFamily: MONO, fontSize: 25, lineHeight: 1.55, color: "#4A4540" }}>
            {second ? <>lumeo.technology wants you<br />to sign in with your account.<br />Nonce: 7f3c…a91e</> : <>lumeo.technology<br />will see your address.</>}
          </div>
          <div style={{ marginTop: 40, display: "flex", gap: 20 }}>
            <span style={{ flex: 1, textAlign: "center", padding: "22px 0", borderRadius: 99, border: "2px solid rgba(20,18,17,.2)", fontSize: 36, fontWeight: 600 }}>Cancel</span>
            <span style={{ flex: 1, textAlign: "center", padding: "22px 0", borderRadius: 99, background: INK, color: C.cream, fontSize: 36, fontWeight: 600 }}>{second ? "Sign" : "Connect"}</span>
          </div>
        </div>
      </Box>
      {!done && <Cursor f={f} from={second ? [1400, 900] : [600, 760]} to={[1590, 770]} at={second ? S3 + 90 : S3 + 52} />}
    </AbsoluteFill>
  );
};

/* ---------- 04: Start drawing, on the live page ---------- */

const Start: React.FC<{ f: number }> = ({ f }) => {
  const on = f >= S4 + 44;
  return (
    <AbsoluteFill><Grid /><Head f={f} i={3} sub={on ? "Your tab starts taking jobs." : undefined} />
      {!on && <Box x={210} y={400} w={1500} h={342} f={f} at={S4 + 4} fill={C.ink} radius={24}><Img src={A("pixels-start.png")} style={{ width: "100%", display: "block" }} /></Box>}
      {on && <Box x={260} y={360} w={1400} h={498} f={f} at={S4 + 44} fill={C.ink} radius={24}><Img src={A("pixels-on-top.png")} style={{ width: "100%", display: "block" }} /></Box>}
      {!on && <Cursor f={f} from={[900, 900]} to={[347, 597]} at={S4 + 34} />}
    </AbsoluteFill>
  );
};

/* ---------- 05: a group asks the bot, the tab draws it ---------- */

const ASKS: [string, string, string, string][] = [["/scene", "Scene, square", "scene.jpg", "center"], ["/wall", "Desktop wallpaper", "backup-wall.png", "center"], ["/wall phone", "Phone wallpaper", "phone.jpg", "center 30%"]];
const Leave: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid /><Head f={f} i={4} sub="Groups ask the Lumeo bot on Telegram. Your tab draws it." />
    {ASKS.map(([cmd, job, src, pos], k) => {
      const at = S5 + 14 + k * 24;
      return (
        <React.Fragment key={cmd}>
          <div style={{ position: "absolute", left: 160, top: 430 + k * 150, opacity: fade(f, at), transform: `translateX(${(1 - fade(f, at, 10)) * -40}px)` }}>
            <span style={{ display: "inline-block", padding: "22px 34px", borderRadius: "30px 30px 30px 8px", background: C.cream, boxShadow: "0 14px 30px -16px rgba(0,0,0,.4)", fontFamily: MONO, fontSize: 38, color: INK }}>{cmd}</span>
          </div>
          <div style={{ position: "absolute", left: 640, top: 452 + k * 150, width: 520, borderTop: `3px dashed ${GUIDE}`, opacity: fade(f, at + 6) * 0.8 }} />
          <div style={{ position: "absolute", left: 700, top: 400 + k * 150, opacity: fade(f, at + 8) }}><Mono size={24} color={C.muted}>{job.toUpperCase()}</Mono></div>
          <Box x={1220} y={392 + k * 150} w={130} h={130} f={f} at={at + 14} fill={C.ink} radius={14}><Img src={A(src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos }} /></Box>
          <div style={{ position: "absolute", left: 1390, top: 438 + k * 150, opacity: fade(f, at + 18), display: "flex", alignItems: "center", gap: 14 }}><Check size={34} /><Small size={34} color={C.muted}>Sent back to the group</Small></div>
        </React.Fragment>
      );
    })}
  </AbsoluteFill>
);

/* ---------- 06: each hour that ends is counted an hour later ---------- */

const Hour: React.FC<{ f: number }> = ({ f }) => {
  const t = io(f, S6 + 10, S6 + 56), shown = f >= S6 + 58;
  return (
    <AbsoluteFill><Grid /><Head f={f} i={5} sub="What you drew in an hour is paid an hour after it ends." />
      <div style={{ position: "absolute", left: 160, top: 470, width: 760 }}>
        <div style={{ position: "relative", marginTop: 60, height: 18, borderRadius: 18, background: "rgba(20,18,17,.1)" }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${t * 100}%`, borderRadius: 18, background: ALL }} />
          {Array.from({ length: 9 }, (_, k) => <span key={k} style={{ position: "absolute", left: `${4 + k * 5}%`, top: -40, width: 26, height: 26, borderRadius: 6, background: INK, opacity: fade(f, S6 + 12 + k * 3, 4) }} />)}
        </div>
        <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 30, color: C.muted }}><span>20:00</span><span>21:00</span><span>22:00</span></div>
        <div style={{ marginTop: 34, display: "flex", justifyContent: "space-between", opacity: fade(f, S6 + 30) }}><Small size={34} color={C.muted}>Drawn this hour</Small><Small size={34}>{t >= 1 ? "Counted" : "Counting…"}</Small></div>
      </div>
      <Box x={1060} y={400} w={700} h={360} f={f} at={S6 + 58} fill={C.ink} radius={32}>
        <div style={{ padding: "52px 56px", color: C.cream, fontFamily: LIGHT }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><Small size={34} color="#A49C93">Yours to claim from drawing</Small><Mono size={22} color={C.amber}>EXAMPLE</Mono></div>
          <div style={{ marginTop: 26, fontSize: 104, fontWeight: 700, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>{shown ? n(io(f, S6 + 62, S6 + 90) * 1240) : 0} <span style={{ fontSize: 44, color: "#A49C93", fontWeight: 500 }}>$LUMEO</span></div>
          <div style={{ marginTop: 26 }}><Pill>Claim</Pill></div>
        </div>
      </Box>
    </AbsoluteFill>
  );
};

/* ---------- 07: claim, confirm in the wallet, the $LUMEO arrives ---------- */

const Claim: React.FC<{ f: number }> = ({ f }) => {
  const pressed = f >= S7 + 26, confirmed = f >= S7 + 70;
  return (
    <AbsoluteFill><Grid /><Head f={f} i={6} sub="On Robinhood Chain. Keep a little ETH for gas." />
      <Box x={110} y={420} w={760} h={380} f={f} at={S7 + 4} fill={C.ink} radius={32}>
        <div style={{ padding: "52px 56px", color: C.cream, fontFamily: LIGHT }}>
          <Small size={34} color="#A49C93">Yours to claim from drawing</Small>
          <div style={{ marginTop: 22, fontSize: 104, fontWeight: 700, letterSpacing: "-0.04em" }}>{confirmed ? 0 : "1,240"} <span style={{ fontSize: 44, color: "#A49C93", fontWeight: 500 }}>$LUMEO</span></div>
          <div style={{ marginTop: 26 }}>{pressed && !confirmed ? <Pill><Spin f={f} /> Check your wallet</Pill> : <Pill>Claim</Pill>}</div>
          {confirmed && <div style={{ marginTop: 22, display: "flex", alignItems: "center", gap: 14, opacity: fade(f, S7 + 72) }}><Check size={32} /><span style={{ fontSize: 30 }}>Claim sent. It arrives in this wallet.</span></div>}
        </div>
      </Box>
      {pressed && !confirmed && (
        <Box x={1060} y={330} w={700} h={520} f={f} at={S7 + 30} fill={C.cream} radius={32}>
          <div style={{ padding: "48px 54px", fontFamily: LIGHT, color: INK }}>
            <Mono>YOUR WALLET · ROBINHOOD CHAIN</Mono>
            <div style={{ marginTop: 26, fontSize: 56, fontWeight: 600, letterSpacing: "-0.03em" }}>Confirm the claim</div>
            <div style={{ marginTop: 26, padding: "24px 28px", borderRadius: 18, background: "rgba(20,18,17,.06)", fontFamily: MONO, fontSize: 26, lineHeight: 1.6, color: "#4A4540" }}>Claim · 1,240 $LUMEO<br />Gas · paid in ETH</div>
            <div style={{ marginTop: 40, display: "flex", gap: 20 }}>
              <span style={{ flex: 1, textAlign: "center", padding: "22px 0", borderRadius: 99, border: "2px solid rgba(20,18,17,.2)", fontSize: 36, fontWeight: 600 }}>Reject</span>
              <span style={{ flex: 1, textAlign: "center", padding: "22px 0", borderRadius: 99, background: INK, color: C.cream, fontSize: 36, fontWeight: 600 }}>Confirm</span>
            </div>
          </div>
        </Box>
      )}
      {confirmed && (
        <Box x={1060} y={400} w={700} h={330} f={f} at={S7 + 74} fill={INK} radius={32}>
          <div style={{ padding: "52px 56px", color: C.cream, fontFamily: LIGHT }}>
            <Mono color={C.amber}>YOUR WALLET</Mono>
            <div style={{ marginTop: 26, fontSize: 96, fontWeight: 700, letterSpacing: "-0.04em", color: C.green }}>+1,240</div>
            <div style={{ fontSize: 44, color: "#A49C93" }}>$LUMEO</div>
          </div>
        </Box>
      )}
      {!pressed && <Cursor f={f} from={[900, 950]} to={[230, 712]} at={S7 + 26} />}
      {pressed && !confirmed && <Cursor f={f} from={[1300, 950]} to={[1590, 760]} at={S7 + 64} />}
    </AbsoluteFill>
  );
};

const Steps: React.FC<{ f: number }> = ({ f }) => (f < S2 ? <Hold f={f} /> : f < S3 ? <Page f={f} /> : f < S4 ? <Sign f={f} /> : f < S5 ? <Start f={f} /> : f < S6 ? <Leave f={f} /> : f < S7 ? <Hour f={f} /> : f < SAID ? <Claim f={f} /> : <Said f={f - SAID} src="shader:silk:56" a="Hold 3M. Draw." b="Claim your $LUMEO." />);

const PixelHowTo = film(END, [OPEN, S2, S3, S4, S5, S6, S7, SAID], [
  tick(S1 + 12), ["boom", S1 + 56, 0.35], ...Array.from({ length: 6 }, (_, k) => tick(S2 + 16 + k * 5, 0.2)), tick(S2 + 50), click(S3 + 52), click(S3 + 90), ["boom", S3 + 96, 0.3],
  click(S4 + 34), tick(S4 + 44), ...ASKS.map((_, k) => tick(S5 + 14 + k * 24)), tick(S6 + 56), ["boom", S6 + 60, 0.3], click(S7 + 26), click(S7 + 64), ["boom", S7 + 74, 0.4],
], ({ f }) => <OpenHow f={f + 40} />, Steps);

export const HOWTO = { PixelHowTo };
