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

/** #9 Six checks and Auto-fix. Recorded 2026-12-08 after update-9-shipped.md. */
export const BUILDLOG_9: BuildLogProps = {
  n: 9,
  title: "Six checks. One Auto-fix.",
  accent: ["Auto-fix"],
  kicker: "Every layout is checked: logo, clear space, color, contrast, safe area and text limits. Break a rule, and Auto-fix puts it back.",
  sections: [
    {
      label: "Break a rule",
      title: "Off the safe area? Flagged.",
      accent: ["Flagged"],
      chips: ["2 to fix", "Each with its reason"],
      media: { kind: "clip", file: "b9-autofix.mp4", frames: 527, trimStart: 30, trimEnd: 227, rate: 1.6, zoom: 1.2, origin: "70% 0%" },
    },
    {
      label: "Auto-fix",
      title: "One click. On brand again.",
      accent: ["On", "brand"],
      chips: ["6/6 checks"],
      media: { kind: "clip", file: "b9-autofix.mp4", frames: 527, trimStart: 300, trimEnd: 10, rate: 1.2, zoom: 1.2, origin: "70% 0%" },
    },
  ],
  endLine: "Break it. Auto-fix it.",
  endAccent: ["Auto-fix"],
  endChip: "lumeo.technology/studio",
  next: null,
  draft: null,
};

/** #10 Short video in the browser. Recorded 2026-12-08 after update-10-shipped.md; the second section is the MP4 it exported. */
export const BUILDLOG_10: BuildLogProps = {
  n: 10,
  title: "Short video, made in your browser.",
  accent: ["video"],
  kicker: "Pick Video, a length and an intro. The MP4 is encoded in your browser, frame by frame, and after the intro every frame is the checked layout.",
  sections: [
    {
      label: "Two clicks",
      title: "Video. Download.",
      accent: ["Download"],
      chips: ["5 s or 8 s", "Rise · Reveal · Zoom"],
      media: { kind: "clip", file: "b10-export.mp4", frames: 495, trimStart: 15, trimEnd: 25, rate: 2, zoom: 1.5, origin: "100% 100%" },
    },
    {
      label: "The MP4 itself",
      title: "Straight from the browser.",
      accent: ["browser"],
      chips: ["1600 × 900", "5 s · 30 fps"],
      media: { kind: "clip", file: "b10-output.mp4", frames: 150, trimStart: 0, trimEnd: 0, rate: 1, badge: "Exported from lumeo.technology" },
    },
  ],
  endLine: "Made in your browser.",
  endAccent: ["browser"],
  endChip: "lumeo.technology/studio",
  next: null,
  draft: null,
};

/* ---------- 2 to 6: drafts. Not built yet: every slot says what to record once update-N-shipped.md exists. ---------- */

const DRAFT_NOTE = "not live yet; record on lumeo.technology after the shipped note";

/** #2 Real backgrounds on GPU nodes. The "before" half is today's mock background, recorded 2026-12-08. */
export const BUILDLOG_2: BuildLogProps = {
  n: 2,
  title: "Real backgrounds, rendered on GPU nodes.",
  accent: ["GPU", "nodes"],
  kicker: "Backgrounds stop being placeholders: each one is rendered on a GPU network, then checked before it reaches your design.",
  sections: [
    {
      label: "Before and after",
      title: "Same kit. Same sentence.",
      accent: ["Same"],
      compare: {
        left: { kind: "clip", file: "b2-before.mp4", frames: 512, trimStart: 60, trimEnd: 12, rate: 2, zoom: 2, origin: "38% 40%" },
        right: null,
        leftLabel: "Before · mock",
        rightLabel: "After · GPU render",
      },
      todo: "The real render: Lumeo sample kit, \"Every visual, on brand\"",
    },
    {
      label: "Job to canvas",
      title: "Rendered, signed, verified.",
      accent: ["verified"],
      chips: ["GPU nodes", "Signed result"],
      media: null,
      todo: "The render job going out and the verified result landing on the canvas (no provider name, no dashboard, no keys)",
      len: 170,
    },
  ],
  endLine: "Real renders, same brand.",
  endAccent: ["Real"],
  endChip: "lumeo.technology/studio",
  next: "six checks and Auto-fix.",
  draft: DRAFT_NOTE,
};

/** #3 API v1 public. Recorded 2026-12-08 after update-3-shipped.md. The terminal is drawn as a page on lumeo.technology;
 * the request in it is real (the /docs curl block with a true Lumeo sentence), and post.svg is its answer, opened as is. */
export const BUILDLOG_3: BuildLogProps = {
  n: 3,
  title: "API v1 is public.",
  accent: ["public"],
  kicker: "One sentence in, an on-brand visual out, over HTTP. The same engine and the same six checks as the studio. No sign-up to try it.",
  sections: [
    {
      label: "From a terminal",
      title: "One request.",
      accent: ["request"],
      chips: ["POST /api/v1/layouts", "accept: image/svg+xml"],
      media: { kind: "clip", file: "b3-terminal.mp4", frames: 368, trimStart: 10, trimEnd: 210, rate: 1, badge: "Live request to lumeo.technology" },
    },
    {
      label: "post.svg",
      title: "One on-brand visual.",
      accent: ["on-brand"],
      chips: ["Passes all six checks"],
      media: { kind: "clip", file: "b3-terminal.mp4", frames: 368, trimStart: 185, trimEnd: 20, rate: 1, badge: "post.svg, as the API returned it" },
    },
    {
      label: "In the docs",
      title: "Copy, paste, run.",
      accent: ["run"],
      chips: ["curl or PowerShell", "60 requests an hour"],
      media: { kind: "clip", file: "b3-docs.mp4", frames: 237, trimStart: 12, trimEnd: 12, rate: 1.2 },
    },
  ],
  endLine: "One sentence in. On brand out.",
  endAccent: ["On", "brand"],
  endChip: "lumeo.technology/docs",
  next: null,
  draft: null,
};

/** #4 Ready-made kits (update-4-shipped.md): the same sentence through all five kits on lumeo.technology. */
export const BUILDLOG_4: BuildLogProps = {
  n: 4,
  title: "Ready-made kits.",
  accent: ["kits"],
  kicker: "Five kits, one click each, then make it yours. Every kit passes the six brand checks in every format.",
  sections: [
    {
      label: "One sentence, five kits",
      title: "Pick a kit. Done.",
      accent: ["Done"],
      chips: ["One click each", "3 of 3 layouts pass"],
      media: { kind: "clip", file: "b4-kits.mp4", frames: 456, trimStart: 15, trimEnd: 20, rate: 1.25, zoom: 1.3, origin: "0% 30%" },
    },
  ],
  endLine: "Start from a kit.",
  endAccent: ["kit"],
  endChip: "lumeo.technology/studio",
  next: "an agent that drafts, and a person who approves.",
  draft: null,
};

/** #5 Agent v0 (update-5-shipped.md): a real past burn read from the chain becomes a draft; a person approves it. */
export const BUILDLOG_5: BuildLogProps = {
  n: 5,
  title: "The agent drafts. You approve.",
  accent: ["You", "approve"],
  kicker: "Agent v0 reads Robinhood Chain: a burn or mint of your token becomes a draft in the studio's approval queue. It never posts.",
  sections: [
    {
      label: "The trigger",
      title: "An on-chain event becomes a draft.",
      accent: ["draft"],
      chips: ["Robinhood Chain", "Figure copied from the chain"],
      media: { kind: "clip", file: "b5-agent.mp4", frames: 429, trimStart: 30, trimEnd: 165, rate: 1.3, zoom: 1.7, origin: "100% 80%", badge: "Recorded on lumeo.technology · a real past transaction" },
    },
    {
      label: "The queue",
      title: "A person says yes.",
      accent: ["yes"],
      chips: ["Approval queue", "It never posts"],
      media: { kind: "clip", file: "b5-agent.mp4", frames: 429, trimStart: 255, trimEnd: 10, rate: 1, zoom: 1.15, origin: "60% 60%" },
    },
  ],
  endLine: "Drafted by the agent. Approved by you.",
  endAccent: ["you"],
  endChip: "lumeo.technology/studio",
  next: "render receipts.",
  draft: null,
};

/** #6 Render receipts (update-6-shipped.md): download, the receipt card, the same hash from a terminal, Check a file. */
export const BUILDLOG_6: BuildLogProps = {
  n: 6,
  title: "Render receipts.",
  accent: ["receipts"],
  kicker: "Every download gets a SHA-256 receipt: the file's hash, its layout and its six checks. Anyone can check a file against it.",
  sections: [
    {
      label: "The receipt",
      title: "Every download, a hash.",
      accent: ["hash"],
      chips: ["SHA-256", "6/6 checks"],
      media: { kind: "clip", file: "b6-receipt.mp4", frames: 429, trimStart: 30, trimEnd: 150, rate: 1.3, zoom: 1.5, origin: "100% 100%" },
    },
    {
      label: "Outside Lumeo",
      title: "The same hash, from a terminal.",
      accent: ["same", "hash"],
      chips: ["sha256sum", "Get-FileHash"],
      media: { kind: "clip", file: "b6-terminal.mp4", frames: 243, trimStart: 10, trimEnd: 20, rate: 1, zoom: 1.45, origin: "0% 0%", badge: "SHA-256 of the downloaded PNG" },
    },
    {
      label: "Check a file",
      title: "One byte changed. No match.",
      accent: ["No", "match"],
      chips: ["Checked in the browser"],
      media: { kind: "clip", file: "b6-receipt.mp4", frames: 429, trimStart: 272, trimEnd: 15, rate: 1, zoom: 1.5, origin: "100% 100%" },
    },
  ],
  endLine: "Every download, a receipt.",
  endAccent: ["receipt"],
  endChip: "lumeo.technology/studio",
  next: null,
  draft: null,
};

export const BUILDLOG_11: BuildLogProps = {
  n: 11,
  title: "Written three ways. The figure stays.",
  accent: ["figure"],
  kicker: "Agent v1: on a queued burn or mint, the AI writes three options, a sentence for the visual and a post for X. Any option that changes the figure is dropped.",
  sections: [
    {
      label: "Write it 3 ways",
      title: "The AI writes it three ways.",
      accent: ["three"],
      chips: ["A person clicks Write", "The figure is read again from the chain"],
      media: { kind: "clip", file: "b11-agent.mp4", frames: 1016, trimStart: 30, trimEnd: 416, rate: 3, zoom: 2, origin: "100% 45%", badge: "Recorded on lumeo.technology · a real past transaction · 3×" },
    },
    {
      label: "The guard",
      title: "Only the exact figure stays.",
      accent: ["figure"],
      chips: ["Rounded figure: dropped", "Emoji or hashtag: dropped"],
      media: { kind: "clip", file: "b11-agent.mp4", frames: 1016, trimStart: 630, trimEnd: 176, rate: 1, zoom: 2, origin: "100% 40%", badge: "The AI's options vary per run; this is one run" },
    },
    {
      label: "Approve",
      title: "Approved into the studio.",
      accent: ["Approved"],
      chips: ["3 of 3 layouts pass", "It never posts"],
      media: { kind: "clip", file: "b11-agent.mp4", frames: 1016, trimStart: 870, trimEnd: 10, rate: 1, zoom: 1.15, origin: "50% 30%" },
    },
  ],
  endLine: "Three ways to say it. One exact figure.",
  endAccent: ["exact"],
  endChip: "lumeo.technology/studio",
  next: "one transaction hash in, one visual out.",
  draft: null,
};

export const BUILDLOG_12: BuildLogProps = {
  n: 12,
  title: "A transaction in. A visual out.",
  accent: ["visual"],
  kicker: "API v1 now takes a transaction hash: its burn or mint on Robinhood Chain becomes the sentence, laid out in your kit. One request.",
  sections: [
    {
      label: "From a terminal",
      title: "One transaction hash.",
      accent: ["hash"],
      chips: ["POST /api/v1/layouts", "\"tx\" instead of \"text\""],
      media: { kind: "clip", file: "b12-terminal.mp4", frames: 443, trimStart: 10, trimEnd: 218, rate: 1, badge: "Live request to lumeo.technology · a real past transaction" },
    },
    {
      label: "burn.svg",
      title: "The burn, on brand.",
      accent: ["on", "brand"],
      chips: ["Cut to two decimals, never rounded up", "Midnight kit"],
      media: { kind: "clip", file: "b12-terminal.mp4", frames: 443, trimStart: 245, trimEnd: 20, rate: 1, badge: "burn.svg, as the API returned it" },
    },
  ],
  endLine: "One hash in. On brand out.",
  endAccent: ["On", "brand"],
  endChip: "lumeo.technology/docs",
  next: null,
  draft: null,
};
