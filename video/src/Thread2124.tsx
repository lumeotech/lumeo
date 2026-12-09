import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * Updates 21, 24 and 22, shipped 2026-12-09, as an X thread (owner): a hook video, one video per update, and a still
 * with the link and the contract address for the last tweet. All 16:9, each opening on a flat title complete at frame
 * 0. Recordings made on lumeo.technology in a clean browser:
 * - `b21-week.mp4`: /studio Batch with five lines, "Plan as a week in Design", Wednesday set to Story, "Lay out the
 *   week", Export tab "Week" with 1/1 pass per day, "Export the week (ZIP)" (the real ZIP held a folder per day and
 *   week.csv).
 * - `b24-lang.mp4`: /design, the Post image frame, Lumeo tab, Languages: Indonesian, Spanish, German, "Translate with
 *   AI", "Make 3 language frames", zoom to fit (each copy 6/6; "text 4% smaller to fit", "fits as it is").
 * - `b22-chart.mp4`: /design, Chart from the chain, "Try WETH" (transfers, last 15 minutes, read in the browser), added
 *   as a post image frame, Preview on X. `b22-page.mp4`: the card's QR link (/chart) read again: the same figure and
 *   every bar's exact value. WETH is the only token on screen; nothing about holders, burns or the project's token.
 * Only the last still carries the contract address. Render with --gl=angle.
 */

const WEEK = 972;
const LANG = 682;
const CHART = 773;
const PAGE = 294;
const s = (sec: number) => Math.round(sec * 30);

const base = { kicker: "", next: null, ca: null } as const;

export const THREAD_WEEK: BuildLogProps = {
  ...base,
  n: 21,
  title: "Plan the week.",
  accent: ["the week."],
  sections: [
    { label: "Studio", title: "Paste the week's posts.", accent: ["week's posts."], chips: ["One line per day"], media: { kind: "clip", file: "b21-week.mp4", frames: WEEK, trimStart: s(0.8), trimEnd: WEEK - s(8.4), rate: 1.3, zoom: 1.2, origin: "40% 45%" } },
    { label: "Design", title: "One frame per day.", accent: ["per day."], chips: ["Each one checked", "Any format per day"], media: { kind: "clip", file: "b21-week.mp4", frames: WEEK, trimStart: s(12.8), trimEnd: WEEK - s(19.5) } },
    { label: "Export", title: "The week in one ZIP.", accent: ["one ZIP."], chips: ["A folder per day", "week.csv with every post"], media: { kind: "clip", file: "b21-week.mp4", frames: WEEK, trimStart: s(22.5), trimEnd: WEEK - s(31.5), rate: 1.3, zoom: 1.6, origin: "100% 75%" } },
  ],
  endLine: "A week of posts, planned in one go.",
  endAccent: ["in one go."],
  endChip: "lumeo.technology/design",
};

export const THREAD_LANG: BuildLogProps = {
  ...base,
  n: 24,
  title: "Every language.",
  accent: ["language."],
  sections: [
    { label: "Languages", title: "Translated in one click.", accent: ["one click."], chips: ["Figures kept exactly"], media: { kind: "clip", file: "b24-lang.mp4", frames: LANG, trimStart: s(3.4), trimEnd: LANG - s(12.8), rate: 1.3, zoom: 1.5, origin: "100% 80%" } },
    { label: "Fit check", title: "Each language, its own frame.", accent: ["its own frame."], chips: ["Checked per language", "Shrinks to fit if needed"], media: { kind: "clip", file: "b24-lang.mp4", frames: LANG, trimStart: s(13.4), trimEnd: LANG - s(22.0) } },
  ],
  endLine: "One visual, every language you post in.",
  endAccent: ["every language"],
  endChip: "lumeo.technology/design",
};

export const THREAD_CHART: BuildLogProps = {
  ...base,
  n: 22,
  title: "Chart it from the chain.",
  accent: ["the chain."],
  sections: [
    { label: "Read", title: "Read from the chain.", accent: ["the chain."], chips: ["In your browser", "Counted exactly"], media: { kind: "clip", file: "b22-chart.mp4", frames: CHART, trimStart: s(1.2), trimEnd: CHART - s(15.0), rate: 1.8, zoom: 1.5, origin: "100% 75%" } },
    { label: "Card", title: "A chart card with a proof QR.", accent: ["proof QR."], chips: ["Transfers, volume or addresses"], media: { kind: "clip", file: "b22-chart.mp4", frames: CHART, trimStart: s(15.0), trimEnd: CHART - s(25.0), rate: 1.1, zoom: 1.3, origin: "50% 50%" } },
    { label: "Proof", title: "Scan it: the same figure.", accent: ["the same figure."], chips: ["Every bar's exact value"], media: { kind: "clip", file: "b22-page.mp4", frames: PAGE, trimStart: s(0.5), trimEnd: PAGE - s(9.4), zoom: 1.3, origin: "50% 0%" } },
  ],
  endLine: "Figures straight from the chain.",
  endAccent: ["the chain."],
  endChip: "lumeo.technology/design",
};

export const THREAD_HOOK: BuildLogProps = {
  ...base,
  n: null,
  title: "Three updates.",
  accent: ["updates."],
  sections: [
    { label: "Content calendar", title: "Plan the week.", accent: ["the week."], media: { kind: "clip", file: "b21-week.mp4", frames: WEEK, trimStart: s(15.6), trimEnd: WEEK - s(20.0) } },
    { label: "Languages", title: "Post it in every language.", accent: ["every language."], media: { kind: "clip", file: "b24-lang.mp4", frames: LANG, trimStart: s(17.6), trimEnd: LANG - s(22.0) } },
    { label: "Chart card", title: "Chart it from the chain.", accent: ["the chain."], media: { kind: "clip", file: "b22-chart.mp4", frames: CHART, trimStart: s(19.6), trimEnd: CHART - s(24.6), zoom: 1.3, origin: "50% 50%" } },
  ],
  endLine: "Three updates. The thread is below.",
  endAccent: ["below."],
  endChip: "lumeo.technology/design",
};

/** The last tweet's card: only the end card matters (rendered as a still from its last frames). */
export const THREAD_END: BuildLogProps = {
  ...base,
  n: null,
  title: "Plan it. Translate it. Chart it.",
  accent: ["Chart it."],
  sections: [],
  endLine: "Plan it. Translate it. Chart it.",
  endAccent: ["Chart it."],
  endChip: "lumeo.technology/design",
  ca: "0x5be717bedbd31be918e7ba830da24b851055454d",
};

const frames = (p: BuildLogProps) => OPEN - FADE + len(p) - SKIP;
export const THREAD_WEEK_FRAMES = frames(THREAD_WEEK);
export const THREAD_LANG_FRAMES = frames(THREAD_LANG);
export const THREAD_CHART_FRAMES = frames(THREAD_CHART);
export const THREAD_HOOK_FRAMES = frames(THREAD_HOOK);
export const THREAD_END_FRAMES = len(THREAD_END);

const Clip: React.FC<{ p: BuildLogProps; lines: [string, string]; grad: string }> = ({ p, lines, grad }) => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...p} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={lines} grad={grad} /></Sequence>
  </AbsoluteFill>
);

export const ThreadHook: React.FC = () => <Clip p={THREAD_HOOK} lines={["Plan it, translate it,", "chart it from"]} grad="the chain." />;
export const ThreadWeek: React.FC = () => <Clip p={THREAD_WEEK} lines={["A content calendar:", "plan"]} grad="the week." />;
export const ThreadLang: React.FC = () => <Clip p={THREAD_LANG} lines={["One visual,", "in every"]} grad="language." />;
export const ThreadChart: React.FC = () => <Clip p={THREAD_CHART} lines={["A chart card,", "read from"]} grad="the chain." />;
export const ThreadEnd: React.FC = () => <AbsoluteFill style={{ background: C.ink }}><BuildLog {...THREAD_END} /></AbsoluteFill>;

/**
 * The same three update videos for posting one at a time instead of as a thread (owner, 2026-12-09): each end card
 * also carries the contract address as a chip, like every standalone update video. The recordings still hide it.
 */
const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
export const SoloWeek: React.FC = () => <Clip p={{ ...THREAD_WEEK, ca: CA }} lines={["A content calendar:", "plan"]} grad="the week." />;
export const SoloLang: React.FC = () => <Clip p={{ ...THREAD_LANG, ca: CA }} lines={["One visual,", "in every"]} grad="language." />;
export const SoloChart: React.FC = () => <Clip p={{ ...THREAD_CHART, ca: CA }} lines={["A chart card,", "read from"]} grad="the chain." />;
