import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile } from "remotion";
import LayoutSvg from "@/components/LayoutSvg";
import { seedDesigns } from "@/lib/community-seed";
import { exampleSentence, templateLayout } from "@/lib/my-templates";
import { C, MONO, io } from "./Ad";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { pop, up } from "./IdlexCollab";
import { colorsOf, film, Head, Pointer, Said, shadow, Stand, starter, type Cue } from "./SceneFilms";
import { At, Coin, type Opening } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Five short videos for the holder updates: Pixel share, Brand watch, Taste, the Telegram commands and points. The
 * pictures, wallpapers and intro in them were drawn by the site's own code in a browser and sent back by the bot (a
 * local test with a stand-in Telegram); the page shots are the real pages. Times in thirtieths.
 */
export const A = (n: string) => staticFile(`help-films/${n}`);
export const Shot: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => <Img src={A(src)} style={{ display: "block", width: "100%", borderRadius: 26, boxShadow: shadow, ...style }} />;
export const Chip: React.FC<{ f: number; at: number; x: number; y: number; dark?: boolean; children: React.ReactNode }> = ({ f, at, x, y, dark, children }) => (
  <span style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${pop(f, at, 11)})`, background: dark ? INK : "#FFFFFF", color: dark ? C.cream : INK, borderRadius: 99, padding: "20px 40px", boxShadow: "0 24px 44px -16px rgba(60,25,10,.55)", fontFamily: LIGHT, fontWeight: 600, fontSize: 46, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{children}</span>
);

/* ---------- a Telegram group, drawn plainly ---------- */

export type Msg = { at: number; who?: string; text?: React.ReactNode; img?: string; ratio?: number; video?: string; file?: string };
export const BOT = "Lumeo bot";
const Bubble: React.FC<{ f: number; m: Msg }> = ({ f, m }) => {
  const mine = m.who !== BOT, media = m.img || m.video;
  return (
    <div style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", ...up(f, m.at, 30) }}>
      <div style={{ maxWidth: media ? 560 : 640, background: mine ? "#E2F7CB" : "#FFFFFF", borderRadius: 26, padding: media ? 8 : "16px 24px", boxShadow: "0 3px 0 rgba(0,0,0,.08)", fontFamily: LIGHT, fontSize: 30, lineHeight: 1.32, color: INK }}>
        {!mine && <b style={{ display: "block", color: "#2A8BD6", fontSize: 26, fontWeight: 600, padding: media ? "8px 16px 6px" : 0 }}>{BOT}</b>}
        {m.img && <Img src={A(m.img)} style={{ display: "block", width: 544, aspectRatio: m.ratio ?? 1, objectFit: "cover", borderRadius: 20 }} />}
        {m.video && <div style={{ width: 544, aspectRatio: 16 / 9, borderRadius: 20, overflow: "hidden" }}><Sequence from={m.at * 2} layout="none"><OffthreadVideo src={A(m.video)} muted style={{ width: "100%" }} /></Sequence></div>}
        {m.file && <div style={{ display: "flex", gap: 18, alignItems: "center", padding: "10px 16px 4px" }}><i style={{ width: 62, height: 62, borderRadius: 99, background: "#3DA5F4", flex: "none" }} /><span style={{ fontSize: 27 }}><b style={{ fontWeight: 600 }}>{m.file}</b><br /><span style={{ color: "#7C8894" }}>JPEG, full size</span></span></div>}
        {m.text && <div style={{ padding: media ? "8px 16px 6px" : 0 }}>{m.text}</div>}
      </div>
    </div>
  );
};
/** The group, newest at the bottom; earlier messages slide up as new ones arrive. */
export const Chat: React.FC<{ f: number; msgs: Msg[]; w?: number; h?: number }> = ({ f, msgs, w = 820, h = 760 }) => (
  <div style={{ width: w, height: h, borderRadius: 40, overflow: "hidden", background: "#9EC48A", boxShadow: shadow, display: "flex", flexDirection: "column" }}>
    <div style={{ height: 96, flex: "none", background: "#FFFFFF", display: "flex", alignItems: "center", gap: 20, padding: "0 30px", fontFamily: LIGHT }}>
      <i style={{ width: 58, height: 58, borderRadius: 99, background: `linear-gradient(135deg, ${C.amber}, ${C.rose})` }} />
      <span style={{ fontSize: 30, fontWeight: 600, color: INK, lineHeight: 1.2 }}>Orbit holders<br /><span style={{ fontSize: 24, fontWeight: 400, color: "#7C8894" }}>1,204 members</span></span>
    </div>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 16, padding: "24px 26px", overflow: "hidden", backgroundImage: "radial-gradient(rgba(255,255,255,.18) 2px, transparent 2px)", backgroundSize: "34px 34px" }}>
      {msgs.filter((m) => f >= m.at - 2).map((m, i) => <Bubble key={i} f={f} m={m} />)}
    </div>
  </div>
);

/* ---------- the openings: an LED wall, hazard tape, a weigh-in, a group chat, a notebook ---------- */

const OpenPixels: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#0A0F2E", overflow: "hidden" }}>
    {[...Array(12 * 21)].map((_, i) => {
      const x = i % 21, y = Math.floor(i / 21), lit = (x * 7 + y * 13) % 11 === 0, wave = Math.sin(f / 9 + x * 0.6 + y * 0.4);
      return <i key={i} style={{ position: "absolute", left: x * 92 + 6, top: y * 92 + 4, width: 80, height: 80, borderRadius: 10, background: lit ? [C.amber, C.ember, C.rose, C.violet][(x + y) % 4] : "#151C46", opacity: lit ? 0.55 + 0.45 * wave : 1 }} />;
    })}
    <div style={{ position: "absolute", left: 70, top: 120, padding: "18px 44px 30px 30px", background: "#0A0F2E", borderRadius: 34 }}><Type size={176} color={C.cream}>Your GPU sits idle.</Type><Type size={176} color={C.amber}>Brands need pictures.</Type></div>
    <Coin f={f} x={1640} y={860} size={210} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);

const Tape: React.FC<{ top: number; turn: number }> = ({ top, turn }) => <div style={{ position: "absolute", left: -200, right: -200, top, height: 96, transform: `rotate(${turn}deg)`, background: "repeating-linear-gradient(45deg, #141211 0 46px, #FFD23F 46px 92px)", boxShadow: "0 16px 30px -10px rgba(0,0,0,.4)" }} />;
const Profile: React.FC<{ handle: string; fake?: boolean }> = ({ handle, fake }) => (
  <div style={{ width: 560, background: "#FFFFFF", borderRadius: 30, padding: 34, boxShadow: shadow, fontFamily: LIGHT, color: INK }}>
    <div style={{ display: "flex", gap: 22, alignItems: "center" }}><Img src={staticFile("scene-films/lumeo-icon.svg")} style={{ width: 96, height: 96, borderRadius: 99, background: INK, padding: 14, boxSizing: "border-box" }} /><span style={{ fontSize: 42, fontWeight: 600, lineHeight: 1.15 }}>Lumeo<br /><span style={{ fontSize: 32, fontWeight: 400, color: "#6B7280" }}>@{handle}</span></span></div>
    <div style={{ marginTop: 24, fontSize: 32, lineHeight: 1.3 }}>{fake ? "Claim your airdrop now. Connect your wallet below." : "Brand in the browser."}</div>
  </div>
);
const OpenWatch: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#FFD23F", overflow: "hidden" }}>
    <Tape top={-20} turn={-2} /><Tape top={1000} turn={2} />
    <At x={90} y={130}><Type size={150}>Copycats use your name.</Type><Type size={150} color="#B3261E">Nobody reports them.</Type></At>
    <div style={{ position: "absolute", left: 120, top: 560, transform: "rotate(-4deg)" }}><Profile handle="lumeotechnology" /></div>
    <div style={{ position: "absolute", left: 740, top: 600, transform: "rotate(3deg)" }}><Profile handle="lumeo_airdrop" fake /></div>
    <Coin f={f} x={1600} y={720} size={230} lean={-0.45} glow="rgba(90,60,0,.45)" />
  </AbsoluteFill>
);

const OpenTaste: Opening = ({ f }) => (
  <AbsoluteFill style={{ overflow: "hidden" }}>
    <div style={{ position: "absolute", inset: 0, background: "#D7263D", clipPath: "polygon(0 0, 58% 0, 42% 100%, 0 100%)" }} />
    <div style={{ position: "absolute", inset: 0, background: "#1B4DDB", clipPath: "polygon(58% 0, 100% 0, 100% 100%, 42% 100%)" }} />
    <div style={{ position: "absolute", left: 800, top: 470, fontFamily: LIGHT, fontWeight: 700, fontSize: 230, letterSpacing: "-0.06em", color: C.cream, textShadow: "0 20px 40px rgba(0,0,0,.35)", transform: `scale(${1 + 0.04 * Math.sin(f / 6)})` }}>VS</div>
    <At x={80} y={90}><Type size={168} color={C.cream}>Hundreds of designs.</Type></At>
    <div style={{ position: "absolute", right: 80, top: 800 }}><Type size={168} color={C.cream}>Which one is good?</Type></div>
    <Coin f={f} x={360} y={560} size={210} lean={-0.4} glow="rgba(0,0,40,.5)" />
  </AbsoluteFill>
);

const ASKS = ["gm", "who's making the banner?", "need a wallpaper for the call", "anyone?"];
const OpenTelegram: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "linear-gradient(160deg, #37AEE2, #1E7FC0)", overflow: "hidden" }}>
    {ASKS.map((t, i) => <div key={t} style={{ position: "absolute", left: 1060 + (i % 2) * 120, top: 120 + i * 200 + Math.sin(f / 12 + i) * 6, background: "#FFFFFF", borderRadius: 34, padding: "26px 40px", fontFamily: LIGHT, fontSize: 52, color: INK, boxShadow: "0 24px 40px -18px rgba(0,40,80,.5)" }}>{t}</div>)}
    <At x={80} y={150}><Type size={160} color="#FFFFFF">The group</Type><Type size={160} color="#FFFFFF">wants art.</Type><Type size={160} color="#0B2E4F">Nobody</Type><Type size={160} color="#0B2E4F">makes it.</Type></At>
    <Coin f={f} x={1650} y={850} size={170} lean={-0.4} glow="rgba(0,30,70,.5)" />
  </AbsoluteFill>
);

const OpenPoints: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, transparent 0 69px, #A9C6E8 69px 72px), #FBF8EF`, overflow: "hidden" }}>
    <i style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 4, background: "#E58C8C" }} />
    {[...Array(6)].map((_, i) => <svg key={i} width="200" height="150" viewBox="0 0 200 150" style={{ position: "absolute", left: 1080 + (i % 3) * 240, top: 590 + Math.floor(i / 3) * 190, opacity: 0.85 }}>{[0, 1, 2, 3].map((k) => <path key={k} d={`M${30 + k * 34} 20 l${(k % 2) * 6 - 3} 110`} stroke="#3B3B8F" strokeWidth="9" strokeLinecap="round" />)}<path d="M14 110 L180 40" stroke="#3B3B8F" strokeWidth="9" strokeLinecap="round" /></svg>)}
    <svg width="560" height="200" viewBox="0 0 560 200" style={{ position: "absolute", left: 1080, top: 900 }}><path d="M20 100 C120 20 200 180 300 90 S480 40 540 110" stroke="#B3261E" strokeWidth="12" fill="none" strokeLinecap="round" /></svg>
    <At x={210} y={170}><Type size={176}>You helped out.</Type><Type size={176} color="#B3261E">Nobody kept count.</Type></At>
    <Coin f={f} x={600} y={790} size={240} lean={-0.45} glow="rgba(40,40,90,.35)" />
  </AbsoluteFill>
);

/* ---------- 1. Pixel share ---------- */

const PX_ASK = 62, PX_DRAW = PX_ASK + 96, PX_BACK = PX_DRAW + 100, PX_SAID = PX_BACK + 112;
const QUEUED = <>Queued: <b>Desktop wallpaper</b> in the Lumeo sample kit. A holder&apos;s browser draws it and the file comes here as a reply.</>;
const PxAsk: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={PX_ASK + 4} a="A group asks" b="for a wallpaper." />
    <Stand f={f} at={PX_ASK - 4} x={550} y={230} w={820} h={760} turn={-4 + (f - PX_ASK) / 20}>
      <Chat f={f} msgs={[{ at: PX_ASK - 6, who: "Maya", text: "can we get the desktop one for the call?" }, { at: PX_ASK + 16, who: "Dev", text: "/wall" }, { at: PX_ASK + 36, who: BOT, text: QUEUED }]} />
    </Stand>
  </AbsoluteFill>
);
const PxDraw: React.FC<{ f: number }> = ({ f }) => {
  const t = f - PX_DRAW, press = t > 30 && t < 36, go = 1 - io(t, 8, 30), done = io(t, 40, 48);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PX_DRAW + 2} a="A holder's browser" b="draws it." />
      <Stand f={f} at={PX_DRAW - 6} x={330} y={238} w={1260} h={695} turn={4 - t / 22}>
        <div style={{ position: "relative" }}><Shot src="pixels-queued.png" /><Shot src="pixels-drawn.png" style={{ position: "absolute", inset: 0, opacity: done }} /></div>
      </Stand>
      <Pointer x={430 + go * 380} y={750 + go * 200} press={press} />
      {t > 48 && <Chip f={f} at={PX_DRAW + 50} x={1540} y={920} dark>+5 points</Chip>}
    </AbsoluteFill>
  );
};
const PxBack: React.FC<{ f: number }> = ({ f }) => {
  const t = f - PX_BACK;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PX_BACK + 2} a="The file lands" b="in the chat." />
      <Stand f={f} at={PX_BACK - 6} x={170} y={220} w={760} h={800} turn={6 - t / 24}>
        <Chat f={f} w={760} h={800} msgs={[{ at: PX_BACK - 10, who: "Dev", text: "/wall" }, { at: PX_BACK + 6, who: BOT, img: "desktop.jpg", ratio: 16 / 9, text: "Desktop wallpaper in Lumeo's scene, drawn by a holder's browser." }, { at: PX_BACK + 40, who: "Maya", text: "/intro" }, { at: PX_BACK + 58, who: BOT, video: "intro.mp4" }]} />
      </Stand>
      <Stand f={f} at={PX_BACK + 14} x={1040} y={250} w={720} h={405} turn={-8 + t / 26}><Shot src="desktop.jpg" style={{ borderRadius: 22 }} /></Stand>
      <div style={up(f, PX_BACK + 24, 30)}><span style={{ position: "absolute", left: 1400, top: 700, transform: "translateX(-50%)", fontFamily: MONO, fontWeight: 500, fontSize: 34, color: INK, background: "#FFFFFF", borderRadius: 99, padding: "16px 34px", boxShadow: "0 20px 40px -14px rgba(60,25,10,.5)" }}>3840 x 2160</span></div>
    </AbsoluteFill>
  );
};
const Pixels = film(PX_SAID + 54, [PX_ASK, PX_DRAW, PX_BACK, PX_SAID], [["tick", PX_ASK + 16, 0.4], ["tick", PX_ASK + 36, 0.4], ["click", PX_DRAW + 31, 0.6], ["boom", PX_DRAW + 40, 0.4], ["tick", PX_BACK + 6, 0.4], ["tick", PX_BACK + 58, 0.4]],
  OpenPixels, ({ f }) => (f < PX_DRAW ? <PxAsk f={f} /> : f < PX_BACK ? <PxDraw f={f} /> : f < PX_SAID ? <PxBack f={f} /> : <Said f={f - PX_SAID} src="shader:silk:48" a="Lend your browser." b="Draw for brands." />));

/* ---------- 2. Brand watch ---------- */

const W_PASTE = 62, W_CATCH = W_PASTE + 104, W_SAID = W_CATCH + 110;
const WPaste: React.FC<{ f: number }> = ({ f }) => {
  const t = f - W_PASTE;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={W_PASTE + 4} a="Paste the copycat." b="Lumeo checks it." />
      <Stand f={f} at={W_PASTE - 6} x={360} y={224} w={1200} h={793} turn={-3 + t / 26}><Shot src="watch-reported.png" /></Stand>
      <div style={{ position: "absolute", left: 380, top: 640, width: 712, height: 136, borderRadius: 22, boxShadow: `0 0 0 6px ${C.ember}`, opacity: io(t, 34, 44) }} />
    </AbsoluteFill>
  );
};
const BTN = (on: boolean, dark: boolean): React.CSSProperties => ({ fontFamily: LIGHT, fontWeight: 600, fontSize: 36, borderRadius: 99, padding: "20px 40px", background: dark ? C.cream : "rgba(255,255,255,.1)", color: dark ? INK : C.cream, transform: `scale(${on ? 0.93 : 1})` });
const WCatch: React.FC<{ f: number }> = ({ f }) => {
  const t = f - W_CATCH, press = t > 30 && t < 36, go = 1 - io(t, 8, 30), moved = io(t, 40, 60);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={W_CATCH + 2} a="The team confirms." b="You get the points." />
      <Stand f={f} at={W_CATCH - 6} x={430} y={300} w={1060} h={420} turn={3 - t / 30}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 34, background: "#141211", boxShadow: shadow, padding: "44px 54px", boxSizing: "border-box", fontFamily: LIGHT, color: C.cream }}>
          <div style={{ fontSize: 30, color: C.muted, marginBottom: 18 }}>{moved > 0.5 ? "Caught by holders" : "Waiting for you"}</div>
          <div style={{ fontSize: 58, fontWeight: 600, letterSpacing: "-0.03em" }}>@lumeo_airdrop</div>
          <div style={{ fontSize: 32, color: C.muted, marginTop: 8 }}>No brand found for @lumeo_airdrop. Reported by a holder.</div>
          <div style={{ display: "flex", gap: 18, marginTop: 40, opacity: 1 - moved }}><span style={BTN(press, true)}>Copycat</span><span style={BTN(false, false)}>Not one</span></div>
          <div style={{ marginTop: -70, opacity: moved, fontSize: 40, fontWeight: 600, color: C.green }}>Caught</div>
        </div>
      </Stand>
      <Pointer x={600 + go * 400} y={640 + go * 220} press={press} />
      {t > 44 && <Chip f={f} at={W_CATCH + 46} x={1420} y={830} dark>+50 points to the first reporter</Chip>}
    </AbsoluteFill>
  );
};
const Watch = film(W_SAID + 54, [W_PASTE, W_CATCH, W_SAID], [["scan", W_PASTE + 30, 0.35], ["click", W_CATCH + 31, 0.6], ["boom", W_CATCH + 44, 0.45]],
  OpenWatch, ({ f }) => (f < W_CATCH ? <WPaste f={f} /> : f < W_SAID ? <WCatch f={f} /> : <Said f={f - W_SAID} src="shader:glass:21" a="Seen a copycat?" b="Report it." />));

/* ---------- 3. Taste ---------- */

const T_PICK = 62, T_RANK = T_PICK + 100, T_SAID = T_RANK + 120, KIT = starter("sunset");
const DESIGNS = seedDesigns().filter((d) => d.format === "post-16x9" || d.format === "square").slice(0, 6);
const Design: React.FC<{ i: number }> = ({ i }) => {
  const d = DESIGNS[i], l = templateLayout(d.template, KIT, exampleSentence(d.template));
  return <div style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 22, overflow: "hidden", background: colorsOf(KIT)[0], boxShadow: shadow, display: "grid", placeItems: "center" }}>{l && <div style={{ height: d.format === "square" ? "100%" : undefined, width: d.format === "square" ? undefined : "100%", aspectRatio: d.format === "square" ? "1" : "16 / 9" }}><LayoutSvg layout={l} logoSrc={KIT.logo.src} bg={{ imageUrl: null, palette: colorsOf(KIT), seed: 1 }} label={d.title} /></div>}</div>;
};
const TPick: React.FC<{ f: number }> = ({ f }) => {
  const t = f - T_PICK, press = t > 30 && t < 36, go = 1 - io(t, 8, 30);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={T_PICK + 4} a="Two at a time." b="Pick the better one." />
      <Stand f={f} at={T_PICK - 6} x={340} y={240} w={1240} h={736} turn={-3 + t / 26}><Shot src="taste.png" /></Stand>
      <Pointer x={880 + go * 380} y={895 + go * 120} press={press} />
      {t > 38 && <Chip f={f} at={T_PICK + 40} x={1500} y={240} dark>+1 point</Chip>}
    </AbsoluteFill>
  );
};
const PAIRS: [number, number, number][] = [[0, 1, 0], [2, 3, 3], [4, 5, 4]];
const TRank: React.FC<{ f: number }> = ({ f }) => {
  const t = f - T_RANK;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={T_RANK + 2} a="Holders' picks" b="go first." />
      {PAIRS.map(([a, b, win], k) => [a, b].map((i, s) => {
        const at = 18 + k * 26, won = i === win, lift = io(t, at + 8, at + 18);
        return (
          <div key={i} style={{ position: "absolute", left: 170 + k * 560, top: 290 + s * 340 - (won ? lift * 30 : 0), width: 460, transform: `scale(${pop(f, T_RANK - 6 + k * 3 + s, 14) * (won ? 1 + lift * 0.12 : 1 - lift * 0.08)})`, opacity: won ? 1 : 1 - lift * 0.5, zIndex: won ? 2 : 1 }}>
            <Design i={i} />
            {won && <span style={{ position: "absolute", right: -14, top: -22, opacity: lift, transform: `scale(${lift})`, background: INK, color: C.cream, borderRadius: 99, padding: "10px 24px", fontFamily: LIGHT, fontWeight: 600, fontSize: 30 }}>Picked</span>}
          </div>
        );
      }))}
    </AbsoluteFill>
  );
};
const Taste = film(T_SAID + 54, [T_PICK, T_RANK, T_SAID], [["click", T_PICK + 31, 0.6], ["tick", T_PICK + 40, 0.4], ...PAIRS.map((_, k): Cue => ["tick", T_RANK + 26 + k * 26, 0.45])],
  OpenTaste, ({ f }) => (f < T_RANK ? <TPick f={f} /> : f < T_SAID ? <TRank f={f} /> : <Said f={f - T_SAID} src="shader:orbit:64" a="Your taste" b="ranks the gallery." />));

/* ---------- 4. the Telegram commands ---------- */

const G_FILES = 62, G_CHECK = G_FILES + 150, G_SAID = G_CHECK + 110;
const CHECKED = <><b>No brand found for @lumeo_airdrop.</b> No project in the Robinhood Chain Hub lists this account, so Lumeo can&apos;t tell whose it is.</>;
const GFiles: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={G_FILES + 4} a="Ask in the group." b="Get the file." />
    <Stand f={f} at={G_FILES - 4} x={240} y={220} w={760} h={820} turn={5 - (f - G_FILES) / 30}>
      <Chat f={f} w={760} h={820} msgs={[{ at: G_FILES - 8, who: "Ana", text: "/scene" }, { at: G_FILES + 10, who: BOT, img: "scene.jpg", text: "Scene, square in Lumeo's scene." }, { at: G_FILES + 52, who: "Ana", text: "/wall phone" }, { at: G_FILES + 70, who: BOT, file: "lumeo-wallpaper-phone.jpg" }, { at: G_FILES + 104, who: "Ana", text: "/intro" }, { at: G_FILES + 120, who: BOT, video: "intro.mp4" }]} />
    </Stand>
    <Stand f={f} at={G_FILES + 70} x={1220} y={250} w={330} h={715} turn={-10 + (f - G_FILES) / 24}><Shot src="phone.jpg" style={{ borderRadius: 50, boxShadow: `inset 0 0 0 10px #17151A, ${shadow}` }} /></Stand>
  </AbsoluteFill>
);
const GCheck: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={G_CHECK + 2} a="Check a name." b="Right there." />
    <Stand f={f} at={G_CHECK - 6} x={550} y={230} w={820} h={760} turn={-4 + (f - G_CHECK) / 26}>
      <Chat f={f} msgs={[{ at: G_CHECK - 10, who: "Ana", text: "is this them? @lumeo_airdrop" }, { at: G_CHECK + 12, who: "Leo", text: "/check @lumeo_airdrop" }, { at: G_CHECK + 32, who: BOT, text: CHECKED }, { at: G_CHECK + 66, who: "Leo", text: "/points" }, { at: G_CHECK + 82, who: BOT, text: "No points yet. Be first: lumeo.technology/points" }]} />
    </Stand>
  </AbsoluteFill>
);
const Telegram = film(G_SAID + 54, [G_FILES, G_CHECK, G_SAID], [["tick", G_FILES + 10, 0.4], ["tick", G_FILES + 70, 0.4], ["tick", G_FILES + 120, 0.4], ["tick", G_CHECK + 32, 0.4], ["tick", G_CHECK + 82, 0.4]],
  OpenTelegram, ({ f }) => (f < G_CHECK ? <GFiles f={f} /> : f < G_SAID ? <GCheck f={f} /> : <Said f={f - G_SAID} src="shader:twist:52" a="Six commands." b="One bot." />));

/* ---------- 5. points ---------- */

const P_WAYS = 62, P_BOARD = P_WAYS + 100, P_SAID = P_BOARD + 104;
const WAYS: [string, number, string][] = [["A picture drawn", 5, C.ember], ["A copycat caught", 50, C.rose], ["A taste vote", 1, C.violet]];
const PWays: React.FC<{ f: number }> = ({ f }) => {
  const t = f - P_WAYS;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={P_WAYS + 4} a="Every bit of help" b="adds up." />
      {WAYS.map(([name, n, c], i) => (
        <Stand key={name} f={f} at={P_WAYS - 6 + i * 6} x={170 + i * 560} y={330} w={480} h={520} turn={(1 - i) * 6 + Math.sin(t / 28) * 3}>
          <div style={{ position: "absolute", inset: 0, borderRadius: 40, background: "#141211", boxShadow: shadow, padding: 50, boxSizing: "border-box", fontFamily: LIGHT, color: C.cream }}>
            <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-0.02em" }}>{name}</div>
            <div style={{ position: "absolute", left: 50, bottom: 40, fontSize: 210, fontWeight: 600, letterSpacing: "-0.06em", color: c }}>+{Math.round(n * io(t, 14 + i * 8, 34 + i * 8))}</div>
          </div>
        </Stand>
      ))}
    </AbsoluteFill>
  );
};
const PBoard: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={P_BOARD + 2} a="On the record." b="Not a token." />
    <Stand f={f} at={P_BOARD - 6} x={360} y={232} w={1200} h={793} turn={-3 + (f - P_BOARD) / 26}><Shot src="points.png" /></Stand>
    {f - P_BOARD > 40 && <Chip f={f} at={P_BOARD + 42} x={1450} y={900} dark>What points unlock: a holder vote</Chip>}
  </AbsoluteFill>
);
const Points = film(P_SAID + 54, [P_WAYS, P_BOARD, P_SAID], [...WAYS.map((_, i): Cue => ["tick", P_WAYS + 30 + i * 8, 0.45]), ["tick", P_BOARD + 42, 0.4]],
  OpenPoints, ({ f }) => (f < P_BOARD ? <PWays f={f} /> : f < P_SAID ? <PBoard f={f} /> : <Said f={f - P_SAID} src="shader:silk:22" a="Help run Lumeo." b="It all counts." />));


/* ---------- 6. Pixel share backup: a GPU node draws what no holder took ---------- */

const OpenBackup: Opening = ({ f }) => {
  const left = Math.max(0, 240 - Math.round(io(f, 6, 54) * 240)), digits = `${Math.floor(left / 60)}${String(left % 60).padStart(2, "0")}`;
  return (
    <AbsoluteFill style={{ background: "#10122B", overflow: "hidden" }}>
      <At x={90} y={110}><Type size={150} color={C.cream}>No holder free?</Type><Type size={150} color={C.amber}>It still gets drawn.</Type></At>
      <div style={{ position: "absolute", left: 100, top: 560, display: "flex", gap: 22, alignItems: "center" }}>
        {[...digits].map((d, i) => (
          <React.Fragment key={i}>
            {i === 1 && <span style={{ fontFamily: MONO, fontSize: 200, color: C.cream, opacity: 0.6 }}>:</span>}
            <span style={{ width: 210, height: 290, borderRadius: 26, background: left === 0 ? C.ember : "#22264F", color: C.cream, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: MONO, fontWeight: 500, fontSize: 230, boxShadow: "inset 0 -145px 0 rgba(0,0,0,.18), 0 30px 50px -20px rgba(0,0,0,.6)" }}>{d}</span>
          </React.Fragment>
        ))}
      </div>
      <Coin f={f} x={1620} y={790} size={220} lean={-0.4} glow="rgba(255,140,60,.3)" />
    </AbsoluteFill>
  );
};

const B_ASK = 62, B_NODE = B_ASK + 104, B_BACK = B_NODE + 96, B_SAID = B_BACK + 116;
const WAITING = <>Queued: <b>Desktop wallpaper</b> in the Lumeo sample kit. A holder&apos;s browser draws it and the file comes here as a reply.<br />Nobody is drawing right now. If no holder picks it up in 4 minutes, a GPU node draws it instead.</>;
const BAsk: React.FC<{ f: number }> = ({ f }) => {
  const t = f - B_ASK, left = Math.max(0, 240 - Math.round(io(t, 44, 92) * 240));
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={B_ASK + 4} a="Nobody is" b="drawing tonight." />
      <Stand f={f} at={B_ASK - 4} x={300} y={230} w={820} h={760} turn={-4 + t / 20}>
        <Chat f={f} msgs={[{ at: B_ASK - 6, who: "Maya", text: "anyone around to make the call wallpaper?" }, { at: B_ASK + 14, who: "Dev", text: "/wall" }, { at: B_ASK + 32, who: BOT, text: WAITING }]} />
      </Stand>
      {t > 40 && <Chip f={f} at={B_ASK + 42} x={1460} y={560} dark>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} to wait`}</Chip>}
    </AbsoluteFill>
  );
};
const BNode: React.FC<{ f: number }> = ({ f }) => {
  const t = f - B_NODE;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={B_NODE + 2} a="A GPU node" b="takes the job." />
      <Stand f={f} at={B_NODE - 6} x={260} y={300} w={1400} h={330} turn={4 - t / 24}>
        <div style={{ background: "#0B0A0A", borderRadius: 34, padding: "48px 0 48px 56px", boxShadow: shadow, overflow: "hidden" }}><Img src={A("backup-drawing.png")} style={{ display: "block", width: 1500, WebkitMaskImage: "linear-gradient(90deg, #000 78%, transparent)" }} /></div>
      </Stand>
      <Chip f={f} at={B_NODE + 30} x={960} y={860}>Filed the moment the 4 minutes ran out</Chip>
    </AbsoluteFill>
  );
};
const RECEIPT = "Desktop wallpaper in Lumeo's colors, 768 × 448. No holder's browser was free, so a GPU node drew it. Receipt: lumeo.technology/compute/r/0x59d3ee…";
const BBack: React.FC<{ f: number }> = ({ f }) => {
  const t = f - B_BACK;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={B_BACK + 2} a="The file lands," b="with its receipt." />
      <Stand f={f} at={B_BACK - 6} x={150} y={220} w={760} h={800} turn={6 - t / 24}>
        <Chat f={f} w={760} h={800} msgs={[{ at: B_BACK - 10, who: "Dev", text: "/wall" }, { at: B_BACK + 8, who: BOT, img: "backup-wall.png", ratio: 768 / 448, text: RECEIPT }, { at: B_BACK + 52, who: "Maya", text: "oh nice, that works" }]} />
      </Stand>
      <Stand f={f} at={B_BACK + 20} x={1060} y={290} w={700} h={680} turn={-7 + t / 26}><div style={{ background: "#0B0A0A", borderRadius: 34, padding: "40px 38px", boxShadow: shadow }}><Img src={A("backup-drawn.png")} style={{ display: "block", width: "100%" }} /></div></Stand>
    </AbsoluteFill>
  );
};
const Backup = film(B_SAID + 54, [B_ASK, B_NODE, B_BACK, B_SAID], [["tick", B_ASK + 14, 0.4], ["tick", B_ASK + 32, 0.4], ["tick", B_NODE + 30, 0.4], ["boom", B_BACK + 8, 0.4], ["tick", B_BACK + 52, 0.4]],
  OpenBackup, ({ f }) => (f < B_NODE ? <BAsk f={f} /> : f < B_BACK ? <BNode f={f} /> : f < B_SAID ? <BBack f={f} /> : <Said f={f - B_SAID} src="shader:silk:48" a="Nobody online?" b="Still drawn." />));

/* ---------- 7. Copycat radar: every new launch, checked against its own X account and site ---------- */

const BLIPS: [number, number, string][] = [[0.6, 300, C.ember], [1.7, 190, C.green], [2.5, 330, C.amber], [3.6, 230, C.green], [4.4, 180, C.rose], [5.4, 310, C.green]];
const OpenRadar: Opening = ({ f }) => {
  const cx = 1460, cy = 730, turn = f / 40;
  return (
    <AbsoluteFill style={{ background: "#06140F", overflow: "hidden" }}>
      {[130, 250, 370].map((r) => <div key={r} style={{ position: "absolute", left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: "50%", border: "3px solid rgba(61,220,151,.35)" }} />)}
      <div style={{ position: "absolute", left: cx - 380, top: cy, width: 760, height: 3, background: "rgba(61,220,151,.2)" }} />
      <div style={{ position: "absolute", left: cx, top: cy - 380, width: 3, height: 760, background: "rgba(61,220,151,.2)" }} />
      <div style={{ position: "absolute", left: cx - 370, top: cy - 370, width: 740, height: 740, borderRadius: "50%", background: `conic-gradient(from ${turn}rad, rgba(61,220,151,.42), rgba(61,220,151,0) 0.9rad)`, transform: "scaleX(-1)" }} />
      {BLIPS.map(([a, r, c], i) => {
        const since = (((turn - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), lit = Math.max(0.25, 1 - since / 3);
        return <i key={i} style={{ position: "absolute", left: cx + Math.cos(-a) * r - 22, top: cy + Math.sin(-a) * r - 22, width: 44, height: 44, borderRadius: 12, background: c, opacity: lit }} />;
      })}
      <At x={90} y={110}><Type size={140} color={C.cream}>Your logo, their token.</Type><Type size={140} color={C.green}>Caught in minutes.</Type></At>
      <div style={{ position: "absolute", left: 100, top: 560, display: "flex", flexDirection: "column", gap: 22 }}>
        {([["Borrowed logo", C.amber], ["Copycat", C.rose], ["Official", C.green]] as const).map(([k, c], i) => (
          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 22, alignSelf: "flex-start", padding: "20px 38px 20px 28px", borderRadius: 99, background: "#0E2219", border: `3px solid ${c}`, fontFamily: LIGHT, fontWeight: 600, fontSize: 50, color: C.cream, transform: `translateX(${(1 - io(f, 6 + i * 8, 26 + i * 8)) * -14}px)` }}><i style={{ width: 26, height: 26, borderRadius: 8, background: c }} />{k}</span>
        ))}
      </div>
      <Coin f={f} x={cx} y={cy} size={105} lean={-0.4} glow="rgba(0,0,0,.5)" />
    </AbsoluteFill>
  );
};

const R_SCAN = 62, R_CATCH = R_SCAN + 104, R_OFF = R_CATCH + 124, R_SAID = R_OFF + 110;
const RScan: React.FC<{ f: number }> = ({ f }) => {
  const t = f - R_SCAN;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={R_SCAN + 4} a="Every new launch," b="checked in minutes." />
      <Stand f={f} at={R_SCAN - 6} x={330} y={300} w={1260} h={690} turn={-3 + t / 26}><div style={{ background: "#0B0A0A", borderRadius: 34, padding: "40px 48px", boxShadow: shadow }}><Shot src="radar-head.png" /></div></Stand>
    </AbsoluteFill>
  );
};
const RCatch: React.FC<{ f: number }> = ({ f }) => {
  const t = f - R_CATCH;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={R_CATCH + 2} a="A borrowed logo" b="gets flagged." />
      <Stand f={f} at={R_CATCH - 6} x={300} y={290} w={1320} h={640} turn={3 - t / 30}><div style={{ background: "#0B0A0A", borderRadius: 34, padding: "36px 40px", boxShadow: shadow }}><Shot src="radar-flagged.png" /></div></Stand>
      <Chip f={f} at={R_CATCH + 44} x={1380} y={950} dark>Its own X account and site are read</Chip>
    </AbsoluteFill>
  );
};
const ROfficial: React.FC<{ f: number }> = ({ f }) => {
  const t = f - R_OFF;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={R_OFF + 2} a="Contract in the bio?" b="Marked Official." />
      <Stand f={f} at={R_OFF - 6} x={300} y={320} w={1320} h={520} turn={-3 + t / 30}><div style={{ background: "#0B0A0A", borderRadius: 34, padding: "36px 40px", boxShadow: shadow }}><Shot src="radar-official.png" /></div></Stand>
      <Chip f={f} at={R_OFF + 40} x={960} y={940}>No prices on it. Just who is who.</Chip>
    </AbsoluteFill>
  );
};
const Radar = film(R_SAID + 54, [R_SCAN, R_CATCH, R_OFF, R_SAID], [["scan", R_SCAN + 20, 0.35], ["boom", R_CATCH + 30, 0.4], ["tick", R_CATCH + 44, 0.4], ["tick", R_OFF + 30, 0.4], ["tick", R_OFF + 40, 0.4]],
  OpenRadar, ({ f }) => (f < R_CATCH ? <RScan f={f} /> : f < R_OFF ? <RCatch f={f} /> : f < R_SAID ? <ROfficial f={f} /> : <Said f={f - R_SAID} src="shader:silk:12" a="New launch?" b="Check the radar." />));

/* ---------- 8. Official on the radar: the launch's Hub page opens at once, ready for its team to claim ---------- */

const OpenHub: Opening = ({ f }) => {
  const stamp = 1 + (1 - io(f, 4, 22)) * 0.08;
  return (
    <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}>
      <Grid />
      <At x={90} y={110}><Type size={140}>Contract in your bio?</Type><Type size={140} sun={ALL}>Your page is ready.</Type></At>
      <div style={{ position: "absolute", left: 1010, top: 470, width: 780, padding: "46px 50px", borderRadius: 40, background: C.ink, boxShadow: shadow, transform: `rotate(${-4 + f / 60}deg)` }}>
        <div style={{ display: "flex", gap: 34, alignItems: "center" }}>
          <div style={{ width: 150, height: 150, borderRadius: 34, background: "#E3E4E1", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: LIGHT, fontWeight: 700, fontSize: 92, color: C.ink }}>Q</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <i style={{ width: 360, height: 40, borderRadius: 12, background: C.cream }} />
            <div style={{ display: "flex", gap: 14 }}>{[150, 170, 120].map((w) => <i key={w} style={{ width: w, height: 34, borderRadius: 10, background: "#2A2624" }} />)}</div>
          </div>
        </div>
        <div style={{ marginTop: 46, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ padding: "18px 34px", borderRadius: 99, background: C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 40, color: C.ink }}>Claim this brand</span>
          <span style={{ fontFamily: MONO, fontSize: 30, color: C.muted }}>Official Hub</span>
        </div>
      </div>
      <span style={{ position: "absolute", left: 930, top: 420, transform: `rotate(-9deg) scale(${stamp})`, display: "inline-flex", alignItems: "center", gap: 20, padding: "20px 40px 20px 28px", borderRadius: 99, background: "#0E2219", border: `4px solid ${C.green}`, fontFamily: LIGHT, fontWeight: 600, fontSize: 54, color: C.cream, boxShadow: "0 24px 44px -16px rgba(0,0,0,.5)" }}><i style={{ width: 28, height: 28, borderRadius: 8, background: C.green }} />Official</span>
      <Coin f={f} x={300} y={800} size={190} lean={-0.4} glow="rgba(60,25,10,.35)" />
    </AbsoluteFill>
  );
};

export const DARK: React.CSSProperties = { background: "#0B0A0A", borderRadius: 34, padding: "36px 40px", boxShadow: shadow };
const H_OFF = 62, H_PAGE = H_OFF + 100, H_GUARD = H_PAGE + 120, H_CLAIM = H_GUARD + 116, H_SAID = H_CLAIM + 110;
const HOff: React.FC<{ f: number }> = ({ f }) => {
  const t = f - H_OFF;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={H_OFF + 4} a="Its own X shows" b="the contract." />
      <Stand f={f} at={H_OFF - 6} x={330} y={290} w={1260} h={560} turn={-3 + t / 28}><div style={DARK}><Shot src="hub-rows.png" /></div></Stand>
      <Chip f={f} at={H_OFF + 40} x={1420} y={930} dark>Marked Official</Chip>
    </AbsoluteFill>
  );
};
const HPage: React.FC<{ f: number }> = ({ f }) => {
  const t = f - H_PAGE;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={H_PAGE + 2} a="Its Hub page" b="opens right away." />
      <Stand f={f} at={H_PAGE - 6} x={140} y={300} w={1150} h={300} turn={3 - t / 30}><div style={DARK}><Shot src="hub-page.png" /></div></Stand>
      <Stand f={f} at={H_PAGE + 16} x={1080} y={540} w={720} h={420} turn={-6 + t / 26}><div style={{ ...DARK, padding: 24 }}><Shot src="hub-kit.png" /></div></Stand>
      <Chip f={f} at={H_PAGE + 48} x={560} y={900} dark>Logo and colors read from its own site</Chip>
    </AbsoluteFill>
  );
};
const HGuard: React.FC<{ f: number }> = ({ f }) => {
  const t = f - H_GUARD;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={H_GUARD + 2} a="Tokens using its name" b="show up on it." />
      <Stand f={f} at={H_GUARD - 6} x={360} y={300} w={1200} h={540} turn={-3 + t / 30}><div style={DARK}><Shot src="hub-alarm.png" /></div></Stand>
      <Chip f={f} at={H_GUARD + 40} x={1300} y={940}>Two found already</Chip>
    </AbsoluteFill>
  );
};
const HClaim: React.FC<{ f: number }> = ({ f }) => {
  const t = f - H_CLAIM;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={H_CLAIM + 2} a="The team claims it" b="on day one." />
      <Stand f={f} at={H_CLAIM - 6} x={700} y={280} w={520} h={560} turn={4 - t / 28}><div style={{ ...DARK, padding: 30 }}><Shot src="hub-claim.png" /></div></Stand>
      <Chip f={f} at={H_CLAIM + 34} x={960} y={930} dark>DNS, an X post, GitHub or the launch wallet</Chip>
    </AbsoluteFill>
  );
};
const HubDay = film(H_SAID + 54, [H_OFF, H_PAGE, H_GUARD, H_CLAIM, H_SAID], [["tick", H_OFF + 40, 0.4], ["boom", H_PAGE + 8, 0.4], ["tick", H_PAGE + 48, 0.4], ["tick", H_GUARD + 40, 0.4], ["click", H_CLAIM + 20, 0.6], ["tick", H_CLAIM + 34, 0.4]],
  OpenHub, ({ f }) => (f < H_PAGE ? <HOff f={f} /> : f < H_GUARD ? <HPage f={f} /> : f < H_CLAIM ? <HGuard f={f} /> : f < H_SAID ? <HClaim f={f} /> : <Said f={f - H_SAID} src="shader:silk:30" a="Show your contract." b="Claim your page." />));

/* ---------- 9. Pixel share, next: the people whose browsers draw get $LUMEO (announced as coming, nothing paid yet) ---------- */

const Tab: React.FC<{ f: number; x: number; y: number; turn: number; seed: number }> = ({ f, x, y, turn, seed }) => {
  const filled = 12 + Math.floor(io(f, seed, seed + 70) * 52);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 600, borderRadius: 30, background: "#1B1340", boxShadow: "0 40px 80px -30px rgba(0,0,0,.7)", transform: `rotate(${turn}deg)`, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 24px", background: "#251B55" }}>
        {[C.rose, C.amber, C.green].map((c) => <i key={c} style={{ width: 16, height: 16, borderRadius: 9, background: c }} />)}
        <span style={{ marginLeft: 14, padding: "8px 22px", borderRadius: 12, background: "#1B1340", fontFamily: MONO, fontSize: 24, color: C.cream }}>lumeo.technology/pixels</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 10, padding: 26 }}>
        {[...Array(64)].map((_, i) => <i key={i} style={{ aspectRatio: "1", borderRadius: 8, background: (i * 37 + seed) % 64 < filled ? [C.amber, C.ember, C.rose, C.violet][(i + seed) % 4] : "#2A2163" }} />)}
      </div>
    </div>
  );
};
const OpenReward: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#120C2E", overflow: "hidden" }}>
    <At x={90} y={100}><Type size={150} color={C.cream}>Leave a tab open.</Type><Type size={150} sun={ALL}>$LUMEO is coming.</Type></At>
    <Tab f={f} x={170} y={500} turn={-5} seed={3} />
    <Tab f={f} x={1110} y={470} turn={5} seed={11} />
    <Coin f={f} x={960} y={790} size={170} lean={-0.4} glow="rgba(255,120,40,.4)" />
    <span style={{ position: "absolute", left: 960, top: 1010, transform: "translateX(-50%)", padding: "14px 34px", borderRadius: 99, background: C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 38, color: INK, whiteSpace: "nowrap" }}>Pixel share · coming soon</span>
  </AbsoluteFill>
);

const X_DRAW = 62, X_LAND = X_DRAW + 104, X_COUNT = X_LAND + 100, X_SOON = X_COUNT + 100, X_SAID = X_SOON + 110;
const XDraw: React.FC<{ f: number }> = ({ f }) => {
  const t = f - X_DRAW, done = io(t, 34, 44);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={X_DRAW + 4} a="Your browser draws" b="brand pictures." />
      <Stand f={f} at={X_DRAW - 6} x={330} y={238} w={1260} h={695} turn={-4 + t / 22}>
        <div style={{ position: "relative" }}><Shot src="pixels-queued.png" /><Shot src="pixels-drawn.png" style={{ position: "absolute", inset: 0, opacity: done }} /></div>
      </Stand>
      <Chip f={f} at={X_DRAW + 50} x={1500} y={930} dark>No app. A Chrome tab.</Chip>
    </AbsoluteFill>
  );
};
const XLand: React.FC<{ f: number }> = ({ f }) => {
  const t = f - X_LAND;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={X_LAND + 2} a="A group gets" b="its wallpaper." />
      <Stand f={f} at={X_LAND - 6} x={170} y={230} w={760} h={790} turn={5 - t / 24}>
        <Chat f={f} w={760} h={790} msgs={[{ at: X_LAND - 10, who: "Dev", text: "/wall" }, { at: X_LAND + 8, who: BOT, img: "desktop.jpg", ratio: 16 / 9, text: "Desktop wallpaper in Lumeo's scene, drawn by a holder's browser." }, { at: X_LAND + 46, who: "Maya", text: "clean" }]} />
      </Stand>
      <Stand f={f} at={X_LAND + 14} x={1040} y={300} w={720} h={405} turn={-7 + t / 26}><Shot src="desktop.jpg" style={{ borderRadius: 22 }} /></Stand>
    </AbsoluteFill>
  );
};
const XCount: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={X_COUNT + 2} a="Every picture" b="is on the record." />
    <Stand f={f} at={X_COUNT - 6} x={360} y={232} w={1200} h={793} turn={3 - (f - X_COUNT) / 26}><Shot src="points.png" /></Stand>
    <Chip f={f} at={X_COUNT + 36} x={1450} y={900} dark>+5 points a picture, live now</Chip>
  </AbsoluteFill>
);
const XSoon: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={X_SOON + 2} a="Next, the helpers" b="get $LUMEO." />
    <Coin f={f - X_SOON} x={960} y={610} size={260} lean={-0.3} loses={false} turns={false} glow="rgba(255,120,40,.35)" />
    <Chip f={f} at={X_SOON + 26} x={560} y={900} dark>Coming soon</Chip>
    <Chip f={f} at={X_SOON + 40} x={1330} y={900}>Amounts shared before it starts</Chip>
  </AbsoluteFill>
);
const PixelReward = film(X_SAID + 54, [X_DRAW, X_LAND, X_COUNT, X_SOON, X_SAID], [["click", X_DRAW + 30, 0.6], ["boom", X_DRAW + 40, 0.4], ["tick", X_LAND + 8, 0.4], ["tick", X_LAND + 46, 0.4], ["tick", X_COUNT + 36, 0.4], ["boom", X_SOON + 10, 0.4], ["tick", X_SOON + 26, 0.4], ["tick", X_SOON + 40, 0.4]],
  OpenReward, ({ f }) => (f < X_LAND ? <XDraw f={f} /> : f < X_COUNT ? <XLand f={f} /> : f < X_SOON ? <XCount f={f} /> : f < X_SAID ? <XSoon f={f} /> : <Said f={f - X_SAID} src="shader:silk:40" a="Keep a tab open." b="$LUMEO is coming." />));

export const FILMS = { Pixels, Watch, Taste, Telegram, Points, Backup, Radar, HubDay, PixelReward };
