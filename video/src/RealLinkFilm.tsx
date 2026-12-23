import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin, Lines, lin } from "./RealShared";
import takes from "./real-snap-print-link-takes.json";

/**
 * Link in bio (/link), from real takes of the live site (scripts/record-real-snap-print-link.mjs): a made-up kit (Halden: plum, marigold,
 * an H whose crossbar is a hairline) gets a page with three links to made-up .example addresses; it is laid out as a
 * stack, cards and a poster; and the page opens from its link alone on a phone with nothing stored, each button showing
 * the address it opens. 25 s at 30 frames a second, 120 beats a minute.
 * Its look is "the link wall": a pale porcelain ground whose texture is the page's own link, the characters the live site
 * made for this page set in faint mono rows that drift past each other, lit from above with a falloff, grain and a soft
 * vignette; the editor in a glossy black window at about 70% of the frame and the page on a glossy black phone; marigold
 * rings on each address; a slow push with parallax; springs with a little overshoot; and every cut is a marigold pill
 * that stretches to fill the frame. The glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes.link as unknown as {
  href: string; build: Record<string, number>; layouts: Record<string, number>;
  visitor: Record<string, number>; hosts: { text: string; x: number; y: number; w: number; h: number }[];
};
export const LINK_FRAMES = 750;
export const LINK_CUTS = [0, 105, 375, 505, 665];
const PILL = 18;
export const BUILD_RATE = 1.78, LAYOUT_RATE = 1.5, VISIT_RATE = 0.9;
// a mark is logged as the pointer sets off; the click (or the hover) lands this many frames of the take later
export const CLICK = 22;
export const LINKS = [["Website", "halden.example"], ["Read the docs", "docs.halden.example/start"], ["Journal", "halden.example/journal"]] as const;
const INK = "#1B1430", MARI = "#F2B84B", MUTED = "rgba(27,20,48,.6)", TINT = "rgba(40,24,70,.22)";
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
const HASH = T.href.split("#")[1] ?? "";

/* ---------------- the wall ---------------- */
/** The page's own link, set in rows of faint mono, each row drifting its own way. */
const LinkWall: React.FC<{ f: number; dim?: number }> = ({ f, dim = 1 }) => (
  <div style={{ position: "absolute", inset: -60, overflow: "hidden", WebkitMaskImage: "radial-gradient(ellipse 75% 80% at 55% 38%, #000 0%, rgba(0,0,0,.4) 62%, transparent 100%)", maskImage: "radial-gradient(ellipse 75% 80% at 55% 38%, #000 0%, rgba(0,0,0,.4) 62%, transparent 100%)" }}>
    {Array.from({ length: 22 }, (_, r) => {
      const dir = r % 2 ? 1 : -1, off = ((r * 137) % HASH.length) | 0, text = (HASH.slice(off) + "  ·  lumeo.technology/link#" + HASH).repeat(2);
      return <div key={r} style={{ position: "absolute", left: -400 + dir * f * (0.5 + (r % 3) * 0.25), top: r * 54, whiteSpace: "nowrap", fontFamily: MONO, fontSize: 30, letterSpacing: "0.04em", color: `rgba(27,20,48,${0.055 * dim})` }}>{text}</div>;
    })}
  </div>
);
const Wall: React.FC<{ f: number; at?: string; children?: React.ReactNode }> = ({ f, at = "56% 34%", children }) => (
  <Ground base="#E9E4EF" light="#FFFFFF" edge="#C9C0D6" at={at} grain={0.07} vignette={0.2}>
    <LinkWall f={f} />
    {children}
  </Ground>
);

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number; x?: number; y?: number }> = ({ f, kicker, lines, from, out, size = 60, x = 96, y = 50 }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={20} color="#B07A12">{kicker}</Mono></div>
    <div style={{ marginTop: 10 }}><Lines f={f} lines={lines} size={size} from={from + 3} out={out} color={INK} shadow="0 8px 28px rgba(60,40,100,.14)" sun="none" /></div>
  </div>
);

/* ---------------- the window and the phone ---------------- */
const SW = 1300, SH = (SW * 9) / 16, PAD = 10, BAR = 48;
const WIN = { w: SW + PAD * 2, h: SH + PAD + BAR };
const blackGloss = (k = 1): React.CSSProperties => ({
  background: "linear-gradient(172deg, #2E2B36 0%, #15131A 40%, #08070A 100%)",
  boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(255,255,255,.08), 0 0 0 1px rgba(0,0,0,.5), ${lift(TINT, k)}`,
});
const Window: React.FC<{ children: React.ReactNode; sheen?: number; url?: string }> = ({ children, sheen = -1, url = "lumeo.technology/link" }) => (
  <div style={{ position: "relative", width: WIN.w, height: WIN.h, borderRadius: 24, ...blackGloss(1.1) }}>
    <TopLight strength={0.07} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: BAR, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", left: 20, display: "flex", gap: 9 }}>{[0, 1, 2].map((i) => <div key={i} style={{ width: 12, height: 12, borderRadius: 99, background: i === 0 ? MARI : "linear-gradient(180deg, #4A4652, #26232B)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)" }} />)}</div>
      <div style={{ padding: "6px 22px", borderRadius: 99, background: "rgba(255,255,255,.07)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.5)", fontFamily: MONO, fontSize: 17, color: "rgba(255,255,255,.72)" }}>{url}</div>
    </div>
    <div style={{ position: "absolute", left: PAD, top: BAR, width: SW, height: SH, borderRadius: 12, overflow: "hidden", background: "#0b0a0a" }}>
      {children}
      {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.1} width={18} />}
    </div>
  </div>
);
const Take: React.FC<{ name: string; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
);
// the phone take is 430 x 932 CSS px at 2x; the screen shows its top 430 x 820
const PW = 430, PH = 820, PK = 1.15;
export const PHONE = { w: PW * PK + 36, h: PH * PK + 36 };
const Phone: React.FC<{ children: React.ReactNode; sheen?: number }> = ({ children, sheen = -1 }) => (
  <div style={{ position: "relative", width: PHONE.w, height: PHONE.h, borderRadius: 70, ...blackGloss(1.2) }}>
    <div style={{ position: "absolute", inset: 5, borderRadius: 65, boxShadow: "inset 0 0 0 2px rgba(255,255,255,.07)" }} />
    <div style={{ position: "absolute", left: 18, top: 18, width: PW * PK, height: PH * PK, borderRadius: 54, overflow: "hidden", background: INK }}>
      {children}
      {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.12} width={16} />}
      <div style={{ position: "absolute", left: "50%", top: 12, width: 120, height: 34, marginLeft: -60, borderRadius: 99, background: "#000" }} />
    </div>
  </div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120);
  return (
    <Wall f={f} at="74% 32%">
      <Push p={p} to={1.06} at="74% 34%">
        <CoinShadow x={1490} y={330} size={250} color="rgba(40,20,80,.35)" />
        <Coin x={1490} y={330} size={250} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color="#B07A12">Lumeo · link in bio</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Lines f={f} lines={["Scam links love link-in-bio pages,", "because nobody can see where a button goes."]} size={80} from={4} color={INK} shadow="0 10px 30px rgba(60,40,100,.16)" sun="none" /></div>
    </Wall>
  );
};

/* ---------------- 2. the page, built from the kit ---------------- */
const BX = 540, BY = 258;
const b = (k: string) => Math.round((T.build[k] ?? 0) / BUILD_RATE);
/** When the button words of link i are typed out (50 ms a letter after the click). */
export const wordsDone = (i: number) => Math.round((T.build[`words${i}`] + CLICK + 5 + LINKS[i][0].length * 1.5) / BUILD_RATE);
const Build: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 270), win = after(f, 0, 120, 16), second = Math.round((T.build.url0 + CLICK) / BUILD_RATE);
  return (
    <Wall f={f + 105} at="58% 46%">
      <Push p={p} to={1.045} at="30% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: BX, top: BY + (1 - win) * 120, opacity: Math.min(1, win * 1.6) }}><Window sheen={lin(f, 10, 44)}><Take name="build" rate={BUILD_RATE} /></Window></div>
        </Layer>
        <Layer p={p} depth={1.35}>
          {/* each link as it lands: the button words, and the address it opens */}
          <div style={{ position: "absolute", left: 134, top: 372, width: 380 }}>
            {LINKS.map(([w, h], i) => {
              const on = after(f, wordsDone(i), 190, 13);
              return (
                <div key={w} style={{ position: "relative", marginBottom: 16, padding: "14px 22px", borderRadius: 999, background: `linear-gradient(180deg, #F8D27E, ${MARI} 55%, #D99A22)`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.7), inset 0 -2px 0 rgba(120,70,0,.25), ${lift(TINT, 0.5)}`, opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * -90}px) scale(${0.9 + 0.1 * on})`, transformOrigin: "left center" }}>
                  <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK }}>{w}</div>
                  <div style={{ fontFamily: MONO, fontSize: 17, color: "rgba(27,20,48,.72)" }}>{h}</div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Kit Halden · one line, three links" lines={["Your links,", "drawn in your kit."]} from={4} out={second - 8} />
      {f >= second - 8 && <Head f={f} kicker="Under every button" lines={["The address", "it really opens."]} from={second - 6} />}
    </Wall>
  );
};

/* ---------------- 3. three layouts ---------------- */
const LX = 56, LY = 258;
const l = (k: string) => Math.round(((T.layouts[k] ?? 0) + CLICK) / LAYOUT_RATE);
const Layouts: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 150);
  const NAMES = [["Card", "Cards"], ["Poster", "Poster"], ["Stack", "Stack"]] as const;
  const now = NAMES.reduce((k, [m], i) => (f >= l(m) + 2 ? i : k), -1);
  return (
    <Wall f={f + 375} at="40% 46%">
      <Push p={p} to={1.04} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: LX, top: LY }}><Window sheen={lin(f, 8, 40)}><Take name="layouts" rate={LAYOUT_RATE} /></Window></div>
        </Layer>
        <Layer p={p} depth={1.3} dx={-60}>
          <div style={{ position: "absolute", left: LX + WIN.w + 44, top: LY + 60 }}>
            {NAMES.map(([m, name], i) => {
              const act = i === now, on = after(f, 4 + i * 5, 190, 14), lit = act ? after(f, l(m) + 2, 260, 14) : 0;
              return (
                <div key={m} style={{ display: "flex", alignItems: "center", gap: 16, height: 110, opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * 60 + lit * 12}px)` }}>
                  <div style={{ width: 18, height: 18, borderRadius: 99, background: act ? MARI : "transparent", boxShadow: act ? `0 0 0 6px rgba(242,184,75,.25)` : `inset 0 0 0 2px rgba(27,20,48,.3)` }} />
                  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: act ? 62 : 48, letterSpacing: "-0.04em", color: act ? INK : "rgba(27,20,48,.38)" }}>{name}</div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Layout · pattern" lines={["A stack, cards", "or a poster."]} from={6} />
    </Wall>
  );
};

/* ---------------- 4. the page from its link alone ---------------- */
const VX = 1250, VY = 50, VIN = 0;
// on the phone the pointer only glides (no click): it reaches a button about this many frames after its mark
const HOVER = 10;
const v = (k: string) => Math.round(((T.visitor[k] ?? 0) + HOVER - VIN) / VISIT_RATE);
const Visitor: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 175), ph = after(f, 0, 110, 15);
  const hover = [0, 1, 2].reduce((k, i) => (f >= v(`hover${i}`) ? i : k), -1);
  const shown = T.href.length; // the count the editor gives: the whole link
  return (
    <Wall f={f + 505} at="64% 40%">
      <Push p={p} to={1.04} at="70% 50%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: VX, top: VY + (1 - ph) * 200, opacity: Math.min(1, ph * 1.6) }}>
            <Phone sheen={lin(f, 12, 50)}>
              <OffthreadVideo src={staticFile("rec/real/visitor.mp4")} trimBefore={VIN} playbackRate={VISIT_RATE} muted style={{ position: "absolute", left: 0, top: 0, width: PW * PK, height: 932 * PK }} />
            </Phone>
            {/* a plum ring around the address under the button the pointer is on (marigold would vanish on the button) */}
            {T.hosts.map((h, i) => {
              const on = i === hover ? after(f, v(`hover${i}`), 220, 12) : 0;
              return on > 0.01 && <div key={i} style={{ position: "absolute", left: 18 + (h.x - 8) * PK, top: 18 + (h.y - 3) * PK, width: (h.w + 16) * PK, height: (h.h + 6) * PK, borderRadius: 10, boxShadow: `0 0 0 ${3 * on}px ${INK}, 0 0 0 ${6 * on}px rgba(255,255,255,.9), 0 10px 26px rgba(27,20,48,${0.45 * on})`, transform: `scale(${0.92 + 0.08 * on})` }} />;
            })}
          </div>
        </Layer>
        <Layer p={p} depth={1.3}>
          {/* the link itself, as a ticket: all of the page is in these characters */}
          <div style={{ position: "absolute", left: 96, top: 330, width: 900, padding: "30px 34px", borderRadius: 30, ...blackGloss(0.8), opacity: Math.min(1, after(f, 14) * 2), transform: `translateY(${(1 - after(f, 14)) * 40}px)` }}>
            <TopLight strength={0.08} />
            <Mono size={17} color="rgba(255,255,255,.55)">The whole page, in its link</Mono>
            <div style={{ marginTop: 16, height: 236, overflow: "hidden", fontFamily: MONO, fontSize: 19, lineHeight: 1.42, color: "rgba(255,255,255,.5)", wordBreak: "break-all", WebkitMaskImage: "linear-gradient(180deg, #000 60%, transparent)", maskImage: "linear-gradient(180deg, #000 60%, transparent)" }}>
              <span style={{ color: MARI }}>lumeo.technology/link#</span>{HASH.slice(0, Math.round(io(f, 20, 90) * HASH.length))}
            </div>
            <div style={{ marginTop: 16, display: "flex", gap: 14, alignItems: "center" }}>
              <div style={{ padding: "10px 18px", borderRadius: 99, background: MARI, fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: INK }}>{Math.round(io(f, 20, 90) * shown).toLocaleString("en-US")} characters</div>
              <div style={{ fontFamily: TEXT, fontSize: 21, color: "rgba(255,255,255,.75)" }}>Nothing stored on a server.</div>
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Opened from the link alone" lines={["The page lives", "inside its link."]} from={6} />
    </Wall>
  );
};

/* ---------------- 5. the end card ---------------- */
const SHOTS_END = [["link-stack", "Stack"], ["link-card", "Cards"], ["link-poster", "Poster"]] as const;
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 85), pill = after(f, 22);
  return (
    <Wall f={f + 665} at="72% 34%">
      <Push p={p} to={1.04} at="74% 36%">
        <CoinShadow x={1640} y={300} size={200} color="rgba(40,20,80,.35)" />
        <Coin x={1640} y={300} size={200} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.01]} />
      </Push>
      <div style={{ position: "absolute", left: 96, top: 120 }}><Lines f={f} lines={["Every button", "shows where it goes."]} size={104} from={6} color={INK} shadow="0 10px 30px rgba(60,40,100,.16)" sun="none" /></div>
      <div style={{ position: "absolute", left: 104, top: 430, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center", ...blackGloss(0.6), color: "#FFFFFF", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.02em", padding: "22px 46px 26px", borderRadius: 999 }}>lumeo.technology/link</div>
      <div style={{ position: "absolute", left: 96, top: 600, display: "flex", gap: 30 }}>
        {SHOTS_END.map(([file, name], i) => {
          const on = after(f, 10 + i * 4, 170, 14);
          return (
            <div key={file} style={{ position: "relative", width: 552, height: 400, borderRadius: 26, overflow: "hidden", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 90 - f * 0.12 * (i % 2 ? 1 : 0.6)}px)`, boxShadow: `0 0 0 1px rgba(27,20,48,.12), ${lift(TINT, 0.7)}` }}>
              <Img src={staticFile(`rec/real/${file}.jpg`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 0%" }} />
              <TopLight strength={0.12} />
              <Sheen p={lin(f, 20 + i * 5, 50 + i * 5)} strength={0.12} width={20} />
              <div style={{ position: "absolute", left: 18, bottom: 16, padding: "6px 14px", borderRadius: 99, background: "rgba(0,0,0,.5)" }}><Mono size={16} color="rgba(255,255,255,.9)">{name}</Mono></div>
            </div>
          );
        })}
      </div>
    </Wall>
  );
};

/** The cut: a glossy marigold pill grows from the centre until it fills the frame, with the next shot inside it. */
const PillCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, PILL), k = first ? 1 : 1 - (1 - t) ** 3;
  // first across, then down: a pill that stretches into the frame
  const w = 260 + (1920 + 80 - 260) * Math.min(1, k * 1.5), h = 84 + (1080 + 80 - 84) * Math.max(0, (k - 0.25) / 0.75), x = 960 - w / 2, y = 540 - h / 2, r = Math.min(h / 2, 42 + (1 - k) * 400);
  return (
    <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `inset(${y}px ${1920 - x - w}px ${1080 - y - h}px ${x}px round ${r}px)` }}>
      {children}
      {k < 1 && <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: r, boxShadow: `inset 0 0 0 ${8 * (1 - k) + 3}px ${MARI}, inset 0 0 40px 10px rgba(242,184,75,${0.5 * (1 - k)})` }} />}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Build key="b" />, <Layouts key="l" />, <Visitor key="v" />, <End key="e" />];
export const RealLinkFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#E9E4EF", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (LINK_CUTS[i + 1] ?? LINK_FRAMES) - LINK_CUTS[i] + (i < SHOTS.length - 1 ? PILL : 0);
      return <Sequence key={i} from={LINK_CUTS[i]} durationInFrames={len}><PillCut first={i === 0}>{shot}</PillCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-link.wav")} />
  </AbsoluteFill>
);
