import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { Backdrop, Burst, C, DISPLAY, MONO, io } from "./Ad";
import { Chip, Eyebrow, Floor, Scene, Words } from "./Teaser";
import { EndCard, Label, Panel, Para } from "./LaunchKit";

/**
 * "Build log #N": the template for Lumeo's tech-update series on X, 16:9, about 30 s or less. One update per video:
 * an opening card, one to three sections that each play a production recording (or show a still, or a before/after
 * pair), and an end card. Recordings go in public/rec/ (made against lumeo.technology, never mock). Until a recording
 * exists, a section shows a dashed slot saying what to record, so a draft cannot pass for the real thing.
 * Rules for the series: no emoji, no contract address, no tokenomics, "GPU nodes" with no provider name, never GpuNode.
 */

export const BUILDLOG_FPS = 30;

/** One media item: a clip in public/rec/, a still in public/, or null for the dashed placeholder. */
export type Media =
  | { kind: "clip"; file: string; frames: number; rate?: number; trimStart?: number; trimEnd?: number; zoom?: number; origin?: string }
  | { kind: "still"; file: string }
  /** Several exported files (in public/rec/), shown as a grid that fills in one by one. */
  | { kind: "grid"; files: string[] }
  | null;

export type Section = {
  label: string;
  title: string;
  accent?: string[];
  chips?: string[];
  /** Before/after: two items side by side with their captions; otherwise `media` fills the panel. */
  media?: Media;
  compare?: { left: Media; right: Media; leftLabel: string; rightLabel: string };
  /** What to record, shown in the placeholder. */
  todo?: string;
  /** Length in frames when there is no clip to set it. */
  len?: number;
};

export type BuildLogProps = {
  n: number | null;
  title: string;
  accent: string[];
  kicker: string;
  sections: Section[];
  endLine: string;
  endAccent: string[];
  endChip: string;
  next: string | null;
  /** While set, a dashed DRAFT stamp in the corner says what is still missing. */
  draft?: string | null;
};

const OPEN = 96;
const END = 120;
const OVERLAP = 12;
const LEAD = 14;
const TAIL = 12;

const clipLen = (m: Media) => (m && m.kind === "clip" ? Math.ceil((m.frames - (m.trimStart ?? 12) - (m.trimEnd ?? 18)) / (m.rate ?? 1)) : 0);
const sectionLen = (s: Section) => {
  const media = s.compare ? Math.max(clipLen(s.compare.left), clipLen(s.compare.right)) : clipLen(s.media ?? null);
  return media ? LEAD + media + TAIL : s.len ?? 180;
};

const timeline = (p: BuildLogProps) => {
  let at = OPEN - OVERLAP;
  const starts = p.sections.map((s) => {
    const x = at;
    at += sectionLen(s) - OVERLAP;
    return x;
  });
  return { starts, end: at, total: at + END };
};

export const buildLogMetadata: CalculateMetadataFunction<BuildLogProps> = ({ props }) => ({ durationInFrames: timeline(props).total });

/* ---------- opening card ---------- */

const Open: React.FC<{ p: BuildLogProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 14, stiffness: 110 } });
  const dot = 0.55 + 0.45 * Math.abs(Math.sin(frame / 9));
  return (
    <Scene len={OPEN}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", opacity: 0.1 * io(frame, 0, 30), transform: `scale(${1.5 + frame * 0.004}) rotate(${frame * 0.12}deg)` }}>
          <Burst size={760} grow={io(frame, 0, 30)} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26, perspective: 900 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, opacity: io(frame, 0, 14) }}>
            <span style={{ width: 14, height: 14, borderRadius: 99, background: C.green, opacity: dot, boxShadow: `0 0 16px ${C.green}` }} />
            <Label t={1} color={C.green}>Shipped · live on lumeo.technology</Label>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 26, transform: `scale(${0.9 + 0.1 * s})`, opacity: s }}>
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 44, letterSpacing: "0.14em", color: "#A29D95", textTransform: "uppercase" }}>Build log</span>
            {p.n !== null ? (
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, letterSpacing: "-0.04em", color: C.cream, lineHeight: 1 }}>#{p.n}</span>
            ) : (
              <span style={{ fontFamily: MONO, fontSize: 44, color: C.amber, padding: "6px 18px", borderRadius: 14, border: `3px dashed ${C.amber}` }}>#N</span>
            )}
          </div>
          <Words text={p.title} at={14} size={112} align="center" accent={p.accent} />
          <Para t={io(frame, 40, 58)} align="center" width={1200} size={30}>{p.kicker}</Para>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- sections ---------- */

const W = 1340;
const H = Math.round((W * 9) / 16);

const Slot: React.FC<{ todo: string; w: number; h: number }> = ({ todo, w, h }) => (
  <div style={{ width: w, height: h, display: "grid", placeItems: "center", borderRadius: 18, border: `3px dashed ${C.amber}`, background: "rgba(255,182,39,.05)" }}>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, maxWidth: w * 0.8, textAlign: "center" }}>
      <span style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.16em", color: C.amber, textTransform: "uppercase" }}>Production recording goes here</span>
      <span style={{ fontFamily: MONO, fontSize: 24, color: C.cream, lineHeight: 1.4 }}>{todo}</span>
    </div>
  </div>
);

/** Rows of 3, then of 2, each tile 16:9, popping in one after another. */
const Grid: React.FC<{ files: string[]; w: number; h: number }> = ({ files, w, h }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: string[][] = [];
  for (let i = 0; i < files.length; ) { const n = rows.length === 0 ? 3 : 2; rows.push(files.slice(i, i + n)); i += n; }
  const gap = 14;
  const th = Math.min((h - gap * (rows.length + 1)) / rows.length, (((w - gap * 4) / 3) * 9) / 16);
  const tw = (th * 16) / 9;
  let k = 0;
  return (
    <div style={{ width: w, height: h, borderRadius: 18, background: C.ink, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap }}>
      {rows.map((r, ri) => (
        <div key={ri} style={{ display: "flex", gap }}>
          {r.map((file) => {
            const s = spring({ frame: frame - LEAD - 6 * k++, fps, config: { damping: 16, stiffness: 120 } });
            return <Img key={file} src={staticFile(`rec/${file}`)} style={{ width: tw, height: th, borderRadius: 10, display: "block", boxShadow: "0 0 0 1px rgba(255,255,255,.12)", opacity: s, transform: `scale(${0.85 + 0.15 * s})` }} />;
          })}
        </div>
      ))}
    </div>
  );
};

const Fill: React.FC<{ m: Media; todo: string; w: number; h: number }> = ({ m, todo, w, h }) => {
  if (!m) return <Slot todo={todo} w={w} h={h} />;
  if (m.kind === "grid") return <Grid files={m.files} w={w} h={h} />;
  if (m.kind === "still") return <Img src={staticFile(m.file)} style={{ width: w, height: h, objectFit: "cover", objectPosition: "top left", borderRadius: 18, display: "block" }} />;
  return (
    <div style={{ width: w, height: h, borderRadius: 18, overflow: "hidden", background: C.ink }}>
      <Sequence from={LEAD} layout="none">
        <OffthreadVideo src={staticFile(`rec/${m.file}`)} trimBefore={m.trimStart ?? 12} trimAfter={m.frames - (m.trimEnd ?? 18)} playbackRate={m.rate ?? 1} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: m.zoom ? `scale(${m.zoom})` : undefined, transformOrigin: m.origin ?? "50% 50%" }} />
      </Sequence>
    </div>
  );
};

/** The corner badge: what the viewer is looking at. */
const Badge: React.FC<{ m: Media; t: number }> = ({ m, t }) => (
  <div style={{ position: "absolute", right: 16, bottom: 16, display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 999, background: "rgba(11,10,10,.78)", boxShadow: "0 0 0 1px rgba(255,255,255,.14)", fontFamily: MONO, fontSize: 17, letterSpacing: "0.06em", color: m ? C.cream : C.amber, opacity: t }}>
    <span style={{ width: 9, height: 9, borderRadius: 99, background: m ? "#FF4D4D" : C.amber, boxShadow: m ? "0 0 10px rgba(255,77,77,.8)" : "none" }} />
    {!m ? "Draft · not recorded yet" : m.kind === "clip" ? `Recorded on lumeo.technology${m.rate && m.rate !== 1 ? ` · ${m.rate}×` : ""}` : m.kind === "grid" ? "Exported from lumeo.technology" : "Captured on lumeo.technology"}
  </div>
);

const SectionScene: React.FC<{ s: Section; i: number }> = ({ s, i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const len = sectionLen(s);
  const k = spring({ frame: frame - 2, fps, config: { damping: 18, stiffness: 80 } });
  const tilt = (1 - k) * 20 + 3 + Math.sin(frame / 50) * 0.8;
  const todo = s.todo ?? "Record this on lumeo.technology";
  return (
    <Scene len={len}>
      <div style={{ position: "absolute", left: 120, right: 120, top: 70, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, perspective: 800 }}>
          <Eyebrow n={String(i + 1).padStart(2, "0")} label={s.label} at={2} />
          <Words text={s.title} at={6} size={68} accent={s.accent ?? []} />
        </div>
        <div style={{ display: "flex", gap: 12, paddingBottom: 6 }}>
          {(s.chips ?? []).map((t, j) => <Chip key={t} t={io(frame, 20 + j * 8, 34 + j * 8)} style={{ fontSize: 20, padding: "10px 18px" }}>{t}</Chip>)}
        </div>
      </div>
      <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: "50% 20%" }}>
        <div style={{ position: "absolute", left: (1920 - W) / 2, top: s.compare ? 380 : 262, width: W, transform: `rotateX(${tilt}deg) translateY(${(1 - k) * 140}px)`, transformOrigin: "50% 0%", opacity: k }}>
          {s.compare ? (
            <div style={{ display: "flex", gap: 20 }}>
              {([[s.compare.left, s.compare.leftLabel], [s.compare.right, s.compare.rightLabel]] as const).map(([m, label], j) => (
                <Panel key={j} glow={j === 1} style={{ padding: 10, flex: 1, position: "relative" }}>
                  <Fill m={m} todo={todo} w={(W - 20) / 2 - 20} h={Math.round((((W - 20) / 2 - 20) * 9) / 16)} />
                  <div style={{ position: "absolute", left: 24, top: 24, padding: "8px 14px", borderRadius: 999, background: "rgba(11,10,10,.8)", fontFamily: MONO, fontSize: 18, letterSpacing: "0.12em", textTransform: "uppercase", color: j === 1 ? C.green : "#A29D95", opacity: io(frame, 16 + j * 10, 30 + j * 10) }}>{label}</div>
                  <Badge m={m} t={io(frame, LEAD + 6, LEAD + 18)} />
                </Panel>
              ))}
            </div>
          ) : (
            <Panel glow style={{ padding: 10 }}>
              <div style={{ position: "relative" }}>
                <Fill m={s.media ?? null} todo={todo} w={W - 20} h={H - 11} />
                <Badge m={s.media ?? null} t={io(frame, LEAD + 6, LEAD + 18)} />
              </div>
            </Panel>
          )}
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const BuildLog: React.FC<BuildLogProps> = (p) => {
  const { starts, end } = timeline(p);
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Backdrop />
      <Floor />
      <Sequence durationInFrames={OPEN}><Open p={p} /></Sequence>
      {p.sections.map((s, i) => <Sequence key={i} from={starts[i]} durationInFrames={sectionLen(s)}><SectionScene s={s} i={i} /></Sequence>)}
      <Sequence from={end}>
        <EndCard line={p.endLine} accent={p.endAccent} chip={p.endChip} note={p.next ? `Next in the build log: ${p.next}` : "Follow @lumeotechnology for the next build log"} />
      </Sequence>
      {p.draft ? (
        <div style={{ position: "absolute", right: 28, top: 24, padding: "10px 16px", borderRadius: 12, border: `2px dashed ${C.amber}`, background: "rgba(11,10,10,.8)", fontFamily: MONO, fontSize: 17, letterSpacing: "0.06em", color: C.amber, maxWidth: 620, lineHeight: 1.35 }}>
          DRAFT · {p.draft}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/** Template defaults: placeholders only, no real figures. Each update passes its own props. */
export const BUILDLOG_TEMPLATE: BuildLogProps = {
  n: null,
  title: "Update title.",
  accent: ["title"],
  kicker: "One line on what is now live, in plain words.",
  sections: [
    { label: "What shipped", title: "Show it working.", accent: ["working"], chips: ["Chip one", "Chip two"], media: null, todo: "Screen recording of the feature on lumeo.technology" },
    { label: "Before and after", title: "Mock against real.", accent: ["real"], compare: { left: null, right: null, leftLabel: "Before", rightLabel: "After" }, todo: "Same kit, same sentence" },
  ],
  endLine: "Live on lumeo.technology.",
  endAccent: ["Live"],
  endChip: "lumeo.technology/studio",
  next: null,
};
