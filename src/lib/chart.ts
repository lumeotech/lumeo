import { displayFigure, exactUnits } from "./agent.ts";
import { SITE } from "./proof.ts";

/**
 * The onchain chart card (update 22): a token's activity over a recent window, read from the chain's Transfer logs
 * and nothing else. Every figure is a count or an exact sum of those logs: transfers, volume (summed as BigInt, in
 * the token's own units) and active addresses. The card's QR opens /chart with the same block range, where the
 * visitor's own browser reads the same logs again and gets the same figures.
 *
 * Holders are not offered: an exact holder count needs every Transfer since the token was made, which the public
 * endpoints cannot serve in one sitting (they answer 100 blocks per query).
 */

export const CHART_METRICS = ["transfers", "volume", "addresses"] as const;
export type ChartMetric = (typeof CHART_METRICS)[number];
export const METRIC_LABEL: Record<ChartMetric, string> = { transfers: "Transfers", volume: "Volume", addresses: "Active addresses" };

/** The public endpoints answer at most this many blocks per log query. */
export const LOG_STEP = 100;
/** About an hour of Robinhood Chain (≈0.1 s blocks): 360 queries, read in the browser in about 10 seconds. */
export const MAX_SPAN = 36_000;
export const BUCKETS = 12;
export const WINDOWS = [
  { id: "15m", label: "15 minutes", blocks: 9_000 },
  { id: "1h", label: "1 hour", blocks: 36_000 },
] as const;

/** A neutral example: Wrapped Ether on Robinhood Chain. */
export const EXAMPLE_TOKEN = "0x0bd7d308f8e1639fab988df18a8011f41eacad73";

export type ChartSpec = { token: string; from: number; to: number; buckets: number; metric: ChartMetric };
export type TransferLog = { block: number; from: string; to: string; value: bigint };
export type TokenMeta = { address: string; symbol: string; name: string; decimals: number };
export type Bucket = { from: number; to: number; transfers: number; volume: bigint; addresses: number };
export type ChartData = {
  spec: ChartSpec;
  token: TokenMeta;
  buckets: Bucket[];
  total: { transfers: number; volume: bigint; addresses: number };
  /** Unix seconds of the first and last block, read from the chain. */
  time: { from: number; to: number };
};

const ZERO = "0x0000000000000000000000000000000000000000";
const isAddr = (s: unknown): s is string => typeof s === "string" && /^0x[0-9a-fA-F]{40}$/.test(s);
const isMetric = (s: unknown): s is ChartMetric => CHART_METRICS.includes(s as ChartMetric);

export function validSpec(s: ChartSpec): boolean {
  return isAddr(s.token) && Number.isSafeInteger(s.from) && Number.isSafeInteger(s.to) && s.from > 0 && s.to >= s.from &&
    s.to - s.from + 1 <= MAX_SPAN && Number.isInteger(s.buckets) && s.buckets >= 2 && s.buckets <= 48 && isMetric(s.metric);
}

/** The proof link the card's QR carries. Lower-case, fixed order: one spelling per chart. */
export const chartPath = (s: ChartSpec) => `/chart?t=${s.token.toLowerCase()}&a=${s.from}&b=${s.to}&n=${s.buckets}&m=${s.metric}`;
export const chartUrl = (s: ChartSpec) => `${SITE}${chartPath(s)}`;
export const CHART_URL = /^https:\/\/lumeo\.technology\/chart\?t=0x[0-9a-f]{40}&a=\d{1,15}&b=\d{1,15}&n=\d{1,2}&m=(transfers|volume|addresses)$/;

export function parseChartQuery(q: URLSearchParams | Record<string, string | string[] | undefined>): ChartSpec | null {
  const get = (k: string) => { const v = q instanceof URLSearchParams ? q.get(k) : q[k]; return typeof v === "string" ? v : null; };
  const num = (k: string) => { const v = get(k); return v && /^\d{1,15}$/.test(v) ? Number(v) : NaN; };
  const s = { token: (get("t") ?? "").toLowerCase(), from: num("a"), to: num("b"), buckets: num("n"), metric: get("m") as ChartMetric };
  return validSpec(s) ? s : null;
}

/** The block ranges of the log queries for a spec: LOG_STEP blocks each, the last one shorter. */
export function steps(s: Pick<ChartSpec, "from" | "to">): [number, number][] {
  const out: [number, number][] = [];
  for (let a = s.from; a <= s.to; a += LOG_STEP) out.push([a, Math.min(s.to, a + LOG_STEP - 1)]);
  return out;
}

/** The logs counted into equal block ranges. A transfer counts in volume and transfers; both ends count as active. */
export function bucketize(spec: ChartSpec, logs: TransferLog[]): Pick<ChartData, "buckets" | "total"> {
  const span = spec.to - spec.from + 1;
  const edges = Array.from({ length: spec.buckets + 1 }, (_, i) => spec.from + Math.round((span * i) / spec.buckets));
  const buckets: Bucket[] = [];
  const sets: Set<string>[] = [];
  for (let i = 0; i < spec.buckets; i++) { buckets.push({ from: edges[i], to: edges[i + 1] - 1, transfers: 0, volume: 0n, addresses: 0 }); sets.push(new Set()); }
  const all = new Set<string>();
  let volume = 0n, transfers = 0;
  for (const l of logs) {
    if (l.block < spec.from || l.block > spec.to) continue;
    let i = Math.min(spec.buckets - 1, Math.floor(((l.block - spec.from) * spec.buckets) / span));
    while (i > 0 && l.block < buckets[i].from) i--;
    while (i < spec.buckets - 1 && l.block > buckets[i].to) i++;
    const b = buckets[i];
    b.transfers++; b.volume += l.value; transfers++; volume += l.value;
    for (const a of [l.from.toLowerCase(), l.to.toLowerCase()]) if (a !== ZERO) { sets[i].add(a); all.add(a); }
  }
  buckets.forEach((b, i) => { b.addresses = sets[i].size; });
  return { buckets, total: { transfers, volume, addresses: all.size } };
}

const group = (n: number) => n.toLocaleString("en-US");

/** A bucket's value for the metric, exactly, as text (volume in the token's units, every decimal). */
export function exactValue(metric: ChartMetric, b: Pick<Bucket, "transfers" | "volume" | "addresses">, decimals: number): string {
  return metric === "volume" ? exactUnits(b.volume, decimals) : String(metric === "transfers" ? b.transfers : b.addresses);
}

/** Bar heights (0–1). Volume is compared as BigInt, so huge sums keep their order. */
export function barHeights(metric: ChartMetric, buckets: Bucket[]): number[] {
  if (metric !== "volume") {
    const v = buckets.map((b) => (metric === "transfers" ? b.transfers : b.addresses));
    const max = Math.max(1, ...v);
    return v.map((x) => x / max);
  }
  const max = buckets.reduce((m, b) => (b.volume > m ? b.volume : m), 0n);
  if (max === 0n) return buckets.map(() => 0);
  return buckets.map((b) => Number((b.volume * 10_000n) / max) / 10_000);
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const utcTime = (t: number) => { const d = new Date(t * 1000); return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`; };
export const utcDate = (t: number) => { const d = new Date(t * 1000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

/** A symbol safe for a headline: letters and digits, at most 12. */
export const symbolOf = (t: TokenMeta) => t.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || "token";

/**
 * The card's words. The headline carries the total exactly as counted (volume is cut, never rounded, to two
 * decimals, like the proof page's figure; the exact sum is on the proof page and in the receipt).
 */
export function chartWords(d: ChartData): { headline: string; support: string; source: string; figure: string } {
  const sym = symbolOf(d.token);
  const figure = d.spec.metric === "volume" ? displayFigure(exactUnits(d.total.volume, d.token.decimals), 2)
    : group(d.spec.metric === "transfers" ? d.total.transfers : d.total.addresses);
  const headline = d.spec.metric === "volume" ? `${figure} ${sym} moved`
    : d.spec.metric === "transfers" ? `${figure} ${sym} transfers` : `${figure} active ${sym} addresses`;
  const mins = Math.max(1, Math.round((d.time.to - d.time.from) / 60));
  const support = `${utcTime(d.time.from)}–${utcTime(d.time.to)} UTC, ${utcDate(d.time.to)} · ${mins >= 60 && mins % 60 === 0 ? `${mins / 60} hour${mins > 60 ? "s" : ""}` : `${mins} minutes`} on Robinhood Chain`;
  const source = `Blocks ${group(d.spec.from)}–${group(d.spec.to)}. Scan to read them again: lumeo.technology/chart`;
  return { headline, support, source, figure };
}

// ---- JSON-RPC decoding (shared by the reader and its tests) ------------------------------------------------------

export const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export type RpcLog = { blockNumber: string; topics: string[]; data: string; removed?: boolean };

/** A Transfer(address,address,uint256) log as numbers and addresses; null for anything else (e.g. an ERC-721 id). */
export function decodeTransfer(l: RpcLog): TransferLog | null {
  if (l.removed || l.topics?.[0]?.toLowerCase() !== TRANSFER_TOPIC || l.topics.length !== 3 || !/^0x[0-9a-fA-F]{64}$/.test(l.data ?? "")) return null;
  return { block: Number(BigInt(l.blockNumber)), from: `0x${l.topics[1].slice(-40)}`.toLowerCase(), to: `0x${l.topics[2].slice(-40)}`.toLowerCase(), value: BigInt(l.data) };
}

const utf8 = (hex: string) => new TextDecoder().decode(new Uint8Array((hex.match(/../g) ?? []).map((b) => parseInt(b, 16))));

/** An ABI-encoded string return value (symbol(), name()); also the old bytes32 style. */
export function decodeAbiString(hex: string): string {
  const s = hex.replace(/^0x/, "");
  if (!/^[0-9a-fA-F]*$/.test(s)) return "";
  if (s.length === 64) return utf8(s).replace(/\0+$/, "");
  if (s.length < 128) return "";
  const len = parseInt(s.slice(64, 128), 16);
  if (!Number.isFinite(len) || len > 200) return "";
  return utf8(s.slice(128, 128 + len * 2));
}
