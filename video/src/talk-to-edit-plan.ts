/**
 * The talk-to-edit film's timeline, shared by TalkToEditFilm.tsx and scripts/talk-to-edit-music.mjs so every chime lands
 * on the frame the strip answers. Seconds in a take come from scripts/record-talk-to-edit.mjs's log (typed, answered,
 * zoomed out); the answers are the live page's own words, shortened.
 */
export const FPS = 30;
export type Take = { said: string; answer: string; ok: boolean; typed: number; answered: number; tail?: number; rate?: number };
export const TAKES: Take[] = [
  { said: "make the headline bigger", answer: "Headline 21% bigger, as far as the brand checks allow.", ok: true, typed: 2.25, answered: 2.56 },
  { said: "move the logo to the top right", answer: "Moved the logo to the top right of the safe area.", ok: true, typed: 2.94, answered: 3.23 },
  // the new line refits the view, then the take zooms back out: its tail runs faster
  { said: "add a line that says launch on Friday", answer: "Added a line: “Launch on Friday”.", ok: true, typed: 3.37, answered: 3.61, tail: 3.3, rate: 2.2 },
  { said: "move the logo to the bottom left", answer: "That would fail Clear space and Text contrast, so nothing changed.", ok: false, typed: 3.02, answered: 3.21, tail: 1.9 },
  { said: "make it a story", answer: "Made a story from Post image, linked to it.", ok: true, typed: 1.55, answered: 1.93 },
  { said: "add a button that says join now", answer: "Added a button that says “Join now”.", ok: true, typed: 2.88, answered: 3.22 },
  { said: "use our accent color on the button", answer: "The button is in the kit's accent color now.", ok: true, typed: 4.61, answered: 4.99 },
  { said: "undo that", answer: "Undid “use our accent color on the button”.", ok: true, typed: 2.54, answered: 2.82 },
];
/** Typing plays this much faster than it was recorded; the answer then plays at its own speed. */
export const TYPE_RATE = 1.8, HOLD = 1.3, OPEN = 96, END = 108, WIPE = 13;
/** Takes after which the wave wipe ends a chapter: the post, then the check that says no, then the story. */
export const CHAPTER_ENDS = [2, 3];

export type Cut = Take & { n: number; from: number; typing: number; hold: number; srcStart: number; answerAt: number };
export const CUTS: Cut[] = [];
let at = OPEN;
for (const [i, t] of TAKES.entries()) {
  const srcStart = t.typed - t.said.length * 0.045 - 0.15, typing = Math.round(((t.answered - srcStart) * FPS) / TYPE_RATE), hold = Math.round(((t.tail ?? HOLD) * FPS) / (t.rate ?? 1));
  CUTS.push({ ...t, n: i + 1, from: at, typing, hold, srcStart, answerAt: at + typing });
  at += typing + hold;
}
export const END_AT = at, TOTAL = at + END;
/** Frames at which the wave covers the picture: into the first take, between chapters, into the end card. */
export const WIPES = [OPEN, ...CHAPTER_ENDS.map((i) => CUTS[i + 1].from), END_AT];
/** Frames, per take, at which a key goes down in the box (the film's picture types at TYPE_RATE). */
export const keys = (c: Cut) => Array.from(c.said, (_, k) => c.from + Math.round(((c.typed - c.said.length * 0.045 + (k + 0.5) * 0.045 - c.srcStart) * FPS) / TYPE_RATE));
