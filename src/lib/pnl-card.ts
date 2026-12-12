import type { CardSpec, Signal } from "./cards.ts";
import { heldText, NOT_ADVICE, NOT_CHECKED, pctText, pnlProofLine, pnlUrl, priceText, shortAddr, signedUnits, type Asset, type Pnl } from "./pnl.ts";

/**
 * What a PnL card says (update 31), from the chain or typed by its maker. Pure: the card is planned from these words
 * by the card engine, and the same words go on the proof page.
 */

export type PnlWords = {
  token: string; quote: string;
  pct: string; pnl: string; usd: string | null;
  entry: string; exit: string; held: string;
  wallet: string | null; date: string; series: number[]; gain: boolean;
  /** A typed trade's side and leverage ("Long 10x"), as exchanges show it; null for a spot trade. */
  side?: string | null;
  /** What the wallet still holds of the token when the card was made ("None", "4.9M"); only when its maker asks. */
  holds?: string | null;
  /** Set when every figure came from the chain: the trades' proof link. */
  proof: { url: string; line: string } | null;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayText = (unix: number) => { const d = new Date(unix * 1000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const usdText = (e6: bigint) => { const s = signedUnits(e6, 6, 2); return s.replace(/^([+-]?)/, "$1$"); };

/** A token amount short enough for a tile: "None", "812.5", "4.94M". Cut toward zero, like every figure. */
export function holdsText(raw: bigint, decimals: number): string {
  if (raw === 0n) return "None";
  const v = Number(signedUnits(raw, decimals, 2, false).replace(/,/g, ""));
  const [d, s] = v >= 1e9 ? [1e9, "B"] : v >= 1e6 ? [1e6, "M"] : v >= 1e4 ? [1e3, "K"] : [1, ""];
  return s ? `${Math.trunc((v / d) * 100) / 100}${s}` : signedUnits(raw, decimals, 2, false);
}

/**
 * Words for a verified card from the chain's numbers. `showWallet` false leaves the wallet off (it is shortened
 * otherwise). `holding`, when given, is what the wallet holds of the token now (update 42): the card then says so.
 */
export function verifiedWords(r: { pnl: Pnl; token: Asset; quote: Asset; usdE6: bigint | null; series: number[]; hashes: string[]; holding?: bigint | null }, showWallet = true): PnlWords {
  const p = r.pnl, q = r.quote, t = r.token;
  return {
    token: t.symbol, quote: q.symbol,
    pct: pctText(p.bps100), pnl: signedUnits(p.net, q.decimals, q.decimals >= 18 ? 4 : 2), usd: r.usdE6 !== null ? usdText(r.usdE6) : null,
    entry: priceText(p.cost, q.decimals, p.bought, t.decimals), exit: priceText(p.proceeds, q.decimals, p.sold, t.decimals), held: heldText(p.closed - p.opened),
    wallet: showWallet ? shortAddr(p.wallet) : null, date: dayText(p.closed), series: r.series, gain: p.net >= 0n,
    holds: r.holding == null ? null : holdsText(r.holding, t.decimals),
    proof: { url: pnlUrl(r.hashes), line: pnlProofLine(r.hashes) },
  };
}

export type ManualInput = { token: string; quote: string; entry: string; exit: string; amount: string; held: string; date: string; side?: "spot" | "long" | "short"; leverage?: string };
/** The example typed mode starts from (and /use-cases shows): a made-up project, made-up numbers. */
export const PNL_EXAMPLE: ManualInput = { token: "ORBIT", quote: "ETH", entry: "0.0012", exit: "0.0019", amount: "250000", held: "3d 4h", date: "9 Dec 2026" };

/** Cut toward zero to `places` decimals, with thousands grouped. */
function cut(v: number, places: number): string {
  const f = 10 ** places, t = Math.trunc(Math.abs(v) * f) / f;
  const [w, d = ""] = t.toFixed(places).split(".");
  const body = `${w.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${d.replace(/0+$/, "") ? `.${d.replace(/0+$/, "")}` : ""}`;
  return `${v < 0 ? "-" : v > 0 ? "+" : ""}${body}`;
}
const num = (s: string) => Number(s.replace(/[, ]/g, ""));

/** Words for a typed card: the maker's own numbers, marked as not checked, with no QR. Null when a number is not one. */
export function manualWords(m: ManualInput): PnlWords | { error: string } {
  const entry = num(m.entry), exit = num(m.exit), amount = num(m.amount);
  if (!(entry > 0) || !(exit > 0) || !(amount > 0)) return { error: "Entry, exit and amount are positive numbers." };
  const perp = m.side === "long" || m.side === "short";
  const lev = perp && m.leverage?.trim() ? num(m.leverage) : 1;
  if (!(lev >= 1 && lev <= 500)) return { error: "Leverage is a number from 1 to 500." };
  // A short gains when the price falls; leverage multiplies the return on margin, not the PnL of the amount held.
  const dir = m.side === "short" ? -1 : 1;
  const pnl = dir * (exit - entry) * amount, pct = dir * (exit / entry - 1) * 100 * lev;
  const clean = (s: string, n: number) => s.replace(/[^A-Za-z0-9$]/g, "").slice(0, n);
  return {
    token: clean(m.token, 12) || "TOKEN", quote: clean(m.quote, 8) || "ETH",
    pct: `${cut(pct, 2)}%`, pnl: cut(pnl, Math.abs(pnl) >= 100 ? 2 : 4), usd: null,
    entry: m.entry.trim(), exit: m.exit.trim(), held: m.held.trim().slice(0, 16), wallet: null, date: m.date.trim().slice(0, 20),
    // Only the maker's two numbers: a straight line from entry to exit, nothing in between is invented.
    series: [entry, exit], gain: pnl >= 0, proof: null,
    side: perp ? `${m.side === "long" ? "Long" : "Short"}${lev > 1 ? ` ${cut(lev, 2).slice(1)}x` : ""}` : null,
  };
}

/** The card: kicker, the signed return, the PnL, the price line, entry/exit/held, wallet and date, proof, disclaimer. */
export function pnlSpec(w: PnlWords): CardSpec {
  const signal: Signal = w.gain ? "gain" : "loss";
  return {
    kicker: `${w.token} · Realized PnL`,
    hero: w.pct, heroSignal: signal,
    sub: `${w.pnl} ${w.quote}${w.usd ? ` · ≈ ${w.usd}` : ""}`, subSignal: signal,
    chart: w.series.length >= 2 ? { kind: "line", series: w.series, signal } : null,
    tiles: [{ label: "Entry", value: w.entry }, { label: "Exit", value: w.exit }, ...(w.held ? [{ label: "Held", value: w.held }] : []), ...(w.holds ? [{ label: "Still holds", value: w.holds }] : [])],
    footer: [w.wallet, w.date].filter(Boolean).join(" · ") || null,
    proof: w.proof ? { line: w.proof.line, qr: w.proof.url } : { line: NOT_CHECKED, qr: null },
    disclaimer: NOT_ADVICE,
    share: {
      pair: `${w.token} / ${w.quote}`,
      side: w.side ? { label: w.side, signal: w.side.startsWith("Long") ? "gain" : "loss" } : null,
      rows: [
        { label: "PnL", value: `${w.pnl} ${w.quote}`, signal }, ...(w.usd ? [{ label: "In USD", value: `≈ ${w.usd}`, signal }] : []),
        { label: "Entry", value: w.entry }, { label: "Exit", value: w.exit }, ...(w.held ? [{ label: "Held", value: w.held }] : []),
        ...(w.holds ? [{ label: "Still holds", value: `${w.holds}${w.holds === "None" ? "" : ` ${w.token}`}` }] : []),
      ],
    },
  };
}
