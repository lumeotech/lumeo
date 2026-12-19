import React from "react";
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";
import CALLS from "./radar-api-calls.json";

/**
 * Radar for bots and automation: 25 s, 16:9. Opens on a split of a bot's log (it acts on every new launch, and the radar's
 * calls land on them) and printout paper with the coin. Four chapters, each a window on the left and notes on the paper:
 * a real curl to /api/radar/check (replayed from src/radar-api-calls.json, the output as it came back), the feed in the
 * browser, the CORS header and the llms.txt entry, then the docs, the last two recorded from the live site
 * (scripts/record-radar-paste-api.mjs; clips in public/radar-paste/, not committed). The cut clears the frame row by row,
 * like a terminal. No prices, charts or buy buttons. Cuts on the beat (120 BPM).
 */
const T = { open: 120, check: 210, feed: 105, cors: 105, docs: 105, end: 105 };
export const RADAR_API_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const WIPE = 18, ROWS = 9, PAPER = "#F4F1EA", TERM = "#0E0D0C", SOFT = "#5F5A53";
const AT = new Date(CALLS[0].at), WHEN = `${AT.getUTCDate()} Dec ${AT.getUTCFullYear()}, ${String(AT.getUTCHours()).padStart(2, "0")}:${String(AT.getUTCMinutes()).padStart(2, "0")} UTC`;

/** Printout paper: soft bands and a row of feed holes down the right edge. */
const Printout: React.FC = () => (
  <AbsoluteFill style={{ background: `repeating-linear-gradient(180deg, rgba(20,18,17,.035) 0 54px, transparent 54px 108px), ${PAPER}` }}>
    {Array.from({ length: 20 }, (_, i) => <span key={i} style={{ position: "absolute", right: 22, top: 16 + i * 54, width: 16, height: 16, borderRadius: 99, background: "rgba(20,18,17,.1)" }} />)}
  </AbsoluteFill>
);

const SQ: Record<string, string> = { Copycat: "#F43F5E", "Borrowed logo": "#FBBF24" };
const LOG: [string, string][] = [["0x9f07…33be", "Copycat"], ["0x6f46…d809", "Copycat"], ["0x940f…98ba", "Copycat"], ["0xcb21…dd24", "Borrowed logo"]];

/** Frame 0 is the thumbnail: the log, the headline and the coin are in place; the radar's calls land from frame 24. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Printout />
      <div style={{ position: "absolute", left: 0, top: 0, width: 820, height: 1080, background: TERM, padding: "96px 0 0 70px", fontFamily: MONO, fontSize: 27, lineHeight: 1.5, color: "rgba(244,241,234,.86)" }}>
        <div style={{ color: C.ember, marginBottom: 40 }}>$ bot watch --chain robinhood</div>
        {LOG.map(([a, call], i) => {
          const p = Math.min(1, pop(f, 24 + i * 9, 13));
          return (
            <div key={a} style={{ display: "flex", alignItems: "center", gap: 22, height: 92 }}>
              <span>new launch</span><span style={{ color: "#fff" }}>{a}</span><span style={{ color: C.green }}>→ act</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 12px", borderRadius: 5, background: "rgba(255,255,255,.08)", fontSize: 21, color: "#fff", opacity: p, transform: `scale(${0.6 + 0.4 * p})` }}><span style={{ width: 12, height: 12, background: SQ[call] }} />{call}</span>
            </div>
          );
        })}
        <div style={{ marginTop: 20, width: 16, height: 30, background: f % 30 < 15 ? "rgba(244,241,234,.8)" : "transparent" }} />
      </div>
      <At x={890} y={110}>
        <Type size={104}>Bots act in seconds.</Type>
        <Type size={104} sun={ALL}>Who checks the logo?</Type>
      </At>
      <Coin f={f} x={1490} y={735} size={245} lean={-0.5} loses={false} glow="rgba(20,18,17,.45)" />
      <div style={{ position: "absolute", left: 900, bottom: 60, fontFamily: MONO, fontSize: 24, color: SOFT, letterSpacing: "0.03em" }}>bots and automation, check before acting</div>
    </AbsoluteFill>
  );
};

/** The cut: the next scene comes in row by row from the top, each row led by an ember cursor block. */
const Rows: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), h = 1080 / ROWS;
  const w = Array.from({ length: ROWS }, (_, i) => io(f, i * 1.1, i * 1.1 + 8) * 1920);
  if (w[ROWS - 1] >= 1920) return <AbsoluteFill>{children}</AbsoluteFill>;
  const pts = w.flatMap((x, i) => [`${x}px ${i * h}px`, `${x}px ${(i + 1) * h}px`]);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(0 0, ${pts.join(", ")}, 0 1080px)` }}>{children}</AbsoluteFill>
      {w.map((x, i) => (x > 0 && x < 1920 ? <span key={i} style={{ position: "absolute", left: x, top: i * h, width: 34, height: h, background: C.ember }} /> : null))}
    </AbsoluteFill>
  );
};

/** A window on the left: a terminal or a browser, with its title bar. */
const Window: React.FC<{ title: string; dark?: boolean; children: React.ReactNode }> = ({ title, dark = true, children }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 2, 20));
  return (
    <div style={{ position: "absolute", left: 60, top: 60, width: 1040, height: 960, borderRadius: 12, overflow: "hidden", background: dark ? TERM : "#fff", boxShadow: "0 40px 80px -36px rgba(20,18,17,.6), 0 0 0 2px rgba(20,18,17,.85)", transform: `translateY(${(1 - p) * 40}px)` }}>
      <div style={{ height: 48, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", background: dark ? "#1C1A19" : "#E9E5DE" }}>
        {[0, 1, 2].map((k) => <span key={k} style={{ width: 13, height: 13, borderRadius: 99, background: dark ? "rgba(255,255,255,.18)" : "rgba(20,18,17,.2)" }} />)}
        <span style={{ marginLeft: 14, fontFamily: MONO, fontSize: 19, color: dark ? "rgba(244,241,234,.6)" : SOFT }}>{title}</span>
      </div>
      <div style={{ position: "relative", height: 912, overflow: "hidden" }}>{children}</div>
    </div>
  );
};

/** Replays a real terminal session: each command typed, then its output as it came back. Lines matching `mark` light up. */
type Run = { cmd: string; out: string; at: number; type: number };
const Terminal: React.FC<{ runs: Run[]; mark?: (line: string) => number | null; scroll?: [number, number, number] }> = ({ runs, mark, scroll }) => {
  const f = useCurrentFrame(), y = scroll ? io(f, scroll[0], scroll[1]) * scroll[2] : 0;
  return (
    <div style={{ padding: "22px 28px", fontFamily: MONO, fontSize: 20, lineHeight: "29px", color: "rgba(244,241,234,.88)", whiteSpace: "pre-wrap", wordBreak: "break-all", transform: `translateY(${-y}px)` }}>
      {runs.map((r, k) => {
        if (f < r.at) return null;
        const typed = r.cmd.slice(0, Math.floor(io(f, r.at, r.at + r.type, 0, 1, ) * r.cmd.length));
        const shown = Math.max(0, Math.floor((f - r.at - r.type - 6) * 3));
        const lines = r.out.split("\n");
        return (
          <div key={k} style={{ marginBottom: 14 }}>
            <div><span style={{ color: C.ember }}>$ </span>{typed}{typed.length < r.cmd.length || shown === 0 ? <span style={{ background: "rgba(244,241,234,.8)" }}> </span> : null}</div>
            {lines.slice(0, shown).map((l, i) => {
              const at = mark?.(l) ?? null, on = at !== null ? io(f, at, at + 10) : 0;
              return <div key={i} style={{ background: `rgba(255,107,53,${0.22 * on})`, boxShadow: on ? `inset 5px 0 0 rgba(255,107,53,${on})` : "none", color: on ? "#fff" : undefined }}>{l || " "}</div>;
            })}
          </div>
        );
      })}
    </div>
  );
};

const Chapter: React.FC<{ n: number; kicker: string; a: string; b: string; notes: string[]; foot: string; children: React.ReactNode }> = ({ n, kicker, a, b, notes, foot, children }) => {
  const f = useCurrentFrame(), rise = (d: number) => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 16)) * 24}px)` });
  return (
    <AbsoluteFill>
      <Printout />
      {children}
      <div style={{ position: "absolute", left: 1170, top: 70, fontFamily: MONO, fontWeight: 500, fontSize: 170, lineHeight: 1, color: "transparent", WebkitTextStroke: `3px ${INK}`, ...rise(2) }}>{String(n).padStart(2, "0")}</div>
      <div style={{ position: "absolute", left: 1174, top: 290, fontFamily: MONO, fontWeight: 500, fontSize: 25, letterSpacing: "0.06em", color: C.ember, ...rise(6) }}>{kicker}</div>
      <At x={1164} y={340}>
        <div style={rise(9)}><Type size={70}>{a}</Type></div>
        <div style={rise(14)}><Type size={70} sun={ALL}>{b}</Type></div>
      </At>
      <div style={{ position: "absolute", left: 1174, top: 560, width: 640, display: "flex", flexDirection: "column", gap: 22 }}>
        {notes.map((t, i) => <div key={t} style={{ display: "flex", gap: 16, fontFamily: MONO, fontSize: 24, lineHeight: 1.4, color: INK, ...rise(20 + i * 6) }}><span style={{ color: C.ember }}>›</span>{t}</div>)}
      </div>
      <div style={{ position: "absolute", left: 1174, bottom: 60, fontFamily: MONO, fontSize: 19, color: SOFT, letterSpacing: "0.03em", ...rise(24) }}>{foot}</div>
    </AbsoluteFill>
  );
};

/** Which lines of the check answer light up, and when: the first result first, the other two after the scroll. */
const checkMark = (l: string) =>
  /"note"/.test(l) ? 52 : /"call" : "copycat"|"reason" : "Same logo|"name" : "Limen"/.test(l) ? 62 : /"call" : "official"|"status" : "unknown"|"reason" : "Its site/.test(l) ? 150 : null;

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20)), rise = (d: number) => ({ opacity: io(f, d, d + 14), transform: `translateY(${(1 - io(f, d, d + 18)) * 26}px)` });
  const lines = ["GET /api/radar/check?token=0x…", "GET /api/radar/feed?since=<cursor>"];
  return (
    <AbsoluteFill>
      <Printout />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 450, background: TERM, padding: "92px 0 0 96px", fontFamily: MONO }}>
        {lines.map((l, i) => {
          const s = 6 + i * 16, typed = l.slice(0, Math.floor(io(f, s, s + 14, 0, 1) * l.length));
          return <div key={l} style={{ fontSize: 50, lineHeight: 1.6, color: PAPER }}><span style={{ color: C.ember }}>$ </span>{typed}</div>;
        })}
        <div style={{ marginTop: 26, fontSize: 25, color: "rgba(244,241,234,.6)", letterSpacing: "0.03em", ...rise(30) }}>No key · CORS open · A call is not proof or advice.</div>
      </div>
      <div style={{ position: "absolute", left: 96, top: 560, display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.06em", color: INK, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
        lumeo<span style={{ fontFamily: MONO, fontSize: 84, letterSpacing: "0", color: C.ember }}>/ radar</span>
      </div>
      <div style={{ position: "absolute", left: 104, top: 760, ...rise(12) }}><Type size={48} color={SOFT}>bots and automation, check before acting</Type></div>
      <div style={{ position: "absolute", right: 110, top: 570, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 24 }}>
        <span style={{ padding: "18px 40px", borderRadius: 99, background: INK, color: PAPER, fontFamily: MONO, fontSize: 38, letterSpacing: "0.02em", ...rise(18) }}>lumeo.technology/radar</span>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 24px 8px 8px", borderRadius: 999, background: INK, ...rise(26) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 24, color: PAPER }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Clip timing: the second each recording starts from (set after recording). */
const CLIPS = { feed: 0.9, docs: 1.6 };

export const RadarApi: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let t = 0;
  const seq = (len: number, node: React.ReactNode, first = false) => {
    const from = t; t += len;
    return <Sequence from={from} durationInFrames={len + WIPE}>{first ? node : <Rows>{node}</Rows>}</Sequence>;
  };
  const total = RADAR_API_FRAMES, live = `Live · lumeo.technology · ${WHEN}`;
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {music && <Audio src={staticFile("audio/robinhood-chain-hub.wav")} volume={(f) => interpolate(f, [total - 24, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />}
      {seq(T.open, <Opening />, true)}
      {seq(T.check, (
        <Chapter n={1} kicker="GET /api/radar/check" a="Ask before acting." b="Up to 20 at once." notes={["status: checked, pending or unknown", "call, reason and the original", "A call is not proof or advice."]} foot={`A real call to lumeo.technology · ${WHEN}`}>
          <Window title="bash · curl"><Terminal runs={[{ cmd: CALLS[0].cmd, out: CALLS[0].out, at: 6, type: 28 }]} mark={checkMark} scroll={[108, 140, 760]} /></Window>
        </Chapter>
      ))}
      {seq(T.feed, (
        <Chapter n={2} kicker="GET /api/radar/feed" a="Follow new calls" b="with a cursor." notes={["since=now starts from the present", "send nextCursor back as since", "nothing skipped, nothing twice"]} foot={live}>
          <Window title="lumeo.technology/api/radar/feed?since=now" dark={false}>
            <OffthreadVideo src={staticFile("radar-paste/f-feed.mp4")} trimBefore={Math.round(CLIPS.feed * 30)} muted style={{ position: "absolute", left: 0, top: 0, width: 1920 * 0.72, height: 1080 * 0.72 }} />
          </Window>
        </Chapter>
      ))}
      {seq(T.cors, (
        <Chapter n={3} kicker="NO KEY · CORS" a="No key, no sign-up." b="Open to any site." notes={["Access-Control-Allow-Origin: *", "read-only JSON", "listed in /llms.txt for AI agents"]} foot={`A real call to lumeo.technology · ${WHEN}`}>
          <Window title="bash · curl">
            <Terminal runs={[{ cmd: CALLS[1].cmd, out: CALLS[1].out, at: 4, type: 22 }, { cmd: CALLS[2].cmd, out: CALLS[2].out, at: 44, type: 16 }]} mark={(l) => (/allow-origin/i.test(l) ? 38 : /Radar API/.test(l) ? 74 : null)} />
          </Window>
        </Chapter>
      ))}
      {seq(T.docs, (
        <Chapter n={4} kicker="/docs#radar-api" a="Every field" b="in the docs." notes={["curl examples and the full answer", "what checked, pending and unknown mean", "how to poll the feed"]} foot={live}>
          <Window title="lumeo.technology/docs#radar-api">
            <OffthreadVideo src={staticFile("radar-paste/f-docs.mp4")} trimBefore={Math.round(CLIPS.docs * 30)} muted style={{ position: "absolute", left: -440, top: 0, width: 1920, height: 1080 }} />
          </Window>
        </Chapter>
      ))}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};

