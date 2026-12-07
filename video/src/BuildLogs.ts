import type { BuildLogProps } from "./BuildLog";

/**
 * The props of each Build log post. Clips and files come from public/rec/ (not in git); copy them first with
 *   cp ../brand/video/buildlog/*.mp4 public/rec/ && cp -r ../brand/video/buildlog/b8-zip public/rec/
 * They are recorded on lumeo.technology with scripts/record-buildlog.mjs, after the tech session's
 * update-N-shipped.md. A section with `media: null` shows a dashed slot saying what is still to record, and `draft`
 * keeps a DRAFT stamp on the video.
 */

/** #1 The AI art director is live. Recorded 2026-12-08 after update-1-shipped.md; the AI's answers vary per run. */
export const BUILDLOG_1: BuildLogProps = {
  n: 1,
  title: "The AI art director is live.",
  accent: ["live"],
  kicker: "One rough line in, three directions out, every number kept. Then the AI assistant reviews your design, inside your brand kit.",
  sections: [
    {
      label: "AI art director",
      title: "One line in. Three directions out.",
      accent: ["Three", "directions"],
      chips: ["\"2.0\" and \"40%\" kept"],
      media: { kind: "clip", file: "b1-director.mp4", frames: 601, trimStart: 60, trimEnd: 21, rate: 2.5, zoom: 2, origin: "98% 36%" },
    },
    {
      label: "AI assistant",
      title: "Review. Suggest. Apply.",
      accent: ["Apply"],
      chips: ["Each suggestion checked", "On brand"],
      media: { kind: "clip", file: "b1-assist.mp4", frames: 856, trimStart: 60, trimEnd: 56, rate: 3.5, zoom: 1.25, origin: "100% 60%" },
    },
    {
      label: "Brand lock",
      title: "Off-brand? It says no.",
      accent: ["no"],
      chips: ["Kit colors only"],
      media: { kind: "clip", file: "b1-neon.mp4", frames: 420, trimStart: 50, trimEnd: 60, rate: 1.5, zoom: 2, origin: "100% 40%" },
    },
  ],
  endLine: "Try it in the studio.",
  endAccent: ["studio"],
  endChip: "lumeo.technology/studio",
  next: "colors from your logo.",
  draft: null,
};

/** #7 Colors from your logo. Recorded 2026-12-08: an invented test mark, never a real brand's logo. */
export const BUILDLOG_7: BuildLogProps = {
  n: 7,
  title: "Colors from your logo.",
  accent: ["logo"],
  kicker: "Drop your logo in. Lumeo reads its colors on your device and proposes a kit with readable contrast.",
  sections: [
    {
      label: "Drop it in",
      title: "Your logo, your colors.",
      accent: ["colors"],
      chips: ["SVG or PNG", "Read on your device"],
      media: { kind: "clip", file: "b7-logo.mp4", frames: 503, trimStart: 70, trimEnd: 263, rate: 1, zoom: 2, origin: "0% 50%" },
    },
    {
      label: "First visual",
      title: "One click. Already on brand.",
      accent: ["on", "brand"],
      chips: ["Kit applied", "6/6 checks"],
      media: { kind: "clip", file: "b7-logo.mp4", frames: 503, trimStart: 240, trimEnd: 10, rate: 1.4, zoom: 1.5, origin: "70% 60%" },
    },
  ],
  endLine: "Your logo sets the colors.",
  endAccent: ["colors"],
  endChip: "lumeo.technology/studio",
  next: "a week of posts in one ZIP.",
  draft: null,
};

/** #8 Batch: a week in one ZIP. Recorded 2026-12-08 with the sample kit and the week of true lines from the note. */
export const BUILDLOG_8: BuildLogProps = {
  n: 8,
  title: "A week in one ZIP.",
  accent: ["ZIP"],
  kicker: "One announcement per line. Each line becomes an on-brand visual, each visual is checked, then one download.",
  sections: [
    {
      label: "Batch",
      title: "Paste a week.",
      accent: ["week"],
      chips: ["One line each", "Same kit"],
      media: { kind: "clip", file: "b8-batch.mp4", frames: 515, trimStart: 25, trimEnd: 125, rate: 2, zoom: 1.35, origin: "60% 45%" },
    },
    {
      label: "One download",
      title: "Checked, then zipped.",
      accent: ["zipped"],
      chips: ["7 of 7 pass", "PNG"],
      media: { kind: "clip", file: "b8-batch.mp4", frames: 515, trimStart: 380, trimEnd: 5, rate: 1, zoom: 1.4, origin: "60% 100%" },
    },
    {
      label: "The week",
      title: "Seven posts, ready.",
      accent: ["ready"],
      media: { kind: "grid", files: ["01", "02", "03", "04", "05", "06", "07"].map((n) => `b8-zip/${n}.jpg`) },
      len: 130,
    },
  ],
  endLine: "A week of posts, one download.",
  endAccent: ["one"],
  endChip: "lumeo.technology/studio",
  next: null,
  draft: null,
};
