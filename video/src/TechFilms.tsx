import React from "react";
import { AbsoluteFill, Img } from "remotion";
import LayoutSvg from "@/components/LayoutSvg";
import { chainVisuals } from "@/lib/chain-visuals";
import { C, MONO, io } from "./Ad";
import { A, BOT, Chat, Chip, DARK, Shot, type Msg } from "./HelpFilms";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { colorsOf, film, Head, Pane, Said, shadow, Stand, starter, type Cue } from "./SceneFilms";
import { At, Coin, type Opening } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";


/**
 * Ten short videos for tech updates 10 to 19 (radar search to the helper record). Page shots are the live site, except
 * the signed-in Pixel share parts, shot in a local test with a public test wallet and a stand-in Telegram. The bot's
 * words are what the code sends. Orbit is a sample brand. Times in thirtieths.
 */

const OPEN = 62, ONE = OPEN + 104, TWO = ONE + 104, SAID = TWO + 110, END = SAID + 54;
const WIPES = [OPEN, ONE, TWO, SAID];
const tick = (at: number, v = 0.4): Cue => ["tick", at, v];
/** A page or piece standing in the room under a two-line head, with a chip. */
const Room: React.FC<{ f: number; at: number; a: string; b: string; chip?: React.ReactNode; dark?: boolean; children: React.ReactNode }> = ({ f, at, a, b, chip, dark, children }) => (
  <AbsoluteFill><Grid /><Head f={f} at={at + 2} a={a} b={b} />{children}{chip && <Chip f={f} at={at + 40} x={1420} y={950} dark={dark}>{chip}</Chip>}</AbsoluteFill>
);
const Big: React.FC<{ f: number; at: number; src: string; x?: number; y?: number; w?: number; h?: number; turn?: number; pad?: number }> = ({ f, at, src, x = 330, y = 250, w = 1260, h = 700, turn = -3, pad = 30 }) => (
  <Stand f={f} at={at - 6} x={x} y={y} w={w} h={h} turn={turn + (f - at) / 30}><div style={{ ...DARK, padding: pad }}><Shot src={src} /></div></Stand>
);
const make = (Open: Opening, One: React.FC<{ f: number }>, Two: React.FC<{ f: number }>, said: [string, string, string], cues: Cue[]) =>
  // The opening starts 40 thirtieths in, so frame 0 (the X thumbnail) already shows it whole.
  film(END, WIPES, cues, ({ f }) => <Open f={f + 40} />, ({ f }) => (f < TWO ? <One f={f} /> : f < SAID ? <Two f={f} /> : <Said f={f - SAID} src={said[0]} a={said[1]} b={said[2]} />));
const Pill: React.FC<{ x: number; y: number; size?: number; bg?: string; color?: string; turn?: number; scale?: number; children: React.ReactNode }> = ({ x, y, size = 44, bg = C.cream, color = INK, turn = 0, scale = 1, children }) => (
  <span style={{ position: "absolute", left: x, top: y, transform: `rotate(${turn}deg) scale(${scale})`, padding: "18px 38px", borderRadius: 99, background: bg, color, fontFamily: LIGHT, fontWeight: 600, fontSize: size, whiteSpace: "nowrap", boxShadow: "0 24px 44px -16px rgba(0,0,0,.45)" }}>{children}</span>
);
const typed = (f: number, at: number, text: string, speed = 1.4) => text.slice(0, Math.max(0, Math.floor((f - at) * speed)));

/* ---------- 10. Search the radar ---------- */

const OpenSearch: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}><Grid />
    <At x={90} y={110}><Type size={150}>Got a contract?</Type><Type size={150} sun={ALL}>Search the radar.</Type></At>
    <div style={{ position: "absolute", left: 140, top: 640, width: 1160, height: 150, borderRadius: 99, background: C.ink, boxShadow: shadow, display: "flex", alignItems: "center", padding: "0 30px 0 60px", gap: 30, transform: "rotate(-2deg)" }}>
      <span style={{ flex: 1, fontFamily: MONO, fontSize: 50, color: C.cream }}>{typed(f, 8, "0x6202f3ae9b9043ca03f3…")}<span style={{ color: C.ember, opacity: f % 16 < 9 ? 1 : 0 }}>|</span></span>
      <span style={{ padding: "22px 46px", borderRadius: 99, background: C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 44, color: INK }}>Check</span>
    </div>
    <Coin f={f - 40} x={1620} y={760} size={220} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const SearchOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="Type a contract," b="a name or a ticker." chip="Every launch on Pons, checked" dark><Big f={f} at={OPEN} src="u1-search.png" y={240} h={720} /></Room>;
const SearchTwo: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={ONE} a="The real one" b="and the copies." chip="Official next to the copycats"><Big f={f} at={ONE} src="u1-results.png" x={290} w={1340} y={260} turn={3} /></Room>;
const RadarSearch = make(OpenSearch, ({ f }) => (f < ONE ? <SearchOne f={f} /> : <SearchTwo f={f} />), () => null, ["shader:silk:12", "Got a contract?", "Search the radar."], [["click", OPEN + 30, 0.5], tick(OPEN + 40), tick(ONE + 40)]);

/* ---------- 11. The Official mark on a Hub page ---------- */

const OpenMark: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#0E2219", overflow: "hidden" }}>
    <At x={90} y={110}><Type size={150} color={C.cream}>Is this page real?</Type><Type size={150} sun={ALL}>Look for the mark.</Type></At>
    <div style={{ position: "absolute", left: 170, top: 560, width: 1060, padding: "44px 50px", borderRadius: 40, background: C.ink, boxShadow: shadow, transform: `rotate(${-3 + f / 70}deg)` }}>
      <div style={{ display: "flex", gap: 30, alignItems: "center" }}>
        <div style={{ width: 130, height: 130, borderRadius: 30, background: "#E3E4E1", display: "grid", placeItems: "center", fontFamily: LIGHT, fontWeight: 700, fontSize: 80, color: C.ink }}>S</div>
        <Type size={100} color={C.cream}>Sotto Market</Type>
      </div>
      <span style={{ display: "inline-flex", marginTop: 36, alignItems: "center", gap: 18, padding: "16px 32px", borderRadius: 99, background: "#0E2219", border: `3px solid ${C.green}`, fontFamily: LIGHT, fontWeight: 600, fontSize: 40, color: C.green, transform: `scale(${pop(f, 14, 10)})`, transformOrigin: "left center" }}><i style={{ width: 24, height: 24, borderRadius: 7, background: C.green }} />Official on the radar</span>
    </div>
    <Coin f={f - 40} x={1560} y={780} size={220} lean={-0.4} glow="rgba(61,220,151,.3)" />
  </AbsoluteFill>
);
const MarkOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="Under the name:" b="what the radar saw." chip="Its own X shows the contract" dark><Big f={f} at={OPEN} src="u2-mark.png" y={250} h={700} /></Room>;
const MarkTwo: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={ONE} a="One click" b="to the proof." chip="See it on /radar"><Big f={f} at={ONE} src="u1-results.png" x={290} w={1340} y={260} turn={3} /></Room>;
const HubMark = make(OpenMark, ({ f }) => (f < ONE ? <MarkOne f={f} /> : <MarkTwo f={f} />), () => null, ["shader:silk:30", "Is this page real?", "Look for the mark."], [tick(OPEN + 40), ["click", ONE + 30, 0.5], tick(ONE + 40)]);

/* ---------- 12. The radar as public JSON ---------- */

const FEED = `GET lumeo.technology/api/radar?call=official

{
  "launches": [
    {
      "symbol": "SOTTO",
      "call": "official",
      "label": "Official",
      "text": "@sottomarketxyz shows this contract.",
      "hubPage": "…/hub/robinhood/0x6202…2b52"
    },`;
const OpenFeed: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 1080, top: 470, width: 760, height: 540, transform: "rotate(3deg)" }}><Pane size={24}>{typed(f, 4, FEED, 9)}</Pane></div>
    <At x={90} y={150}><Type size={140} color={C.cream}>Build on the radar.</Type><Type size={140} sun={ALL}>It is public JSON.</Type></At>
    <Coin f={f - 40} x={420} y={800} size={220} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);
const FeedOne: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={OPEN} a="Every verdict," b="one URL." chip="?q= ?call= ?limit=" dark>
    <Stand f={f} at={OPEN - 6} x={330} y={250} w={1260} h={700} turn={-3 + (f - OPEN) / 30}><Pane size={30}>{FEED}</Pane></Stand>
  </Room>
);
const FeedTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="Use it in your bot" b="or your sheet." chip="No key. Cached a minute.">
    <Pill x={250} y={420} scale={pop(f, ONE + 10, 12)} turn={-4}>Official</Pill>
    <Pill x={720} y={520} scale={pop(f, ONE + 16, 12)} turn={3} bg={C.amber}>Borrowed logo</Pill>
    <Pill x={1240} y={430} scale={pop(f, ONE + 22, 12)} turn={-2} bg={C.rose} color={C.cream}>Copycat</Pill>
    <Pill x={600} y={700} scale={pop(f, ONE + 28, 12)} turn={2} bg={C.ink} color={C.cream}>Not confirmed</Pill>
  </Room>
);
const RadarFeed = make(OpenFeed, ({ f }) => (f < ONE ? <FeedOne f={f} /> : <FeedTwo f={f} />), () => null, ["shader:orbit:40", "Build on the radar.", "It is public JSON."], [tick(OPEN + 40), tick(ONE + 10), tick(ONE + 16), tick(ONE + 22), tick(ONE + 28)]);

/* ---------- 13. /check on a contract in Telegram ---------- */

const ASK = "/check 0x6202f3ae9b9043ca03f33e51b757f9f8d9602b52";
const VERDICT = <>Copycat radar: Official. @sottomarketxyz shows this contract.</>;
const OpenCheck: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#9EC48A", overflow: "hidden", backgroundImage: "radial-gradient(rgba(255,255,255,.22) 3px, transparent 3px)", backgroundSize: "44px 44px" }}>
    <div style={{ position: "absolute", left: 70, top: 100, padding: "20px 44px 34px 34px", background: C.cream, borderRadius: 34 }}><Type size={150}>New launch in chat?</Type><Type size={150} sun={ALL}>Ask the bot.</Type></div>
    <div style={{ position: "absolute", left: 160, top: 640, maxWidth: 1100, padding: "26px 40px", borderRadius: 30, background: "#E2F7CB", fontFamily: MONO, fontSize: 40, color: INK, boxShadow: "0 6px 0 rgba(0,0,0,.1)" }}>{typed(f, 6, "/check 0x6202f3ae…2b52", 1.2)}</div>
    <Coin f={f - 40} x={1600} y={760} size={220} lean={-0.4} glow="rgba(20,60,20,.35)" />
  </AbsoluteFill>
);
const CHECK_MSGS: Msg[] = [{ at: OPEN - 8, who: "Sam", text: "sotto just launched, is it theirs?" }, { at: OPEN + 10, who: "Sam", text: ASK }, { at: OPEN + 34, who: BOT, text: VERDICT }];
const CheckOne: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={OPEN} a="Paste a contract," b="get the verdict." chip="First line of the answer" dark>
    <Stand f={f} at={OPEN - 6} x={500} y={230} w={920} h={800} turn={-3 + (f - OPEN) / 30}><Chat f={f} msgs={CHECK_MSGS} w={920} h={800} /></Stand>
  </Room>
);
const CheckTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="Four answers," b="each with its reason." chip="Add the bot to your group">
    <Pill x={180} y={420} scale={pop(f, ONE + 10, 12)} turn={-4} bg="#0E2219" color={C.green}>Official</Pill>
    <Pill x={640} y={540} scale={pop(f, ONE + 16, 12)} turn={3} bg={C.amber}>Borrowed logo</Pill>
    <Pill x={1180} y={420} scale={pop(f, ONE + 22, 12)} turn={-2} bg={C.rose} color={C.cream}>Copycat</Pill>
    <Pill x={560} y={720} scale={pop(f, ONE + 28, 12)} turn={2} bg={C.ink} color={C.cream}>Not confirmed</Pill>
  </Room>
);
const CheckBot = make(OpenCheck, ({ f }) => (f < ONE ? <CheckOne f={f} /> : <CheckTwo f={f} />), () => null, ["shader:silk:56", "New launch in chat?", "Ask the bot."], [tick(OPEN + 10), ["boom", OPEN + 34, 0.4], tick(ONE + 10), tick(ONE + 16), tick(ONE + 22), tick(ONE + 28)]);

/* ---------- 14. A launch wearing your X picture: your Telegram group hears it ---------- */

const LIFTED = <><b>Orbit</b>: a new launch on Robinhood Chain uses your X profile picture as its logo.<br />Orbit Inu ($ORBI) <code>0x4f1e…a02c</code>, lists @orbit_inu<br />See it on the radar: lumeo.technology/radar?q=0x4f1e…</>;
const Face: React.FC<{ x: number; y: number; size: number; turn: number; fake?: boolean }> = ({ x, y, size, turn, fake }) => (
  <div style={{ position: "absolute", left: x, top: y, width: size, transform: `rotate(${turn}deg)`, textAlign: "center" }}>
    <div style={{ width: size, height: size, borderRadius: 999, background: `conic-gradient(from 30deg, ${C.amber}, ${C.ember}, ${C.rose}, ${C.violet}, ${C.amber})`, display: "grid", placeItems: "center", boxShadow: shadow, border: `10px solid ${fake ? C.rose : C.cream}` }}><span style={{ fontFamily: LIGHT, fontWeight: 700, fontSize: size * 0.45, color: C.cream }}>O</span></div>
    <span style={{ display: "inline-block", marginTop: 26, fontFamily: MONO, fontSize: 36, color: fake ? C.rose : C.cream }}>{fake ? "$ORBI, new launch" : "@orbit on X"}</span>
  </div>
);
const OpenLifted: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#1A0D16", overflow: "hidden" }}>
    <At x={90} y={100}><Type size={140} color={C.cream}>Someone took your logo?</Type><Type size={140} sun={ALL}>You hear it first.</Type></At>
    <Face x={300} y={520} size={300} turn={-4} />
    <Face x={820} y={520 + (1 - io(f, 6, 30)) * 300} size={300} turn={5} fake />
    <Coin f={f - 40} x={1600} y={760} size={220} lean={-0.4} glow="rgba(224,52,140,.35)" />
  </AbsoluteFill>
);
const LiftOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="The radar compares" b="every logo." chip="Your X picture on someone's launch" dark><Big f={f} at={OPEN} src="u5-lifted.png" y={260} h={680} /></Room>;
const LiftTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="Your group gets" b="the message." chip="For claimed brands with Brand alarm">
    <Stand f={f} at={ONE - 6} x={500} y={230} w={920} h={800} turn={3 - (f - ONE) / 30}><Chat f={f} msgs={[{ at: ONE - 10, who: "Maya", text: "gm" }, { at: ONE + 14, who: BOT, text: LIFTED }]} w={920} h={800} /></Stand>
  </Room>
);
const LogoAlarm = make(OpenLifted, ({ f }) => (f < ONE ? <LiftOne f={f} /> : <LiftTwo f={f} />), () => null, ["shader:twist:30", "Someone took your logo?", "You hear it first."], [tick(OPEN + 40), ["boom", ONE + 14, 0.4], tick(ONE + 40)]);

/* ---------- 15. Pixel share: the day's count in the tab, and drawing that comes back by itself ---------- */

const TabStrip: React.FC<{ f: number; y: number; titles: string[]; scale?: number }> = ({ f, y, titles, scale = 1 }) => (
  <div style={{ position: "absolute", left: 960, top: y, transform: `translateX(-50%) scale(${scale})`, display: "flex", gap: 6, padding: "16px 16px 0", borderRadius: "26px 26px 0 0", background: "#251B55", boxShadow: shadow }}>
    {titles.map((t, i) => (
      <span key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "20px 30px", borderRadius: "18px 18px 0 0", background: i === 0 ? "#120C2E" : "transparent", fontFamily: LIGHT, fontWeight: 600, fontSize: 36, color: i === 0 ? C.cream : C.muted, opacity: io(f, 4 + i * 6, 14 + i * 6) }}>
        <i style={{ width: 22, height: 22, borderRadius: 6, background: i === 0 ? C.amber : "#3A2F70" }} />{t}
      </span>
    ))}
  </div>
);
const OpenTab: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#120C2E", overflow: "hidden" }}>
    <At x={90} y={100}><Type size={140} color={C.cream}>Which tab is drawing?</Type><Type size={140} sun={ALL}>The title tells you.</Type></At>
    <TabStrip f={f} y={560} titles={[`(${Math.min(12, 9 + Math.floor(f / 14))}) Drawing · Lumeo`, "Inbox", "Docs"]} />
    <Coin f={f - 40} x={1640} y={860} size={190} lean={-0.4} glow="rgba(255,120,40,.4)" />
  </AbsoluteFill>
);
const TabOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="Today's count," b="kept in your browser." chip="Resets each day, UTC" dark><Big f={f} at={OPEN} src="pixels-on.png" y={240} h={720} pad={20} /></Room>;
const TabTwo: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={ONE} a="Reload or come back:" b="it starts again." chip="A dropped line retries in 30 s"><Big f={f} at={ONE} src="pixels-resumed.png" x={290} w={1340} y={250} turn={3} pad={20} /></Room>;
const TabCount = make(OpenTab, ({ f }) => (f < ONE ? <TabOne f={f} /> : <TabTwo f={f} />), () => null, ["shader:silk:40", "Leave it on.", "It keeps drawing."], [tick(OPEN + 40), ["click", ONE + 20, 0.5], tick(ONE + 40)]);

/* ---------- 16. A live badge for a project's own site ---------- */

const OpenBadge: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}><Grid />
    <At x={90} y={110}><Type size={150}>Prove it on your site.</Type><Type size={150} sun={ALL}>One live badge.</Type></At>
    <div style={{ position: "absolute", left: 160, top: 640, transform: `rotate(-3deg) scale(${pop(f, 8, 12)})`, transformOrigin: "left center", filter: "drop-shadow(0 30px 40px rgba(60,25,10,.35))" }}><Img src={A("u7-badge.svg")} style={{ height: 76 }} /></div>
    <Coin f={f - 40} x={1620} y={780} size={220} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const BadgeOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="Every Hub page" b="has one." chip="Copy the HTML, paste it" dark><Big f={f} at={OPEN} src="u7-box.png" x={560} w={800} y={230} h={760} /></Room>;
const BadgeTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="It reads the page," b="so it stays true." chip="Claimed once the team proves it">
    {([["Unclaimed", "u7-unclaimed.svg", 400], ["Official, unclaimed", "u7-badge.svg", 620]] as const).map(([k, src, y], i) => (
      <div key={k} style={{ position: "absolute", left: 960, top: y, transform: `translateX(-50%) scale(${pop(f, ONE + 12 + i * 12, 12)})` }}><Img src={A(src)} style={{ height: 96 }} /></div>
    ))}
  </Room>
);
const SiteBadge = make(OpenBadge, ({ f }) => (f < ONE ? <BadgeOne f={f} /> : <BadgeTwo f={f} />), () => null, ["shader:glass:12", "Prove it on your site.", "One live badge."], [tick(OPEN + 40), tick(ONE + 12), tick(ONE + 24), tick(ONE + 36)]);

/* ---------- 17. The welcome kit on a claimed page (drawn by the site's own code, in a sample kit) ---------- */

const OCEAN = starter("ocean");
const WELCOME = chainVisuals(OCEAN, { token: "0x" + "4".repeat(40), name: "Orbit", symbol: "ORB", site: "orbit.xyz", line: "Our official page is live", market: null });
const Vis: React.FC<{ i: number; w: number }> = ({ i, w }) => {
  const v = WELCOME[i];
  return <div style={{ width: w, aspectRatio: `${v.layout.width} / ${v.layout.height}`, borderRadius: 18, overflow: "hidden", boxShadow: shadow }}><LayoutSvg layout={v.layout} logoSrc={OCEAN.logo.src} bg={{ imageUrl: null, palette: colorsOf(OCEAN), seed: 3 }} label={v.label} /></div>;
};
const OpenWelcome: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: colorsOf(OCEAN)[0], overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 70, top: 90, padding: "20px 44px 34px 34px", background: C.cream, borderRadius: 34 }}><Type size={140}>Claimed your page?</Type><Type size={140} sun={ALL}>Your post is ready.</Type></div>
    <div style={{ position: "absolute", left: 140, top: 560, transform: `rotate(-4deg) translateY(${(1 - io(f, 4, 26)) * 400}px)` }}><Vis i={0} w={760} /></div>
    <div style={{ position: "absolute", left: 980, top: 500, transform: `rotate(5deg) translateY(${(1 - io(f, 10, 32)) * 500}px)` }}><Vis i={2} w={420} /></div>
    <Coin f={f - 40} x={1640} y={820} size={200} lean={-0.4} glow="rgba(0,0,0,.4)" />
  </AbsoluteFill>
);
const WelOne: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={OPEN} a="Five visuals" b="in your own kit." chip="Post, story, square, X banner" dark>
    <Stand f={f} at={OPEN - 6} x={150} y={300} w={980} h={560} turn={-4 + (f - OPEN) / 30}><Vis i={0} w={980} /></Stand>
    <Stand f={f} at={OPEN + 6} x={1180} y={260} w={360} h={640} turn={5 - (f - OPEN) / 30}><Vis i={1} w={360} /></Stand>
    <Stand f={f} at={OPEN + 14} x={1450} y={560} w={380} h={380} turn={-6}><Vis i={2} w={380} /></Stand>
  </Room>
);
const POST = "Our official page on the Robinhood Chain Hub is live: the contract, our links and our brand kit in one place. If a token uses the Orbit name, it shows up there.";
const WelTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="And the words" b="to post with them." chip="Copy the post">
    <Stand f={f} at={ONE - 6} x={360} y={290} w={1200} h={560} turn={3 - (f - ONE) / 30}>
      <div style={{ ...DARK, padding: "50px 60px", fontFamily: LIGHT, fontSize: 44, lineHeight: 1.4, color: C.cream }}>{typed(f, ONE + 6, POST, 3)}<div style={{ marginTop: 30, fontFamily: MONO, fontSize: 30, color: C.muted }}>lumeo.technology/hub/robinhood/0x…</div></div>
    </Stand>
  </Room>
);
const WelcomeKit = make(OpenWelcome, ({ f }) => (f < ONE ? <WelOne f={f} /> : <WelTwo f={f} />), () => null, ["shader:silk:22", "Claim your page.", "Post the news."], [tick(OPEN + 40), ["scan", ONE + 8, 0.3], tick(ONE + 40)]);

/* ---------- 18. The Monday message carries the copycat radar's week ---------- */

const WEEK_MSG = <><b>Orbit&apos;s week on Lumeo</b><br /><br />No new token used the name this week.<br /><br />Pictures holders drew for brands: <b>4</b><br /><br /><b>Copycat radar, all of Robinhood Chain</b><br />Launches flagged: <b>5</b> (3 borrowed logo, 2 copycat)<br />Marked Official: <b>3</b><br />Every one: lumeo.technology/radar</>;
const OpenWeek: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.amber, overflow: "hidden" }}>
    <At x={90} y={110}><Type size={150}>Every Monday,</Type><Type size={150} color={C.cream}>the copycat week.</Type></At>
    <div style={{ position: "absolute", left: 180, top: 560, width: 520, height: 420, borderRadius: 40, background: C.cream, boxShadow: shadow, transform: `rotate(-5deg) translateY(${(1 - io(f, 4, 24)) * 300}px)`, overflow: "hidden" }}>
      <div style={{ height: 110, background: C.rose, display: "grid", placeItems: "center", fontFamily: LIGHT, fontWeight: 700, fontSize: 56, color: C.cream, letterSpacing: "0.1em" }}>MON</div>
      <div style={{ display: "grid", placeItems: "center", height: 310 }}><Type size={190}>14:00</Type></div>
    </div>
    <Pill x={780} y={760} turn={4} bg={C.ink} color={C.cream} scale={pop(f, 20, 12)}>UTC, in your Telegram group</Pill>
    <Coin f={f - 40} x={1640} y={480} size={220} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const WeekOne: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={OPEN} a="Your brand's week," b="then the chain's." chip="Groups with Brand alarm on" dark>
    <Stand f={f} at={OPEN - 6} x={500} y={210} w={920} h={830} turn={-3 + (f - OPEN) / 30}><Chat f={f} msgs={[{ at: OPEN + 10, who: BOT, text: WEEK_MSG }]} w={920} h={830} /></Stand>
  </Room>
);
const WeekTwo: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={ONE} a="Every launch," b="on the radar." chip="Each one listed on /radar"><Big f={f} at={ONE} src="u9-radar.png" x={290} w={1340} y={250} turn={3} /></Room>;
const WeeklyRadar = make(OpenWeek, ({ f }) => (f < ONE ? <WeekOne f={f} /> : <WeekTwo f={f} />), () => null, ["shader:orbit:12", "Every Monday,", "the copycat week."], [["boom", OPEN + 10, 0.4], tick(OPEN + 40), tick(ONE + 40)]);

/* ---------- 19. Each helper's record of what their browser drew ---------- */

const OpenRecord: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <At x={90} y={110}><Type size={140} color={C.cream}>Every picture you drew,</Type><Type size={140} sun={ALL}>on your record.</Type></At>
    <div style={{ position: "absolute", left: 200, top: 520 - (1 - io(f, 2, 40)) * 100, width: 760, padding: "40px 46px", background: C.cream, borderRadius: 8, boxShadow: shadow, transform: "rotate(-4deg)", fontFamily: MONO, fontSize: 30, lineHeight: 1.8, color: INK, clipPath: `inset(0 0 ${(1 - io(f, 2, 40)) * 100}% 0)` }}>
      {["RECEIPT e0010641", "Scene, square · Lumeo", "Done", "Dec 16, 06:26 AM UTC", "─────────────", "RECEIPT 77f7bcc1", "Phone wallpaper · Lumeo", "Done"].map((l) => <div key={l}>{l}</div>)}
    </div>
    <Coin f={f - 40} x={1560} y={780} size={230} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);
const RecOne: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={OPEN} a="When, which brand," b="what came of it." chip="On /pixels, signed in" dark><Big f={f} at={OPEN} src="record.png" y={260} h={680} pad={24} /></Room>;
const RecTwo: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={ONE} a="Download it" b="as a CSV." chip="A record of help. Nothing is paid from it.">
    <Stand f={f} at={ONE - 6} x={330} y={280} w={1260} h={560} turn={3 - (f - ONE) / 30}>
      <Pane size={30}>{`receipt,picture,brand,check,outcome,drawn_at_utc
"e0010641-…","scene","Lumeo","no","done","2026-12-16T06:26…"
"77f7bcc1-…","phone","Lumeo","no","done","2026-12-16T06:26…"
"113fe699-…","desktop","Lumeo","no","done","2026-12-16T06:26…"`}</Pane>
    </Stand>
  </Room>
);
const HelperRecord = make(OpenRecord, ({ f }) => (f < ONE ? <RecOne f={f} /> : <RecTwo f={f} />), () => null, ["shader:silk:12", "Every picture you drew,", "on your record."], [tick(OPEN + 40), ["click", ONE + 10, 0.5], tick(ONE + 40)]);


/* ---------- Start here: four ways to use Lumeo today, each shown on the real page ---------- */

const WAYS4: [string, string, string][] = [["1", "Check a launch", C.green], ["2", "Ask the bot", "#9EC48A"], ["3", "Claim your page", C.amber], ["4", "Lend your browser", C.violet]];
const OpenStart: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}><Grid />
    <At x={90} y={100}><Type size={150}>Four ways to start</Type><Type size={150} sun={ALL}>with Lumeo today.</Type></At>
    {WAYS4.map(([n, k, c], i) => (
      <div key={n} style={{ position: "absolute", left: 120 + (i % 2) * 560, top: 560 + Math.floor(i / 2) * 200, display: "flex", alignItems: "center", gap: 26, padding: "26px 44px 26px 26px", borderRadius: 99, background: C.ink, boxShadow: shadow, transform: `rotate(${[-3, 2, 2, -2][i]}deg) scale(${pop(f, 4 + i * 6, 12)})`, whiteSpace: "nowrap" }}>
        <span style={{ width: 84, height: 84, borderRadius: 99, background: c, display: "grid", placeItems: "center", fontFamily: LIGHT, fontWeight: 700, fontSize: 48, color: INK }}>{n}</span>
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 50, color: C.cream }}>{k}</span>
      </div>
    ))}
    <Coin f={f - 40} x={1650} y={760} size={230} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const S1 = 62, S2 = S1 + 96, S3 = S2 + 96, S4 = S3 + 96, S_SAID = S4 + 96;
const Step: React.FC<{ n: string; c: string }> = ({ n, c }) => <span style={{ position: "absolute", left: 110, top: 900, width: 120, height: 120, borderRadius: 99, background: c, display: "grid", placeItems: "center", fontFamily: LIGHT, fontWeight: 700, fontSize: 70, color: INK, boxShadow: shadow }}>{n}</span>;
const St1: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={S1} a="Check any launch" b="on the radar." chip="lumeo.technology/radar" dark><Step n="1" c={C.green} /><Big f={f} at={S1} src="u1-search.png" y={240} h={720} /></Room>;
const St2: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={S2} a="Ask the bot" b="in your group." chip="/check and a contract"><Step n="2" c="#9EC48A" />
    <Stand f={f} at={S2 - 6} x={500} y={230} w={920} h={800} turn={3 - (f - S2) / 30}><Chat f={f} msgs={[{ at: S2 - 4, who: "Sam", text: "sotto just launched, is it theirs?" }, { at: S2 + 8, who: "Sam", text: ASK }, { at: S2 + 28, who: BOT, text: VERDICT }]} w={920} h={800} /></Stand>
  </Room>
);
const St3: React.FC<{ f: number }> = ({ f }) => (
  <Room f={f} at={S3} a="Claim your brand's" b="Hub page." chip="DNS, an X post, GitHub or the launch wallet" dark><Step n="3" c={C.amber} />
    <Stand f={f} at={S3 - 6} x={700} y={250} w={520} h={600} turn={-4 + (f - S3) / 30}><div style={{ ...DARK, padding: 30 }}><Shot src="hub-claim.png" /></div></Stand>
  </Room>
);
const St4: React.FC<{ f: number }> = ({ f }) => <Room f={f} at={S4} a="Lend a tab" b="to draw for brands." chip="For wallets holding 1M $LUMEO"><Step n="4" c={C.violet} /><Big f={f} at={S4} src="pixels-on.png" x={290} w={1340} y={250} turn={3} pad={20} /></Room>;
const StartHere = film(S_SAID + 54, [S1, S2, S3, S4, S_SAID], [tick(S1 + 40), tick(S2 + 8), ["boom", S2 + 28, 0.4], ["click", S3 + 30, 0.5], tick(S3 + 40), tick(S4 + 40)],
  ({ f }) => <OpenStart f={f + 40} />,
  ({ f }) => (f < S2 ? <St1 f={f} /> : f < S3 ? <St2 f={f} /> : f < S4 ? <St3 f={f} /> : f < S_SAID ? <St4 f={f} /> : <Said f={f - S_SAID} src="shader:silk:56" a="Pick one." b="Start today." />));

export const TECH = { StartHere,  RadarSearch, HubMark, RadarFeed, CheckBot, LogoAlarm, TabCount, SiteBadge, WelcomeKit, WeeklyRadar, HelperRecord };
