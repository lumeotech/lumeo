import type { Box, OcrLine } from "./figure-read.ts";
import { exactUnits } from "./agent.ts";
import { computePnl, decodeTrade, walletDeltas, type Pnl, type RawTx, type Trade } from "./pnl.ts";

/**
 * /check for PnL screenshots (update 42): does the PnL on an image match what the chain says? The image is a Lumeo PnL
 * card (its QR names the trades) or any DEX or exchange screenshot (the visitor names the wallet and the token, and the
 * browser reads that wallet's trades of the token from a recent window of blocks). The OCR and the chain reads run in
 * the browser; this module only turns OCR lines into claims, works out the wallet's position from the window, and
 * judges. Pure, so it runs in tests.
 *
 * It is careful on purpose. "Doesn't match" needs a sure reading and chain data that clearly says otherwise; anything
 * less is "can't verify", with the reason.
 */

/** A PnL figure read on the image: a percent, or an amount in a currency ("USD" for $ and dollar stablecoins). */
export type Claim = {
  kind: "pct" | "amount"; unit: string | null;
  /** +1 or -1 when a sign was printed, 0 when none was read. */
  sign: 1 | -1 | 0;
  /** The amount without its sign. */
  value: number;
  text: string; confidence: number; box: Box; height: number;
};

const USD_UNITS = new Set(["USD", "USDG", "USDC", "USDT"]);
const MINUS = /[−–—]/g;
// Sign, optional $, the number (thousands with commas), an optional K/M/B, then % or a unit of 2 to 6 capitals.
const FIGURE = /([+-]?)\s?(\$?)\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s?([KMB](?![A-Za-z]))?\s?(%|[A-Z]{2,6}\b)?/g;
const SCALE: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 };

const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const area = (b: Box) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
/** Overlap as a share of the smaller box: 1 when one box sits inside the other. */
const overlap = (a: Box, b: Box) => {
  const o = area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
  return o / Math.max(1, Math.min(area(a), area(b)));
};

/** Every percent and every amount with a currency in the OCR lines. Bare numbers (prices, dates) are not claims. */
export function claimsOf(lines: OcrLine[]): Claim[] {
  const out: Claim[] = [];
  for (const line of lines) {
    if (!line.words.length) continue;
    // The line as one string, remembering which word each character came from.
    let text = "";
    const owner: number[] = [];
    line.words.forEach((w, i) => {
      if (i) { text += " "; owner.push(-1); }
      const t = w.text.replace(MINUS, "-");
      text += t;
      for (let k = 0; k < t.length; k++) owner.push(i);
    });
    for (const m of text.matchAll(FIGURE)) {
      const [all, sign, dollar, whole, frac = "", scale, unitRaw] = m;
      const unit = dollar ? "USD" : unitRaw === "%" ? null : unitRaw && USD_UNITS.has(unitRaw) ? "USD" : unitRaw ?? null;
      if (unitRaw !== "%" && !unit) continue;
      if (dollar && unitRaw === "%") continue;
      const value = Number(`${whole.replace(/,/g, "")}${frac}`) * (scale ? SCALE[scale] : 1);
      if (!Number.isFinite(value)) continue;
      const idx = [...new Set(owner.slice(m.index, m.index + all.trimEnd().length).filter((i) => i >= 0))];
      const words = idx.map((i) => line.words[i]);
      const box = words.map((w) => w.bbox).reduce(union);
      out.push({
        kind: unitRaw === "%" ? "pct" : "amount", unit, sign: sign === "+" ? 1 : sign === "-" ? -1 : 0, value,
        text: all.trim(), confidence: Math.min(...words.map((w) => w.confidence)), box, height: box.y1 - box.y0,
      });
    }
  }
  return out;
}

/**
 * Plain numbers read on lines that hold no claim: the figure passes, which read only digits, commas and dots. Each is
 * a second opinion on the digits of a claim at the same spot. Lines with claims are left out so no word votes twice.
 */
function numbersOf(lines: OcrLine[]): { value: number; confidence: number; box: Box }[] {
  const out: { value: number; confidence: number; box: Box }[] = [];
  for (const l of lines) if (!claimsOf([l]).length) for (const w of l.words) {
    const m = /^[+-]?\$?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?%?$/.exec(w.text.trim().replace(MINUS, "-"));
    if (m) out.push({ value: Number(`${m[1].replace(/,/g, "")}${m[2] ?? ""}`), confidence: w.confidence, box: w.bbox });
  }
  return out;
}

/** What the chain says, in the figures an image can show. Amounts are in the quote (ETH, USDG) as plain numbers. */
export type ChainFigures = {
  quote: string;
  /** Return in percent and PnL in the quote, net (gas taken off when paid in ETH) and gross (before gas). */
  pct: number; pctGross: number; pnl: number; pnlGross: number;
  /** PnL in dollars where the chain prices the quote; null otherwise. */
  usd: number | null;
  /** What the cost of the sold tokens was, in the quote: the scale for "clearly different". */
  cost: number;
  /** Lumeo's own card: the exact words it printed; an honest card reads exactly these. */
  printed?: { pct: string; pnl: string; usd: string | null };
  /** Whether the trades cover the whole position. When false the page never says "doesn't match", only why it can't. */
  complete: boolean;
  why: string | null;
};

/** `sure`: the reading was confirmed (high confidence or a second pass), so an "unsure" means "differs, but not clearly". */
export type FigureCheck = { figure: "return" | "pnl" | "usd"; claim: Claim; read: number; chain: number; unit: string; status: "match" | "mismatch" | "unsure"; sure: boolean };
export type PnlVerdict = { kind: "match" | "mismatch" | "unverified"; checks: FigureCheck[]; reason: string | null };

/** Readings below this are noise; a reading alone needs MISMATCH_CONFIDENCE before it can say "doesn't match". */
const MIN_CONFIDENCE = 25;
export const MISMATCH_CONFIDENCE = 80;

const num = (s: string) => Number(s.replace(/[^\d.]/g, ""));
const signOf = (s: string) => (/^-/.test(s.trim().replace(/^≈\s*/, "")) ? -1 : 1);

/**
 * Judges the claims on an image against the chain. For each figure (the return, the PnL in the quote, the PnL in
 * dollars) it takes the largest claim of that kind (a headline is the biggest text). That reading sees signs, $ and %,
 * so it is the main witness; the figure passes, which read only digits at the same spot, confirm or doubt it. They
 * never vote on a figure with a $ in it: told to read digits only, an OCR turns the $ into an 8 or a 5.
 *
 * A "+" read without its sign often comes out as a 1, 4 or 7 in front of the digits ("+3.33%" read as "13.33%"),
 * so a claim without a sign is also tried without that first digit.
 *
 * - match: the main reading agrees with the chain and the figure passes do not mostly read something else;
 * - doesn't match: the main reading disagrees, is sure (high confidence, or a figure pass read the same) and no
 *   figure pass read the chain's value; on another app's screenshot it must also be far off (apps count fees and
 *   averages differently: within 5% or 1 point is a match, off by more than half and by a quarter of the cost is far)
 *   and the trades must cover the whole position;
 * - can't verify otherwise.
 */
export function judgePnl(lines: OcrLine[], f: ChainFigures): PnlVerdict {
  const claims = claimsOf(lines).filter((c) => c.confidence >= MIN_CONFIDENCE);
  // Figure passes report no useful confidence (tesseract gives 0 with a character whitelist): they count by number.
  const numbers = numbersOf(lines);
  const quoteUnits = new Set([f.quote.toUpperCase(), ...(f.quote.toUpperCase() === "ETH" ? ["WETH"] : [])]);
  const tallest = (cs: Claim[]) => [...cs].sort((a, b) => b.height - a.height)[0];
  const picks: [FigureCheck["figure"], Claim | undefined][] = [
    ["return", tallest(claims.filter((c) => c.kind === "pct"))],
    ["pnl", tallest(claims.filter((c) => c.kind === "amount" && c.unit && quoteUnits.has(c.unit) && !USD_UNITS.has(f.quote.toUpperCase())))],
    ["usd", tallest(claims.filter((c) => c.kind === "amount" && c.unit === "USD"))],
  ];
  // A USDG trade prints its PnL in USDG, which reads as dollars: then the dollar claim is checked as the PnL.
  const usdQuote = USD_UNITS.has(f.quote.toUpperCase());
  const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

  const checks: FigureCheck[] = [];
  for (const [figure, claim] of picks) {
    if (!claim) continue;
    const isPct = figure === "return";
    const asPnl = figure === "pnl" || (figure === "usd" && usdQuote);
    const chain = isPct ? f.pct : asPnl ? f.pnl : f.usd;
    if (chain === null) continue;
    const gross = isPct ? f.pctGross : asPnl ? f.pnlGross : f.pnl ? (f.usd! * f.pnlGross) / f.pnl : f.usd!;
    const unit = isPct ? "%" : asPnl ? f.quote : "USD";

    const cands = [claim.value];
    const core = /^[+-]?\s?\$?\s?(\d[\d,]*(?:\.\d+)?)/.exec(claim.text)?.[1] ?? "";
    if (claim.sign === 0 && /^[147]\d/.test(core) && !/[KMB]/.test(claim.text)) cands.push(Number(core.slice(1).replace(/,/g, "")));
    const figures = claim.text.includes("$") ? [] : numbers.filter((n) => overlap(n.box, claim.box) > 0.5 && n.value !== 0).map((n) => n.value);
    const confirmed = claim.confidence >= MISMATCH_CONFIDENCE || figures.some((v) => cands.some((c) => same(c, v)));
    const confirmedRead = cands.find((c) => figures.some((v) => same(c, v))) ?? cands[0];

    let status: FigureCheck["status"], read: number, said: number;
    if (f.printed) {
      const printed = isPct ? f.printed.pct : asPnl ? f.printed.pnl : f.printed.usd;
      if (printed === null) continue;
      const want = num(printed), wantSign = signOf(printed);
      said = wantSign * want;
      const signFlip = claim.sign !== 0 && claim.sign !== wantSign && claim.confidence >= MISMATCH_CONFIDENCE;
      const supports = cands.some((c) => same(c, want)) && !signFlip;
      const fWant = figures.filter((v) => same(v, want)).length;
      if (supports && fWant >= figures.length - fWant) { status = "match"; read = said; }
      else if (signFlip) { status = "mismatch"; read = claim.sign * confirmedRead; }
      else if (!supports && confirmed && fWant === 0) { status = "mismatch"; read = (claim.sign || wantSign) * confirmedRead; }
      else { status = "unsure"; read = (claim.sign || wantSign) * confirmedRead; }
    } else {
      said = chain;
      const signed = (c: number) => (claim.sign || Math.sign(chain) || 1) * c;
      const dist = (c: number, t: number) => (claim.sign === 0 ? Math.abs(Math.abs(c) - Math.abs(t)) : Math.abs(signed(c) - t));
      const scale = isPct ? 100 : asPnl ? f.cost : f.pnl ? Math.abs((f.usd! / f.pnl) * f.cost) : 0;
      const near = (c: number) => [chain, gross].some((t) => dist(c, t) <= Math.max(0.01 * scale, 0.05 * Math.abs(t)));
      const far = (c: number) => [chain, gross].every((t) => Math.abs(signed(c) - t) > Math.max(0.25 * scale, 0.5 * Math.abs(t)));
      const supports = cands.some(near);
      const fNear = figures.filter(near).length;
      const match = cands.find(near);
      if (supports && fNear >= figures.length - fNear) { status = "match"; read = signed(match!); }
      else if (!supports && confirmed && fNear === 0 && f.complete && cands.every(far)) { status = "mismatch"; read = signed(confirmedRead); }
      else { status = "unsure"; read = signed(confirmedRead); }
    }
    checks.push({ figure, claim, read, chain: said, unit, status, sure: confirmed });
  }

  if (checks.some((c) => c.status === "mismatch")) return { kind: "mismatch", checks, reason: null };
  if (checks.some((c) => c.status === "match")) return { kind: "match", checks, reason: null };
  if (!checks.length) return { kind: "unverified", checks, reason: `No PnL figure could be read on the image: a percent, or an amount in ${f.quote} or dollars.` };
  if (!f.complete) return { kind: "unverified", checks, reason: f.why };
  if (!f.printed && checks.some((c) => c.sure)) return { kind: "unverified", checks, reason: "The figures differ from the chain's, but not clearly. The screenshot may show part of the position (one sell of several), or the app may count fees and averages its own way." };
  return { kind: "unverified", checks, reason: "The figures on the image could not be read surely enough. Compare them by eye with the chain's figures." };
}

/** "+31.25%" / "-0.0412 ETH" / "+$1,204.53": a figure as the page shows it. */
export function showFigure(v: number, unit: string): string {
  const s = v < 0 ? "-" : v > 0 ? "+" : "";
  const a = Math.abs(v);
  const body = a.toLocaleString("en-US", { maximumFractionDigits: unit === "%" || unit === "USD" ? 2 : a >= 1 ? 4 : 6 });
  return unit === "%" ? `${s}${body}%` : unit === "USD" ? `${s}$${body}` : `${s}${body} ${unit}`;
}

/** How far a figure is from the chain's, in words: "281.25 points more", "10.1 times the chain's". */
export function howFar(c: Pick<FigureCheck, "read" | "chain" | "unit">): string {
  const d = c.read - c.chain;
  if (Math.sign(c.read) !== Math.sign(c.chain) && c.chain !== 0 && c.read !== 0) return c.chain < 0 ? "a gain where the chain shows a loss" : "a loss where the chain shows a gain";
  if (c.unit === "%") return `${Math.abs(d).toLocaleString("en-US", { maximumFractionDigits: 2 })} points ${d > 0 ? "more" : "less"}`;
  const ratio = Math.abs(c.read / c.chain);
  if (c.chain !== 0 && ratio >= 2) return `${ratio.toLocaleString("en-US", { maximumFractionDigits: 1 })} times the chain's`;
  return `${showFigure(Math.abs(d), c.unit).replace(/^\+/, "")} ${d > 0 ? "more" : "less"}`;
}

// ---- a wallet's position from a window of blocks ------------------------------------------------------------------

export type Position = {
  trades: Trade[];
  /** Transactions that moved the token in or out of the wallet without being one of its own trades. */
  moves: string[];
  /** Balance at the start of the window: balance at its end minus every move inside it. */
  start: bigint; end: bigint;
  bought: bigint; sold: bigint; buys: number; sells: number;
  pnl: Pnl | null;
  complete: boolean; why: string | null;
};

/**
 * The wallet's trades of a token in a window, as the chain has them: every transaction that moved the token in or out
 * of the wallet (from the window's Transfer logs), each decoded as a trade when the wallet sent it and it paid or
 * received one other asset. The realized PnL is the whole position's only when the wallet held none of the token
 * before the window and nothing came in or went out except by its own trades.
 */
export function positionOf(wallet: string, token: string, txs: RawTx[], end: bigint, opts: { window: string; units: (raw: bigint) => string }): Position {
  wallet = wallet.toLowerCase(); token = token.toLowerCase();
  const trades: Trade[] = [], moves: string[] = [];
  let net = 0n;
  for (const t of [...txs].sort((a, b) => a.block - b.block || a.index - b.index)) {
    const d = walletDeltas(t.logs, wallet).get(token) ?? 0n;
    if (d === 0n) continue;
    net += d;
    if (t.from.toLowerCase() !== wallet) { moves.push(t.hash); continue; }
    try { trades.push(decodeTrade(t, token)); } catch { moves.push(t.hash); }
  }
  const start = end - net;
  const buys = trades.filter((t) => t.side === "buy"), sells = trades.filter((t) => t.side === "sell");
  let pnl: Pnl | null = null, why: string | null = null;
  if (buys.length && sells.length) {
    try { pnl = computePnl(trades, Infinity); } catch (e) { why = (e as Error).message; }
  }
  if (!trades.length && !moves.length) why = `This wallet did not trade this token in the ${opts.window}. If the trade was older, on another chain or on an exchange, the chain here can't speak for it.`;
  else if (start > 0n) why = `The wallet already held ${opts.units(start)} before the ${opts.window}: what those cost is outside the window. Try a longer one.`;
  else if (start < 0n) why = "The balance and the moves read from the chain do not add up, so Lumeo won't judge this one.";
  else if (moves.length) why = `${moves.length === 1 ? "One move" : `${moves.length} moves`} of the token in or out of the wallet ${moves.length === 1 ? "was" : "were"} not a trade (a send, an airdrop or a contract), so part of the cost or proceeds is unknown.`;
  else if (!sells.length) why = "There is no sell in the window, so nothing was realized yet: an unrealized PnL depends on the price and can't be checked here.";
  else if (!buys.length) why = "There is no buy in the window, so the cost of what was sold is unknown.";
  return {
    trades, moves, start, end, buys: buys.length, sells: sells.length,
    bought: buys.reduce((s, t) => s + t.tokenRaw, 0n), sold: sells.reduce((s, t) => s + t.tokenRaw, 0n),
    pnl, complete: !!pnl && !why, why,
  };
}

/** The chain's figures for a PnL, from raw amounts. `usdPerQuote` is dollars per one unit of the quote (null if none). */
export function figuresOf(p: Pnl, quote: { symbol: string; decimals: number }, usdPerQuote: number | null, complete: boolean, why: string | null, printed?: ChainFigures["printed"]): ChainFigures {
  const units = (raw: bigint) => Number(exactUnits(raw, quote.decimals));
  const cost = units(p.costOfSold);
  const pnl = units(p.net), pnlGross = units(p.gross);
  return {
    quote: quote.symbol, cost, pnl, pnlGross,
    pct: Number(p.bps100) / 100, pctGross: cost ? (pnlGross / cost) * 100 : 0,
    usd: usdPerQuote === null ? null : pnl * usdPerQuote,
    printed, complete, why,
  };
}
