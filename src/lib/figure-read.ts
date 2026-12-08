/**
 * /check, second step: is the figure printed on the image the figure on the chain? The OCR runs in the browser
 * (tesseract.js); this module only turns its words into number readings and judges them, so it runs in tests.
 *
 * Lumeo prints figures one way (displayFigure): thousands in groups of three with commas, at most two decimals, never
 * rounded up. Readings are compared by value under that rule, not digit by digit, so an OCR that takes the commas
 * for dots still matches ("91.435.455.49"), while a figure with its separators moved does not ("9,143,545,549").
 */

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type OcrWord = { text: string; confidence: number; bbox: Box };
export type OcrLine = { words: OcrWord[] };

/** One number read on the image: the text as read, its value under Lumeo's rule, where it is and how sure the OCR was. */
export type Reading = { text: string; value: string; confidence: number; box: Box; height: number };

/** Letters an OCR puts for digits in a large display face. Applied only inside tokens that are mostly digits. */
const LOOKALIKE: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", l: "1", I: "1", "|": "1", "!": "1", i: "1", S: "5", s: "5", B: "8", Z: "2", z: "2", g: "9" };
const SEP = /[,.·’']/;

/** A token's text with lookalike letters turned into digits, when the token is a number at heart; null otherwise. */
export function numericText(raw: string): string | null {
  // Trim quotes, brackets and punctuation an OCR attaches ("91,435,455.49:" or "(91"); one trailing separator stays,
  // since it may join the next token ("91,435," + "455.49").
  const t = raw.trim().replace(/^[^\w|!]+/, "").replace(/[^\w|!,.]+$/, "").replace(/([,.])[,.]+$/, "$1");
  if (!t || /^0x/i.test(t)) return null;
  const digits = (t.match(/\d/g) ?? []).length;
  const seps = (t.match(/[,.·’']/g) ?? []).length;
  const fixable = [...t].filter((c) => c in LOOKALIKE).length;
  if (digits === 0 || digits + seps + fixable !== t.length) return null;
  if (fixable > Math.max(1, Math.floor(digits / 3))) return null; // "LUMEO", "Bold": words, not numbers
  return [...t].map((c) => LOOKALIKE[c] ?? (SEP.test(c) ? (c === "." ? "." : ",") : c)).join("");
}

/**
 * The value of a number as Lumeo would have printed it: the last separator is the decimal point when one or two digits
 * follow it (Lumeo prints at most two decimals); every other separator only groups thousands. Thousands separators an
 * OCR drops or doubles do not change the value; a moved decimal point does. Returns a canonical "12345.67" string.
 */
export function figureValue(text: string): string | null {
  if (!/^\d[\d,.]*\d$|^\d$/.test(text)) return null;
  const parts = text.split(/[,.]/);
  let frac = "";
  if (parts.length > 1 && parts[parts.length - 1].length <= 2) frac = parts.pop()!;
  const whole = parts.join("").replace(/^0+(?=\d)/, "");
  if (!whole || whole.length > 30) return null;
  const f = frac.replace(/0+$/, "");
  return f ? `${whole}.${f}` : whole;
}

const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/**
 * Number readings in OCR lines. Neighbouring tokens are joined when a separator sits at the seam ("91,435," +
 * "455.49") or when the gap is narrower than a digit, which is how an OCR splits one wide figure.
 */
export function readingsOf(lines: OcrLine[]): Reading[] {
  const out: Reading[] = [];
  for (const line of lines) {
    let run: { text: string; conf: number[]; box: Box } | null = null;
    const flush = () => {
      if (!run) return;
      run.text = run.text.replace(/[,.]+$/, "");
      const value = figureValue(run.text);
      const digits = run.text.replace(/\D/g, "").length;
      if (value && digits >= 2) out.push({ text: run.text, value, confidence: Math.min(...run.conf), box: run.box, height: run.box.y1 - run.box.y0 });
      run = null;
    };
    for (const w of line.words) {
      const t = numericText(w.text);
      if (t === null) { flush(); continue; }
      const h = w.bbox.y1 - w.bbox.y0;
      const joins = run !== null && (/[,.]$/.test(run.text) || /^[,.]/.test(t) || w.bbox.x0 - run.box.x1 < h * 0.6);
      if (run && joins) run = { text: run.text + t, conf: [...run.conf, w.confidence], box: union(run.box, w.bbox) };
      else { flush(); run = { text: t, conf: [w.confidence], box: w.bbox }; }
    }
    flush();
  }
  return out;
}

const overlap = (a: Box, b: Box) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return 0;
  const area = (r: Box) => (r.x1 - r.x0) * (r.y1 - r.y0);
  return (w * h) / Math.min(area(a), area(b));
};

export type Verdict =
  | { kind: "match"; read: Reading }
  /** A confident reading of the image's main figure that is not the chain's figure. */
  | { kind: "mismatch"; read: Reading }
  /** Something was read, but not surely enough to say either way. */
  | { kind: "unsure"; read: Reading | null }
  | { kind: "none" };

/** Confidence (0-100, as tesseract reports it) one reading alone needs before the page says "does not match". */
export const MISMATCH_CONFIDENCE = 80;
/** Readings below this are noise. Display faces read correctly often score 40-70, so this stays low. */
const MIN_CONFIDENCE = 25;

/**
 * Judges readings from several OCR passes (the whole page, then the figure's line on its own at two sizes) against
 * the chain's figure, as displayFigure prints it.
 *
 * Readings of one spot are grouped. The main spot is the tallest one: a headline figure is the largest number on a
 * Lumeo visual, so a small copy of the right number elsewhere does not clear a doctored headline. In the main spot:
 * - match when the chain's figure was read at least as often as any other value;
 * - mismatch when another value was read by two passes or more, or by one pass with high confidence;
 * - unsure otherwise (the page then asks to compare by eye).
 */
export function judge(readings: Reading[], figure: string): Verdict {
  const want = figureValue(figure.replace(/[^\d.,]/g, ""));
  if (!want) return { kind: "none" };
  const usable = readings.filter((r) => r.confidence >= MIN_CONFIDENCE);
  if (!usable.length) return readings.length ? { kind: "unsure", read: null } : { kind: "none" };

  // Group the readings of one spot.
  // Group the readings of one spot: a reading that overlaps several groups (a line pass over a split page reading)
  // joins them into one.
  let spots: Reading[][] = [];
  for (const r of usable) {
    const near = spots.filter((g) => g.some((x) => overlap(x.box, r.box) > 0.5));
    spots = [...spots.filter((g) => !near.includes(g)), [...near.flat(), r]];
  }
  const size = (g: Reading[]) => Math.max(...g.map((r) => r.height));
  const main = spots.sort((a, b) => size(b) - size(a))[0];

  const tally = new Map<string, Reading[]>();
  for (const r of main) tally.set(r.value, [...(tally.get(r.value) ?? []), r]);
  const byConf = (rs: Reading[]) => [...rs].sort((a, b) => b.confidence - a.confidence)[0];
  const hits = tally.get(want) ?? [];
  const others = [...tally.entries()].filter(([v]) => v !== want).sort((a, b) => b[1].length - a[1].length || byConf(b[1]).confidence - byConf(a[1]).confidence);
  const [, top] = others[0] ?? [undefined, [] as Reading[]];
  if (hits.length && hits.length >= top.length) return { kind: "match", read: byConf(hits) };
  if (top.length) {
    const read = byConf(top);
    const sure = top.length >= 2 || read.confidence >= MISMATCH_CONFIDENCE;
    if (sure && read.value.replace(".", "").length >= 3) return { kind: "mismatch", read };
    return { kind: "unsure", read };
  }
  return { kind: "unsure", read: null };
}

/** A reading as the page shows it: "97,435,455.49" in Lumeo's own format. */
export function showValue(value: string): string {
  const [w, f] = value.split(".");
  const g = w.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return f ? `${g}.${f}` : g;
}
