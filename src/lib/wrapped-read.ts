import { isAddress } from "./agent.ts";
import { blockTime, call, headBlock } from "./chain-read.ts";
import { asset, ethUsdInPool } from "./pnl-read.ts";
import { ETH, ETH_USD_POOLS, USDG, type RawTx, type Trade } from "./pnl.ts";
import { withBackoff } from "./tx-cache.ts";
import { batch, PER_BATCH } from "./wallet-read.ts";
import { byToken, mapLimit, MAX_SENT, sentBlocks, swapOf, swapUsdE6, tally, YEAR, YEAR_END, yearPnl, type Sent, type WrappedFigures } from "./wrapped.ts";

/**
 * Reads a wallet's year for the Wrapped card, in the visitor's browser, from Robinhood Chain's public RPC (the archive
 * mirror first, since the nonce is read at past blocks): no Lumeo server in between, so no Worker limit applies. The
 * blocks the wallet sent from are kept in this browser, so reading the same wallet again only reads the new blocks.
 */

const hex = (n: number) => `0x${n.toString(16)}`;
const CONCURRENCY = 16;
const CACHE = "lumeo.wrapped.v1.";

type RpcBlock = { timestamp: string; transactions: { hash: string; from: string; value: string; transactionIndex: string }[] };
type RpcReceipt = { status: string; gasUsed: string; effectiveGasPrice?: string; logs: { address: string; topics: string[]; data: string; removed?: boolean }[] };
type Cached = { to: number; nonce: number; sent: Sent };

/** The figures, and every swap with its dollar size (null when it could not be read), for the proof page. */
export type WrappedRead = { figures: WrappedFigures; swaps: Trade[]; usd: (bigint | null)[] };

function cacheGet(wallet: string): Cached | null {
  try { const c = JSON.parse(localStorage.getItem(CACHE + wallet) ?? "null") as Cached | null; return c && Number.isSafeInteger(c.to) && Array.isArray(c.sent) ? c : null; } catch { return null; }
}
function cachePut(wallet: string, c: Cached) {
  try { localStorage.setItem(CACHE + wallet, JSON.stringify(c)); } catch { /* storage full or blocked: the next read starts over */ }
}

/** The last block of the year: the head while the year runs, else the last block before 1 January. */
async function yearTo(ask: <T>(m: string, p: unknown[]) => Promise<T>, signal?: AbortSignal): Promise<number> {
  const head = await headBlock(signal);
  if ((await blockTime(head, signal)) < YEAR_END) return head;
  let lo = 0, hi = head; // time(lo) < YEAR_END <= time(hi)
  while (hi - lo > 1) {
    const m = Math.floor((lo + hi) / 2);
    const b = await ask<{ timestamp: string } | null>("eth_getBlockByNumber", [hex(m), false]);
    if (b && Number(BigInt(b.timestamp)) < YEAR_END) lo = m; else hi = m;
  }
  return lo;
}

/** The wallet's year up to block `to` (the year's last block so far when not given), as the card's figures. */
export async function readWrapped(wallet: string, opts: { to?: number; signal?: AbortSignal; onStep?: (s: string) => void } = {}): Promise<WrappedRead> {
  const { signal, onStep } = opts;
  if (!isAddress(wallet)) throw new Error("The wallet is a 0x address of 42 characters.");
  const w = wallet.toLowerCase();
  const ask = <T,>(m: string, p: unknown[]) => withBackoff(() => call<T>(m, p, signal), 4, 500);

  onStep?.("Finding the year's last block…");
  const to = opts.to ?? await yearTo(ask, signal);
  const [nonceHex, code, toTime] = await Promise.all([ask<string>("eth_getTransactionCount", [w, hex(to)]), ask<string>("eth_getCode", [w, hex(to)]), blockTime(to, signal)]);
  if (toTime >= YEAR_END) throw new Error(`Block ${to.toLocaleString("en-US")} is after ${YEAR}.`);
  // A wallet with contract code (other than an EIP-7702 delegation) sends nothing itself: its trades come through others.
  if (code && code !== "0x" && !code.startsWith("0xef0100")) throw new Error("That address is a contract or a smart wallet. Wrapped reads wallets that send their own transactions.");
  const nonce = Number(BigInt(nonceHex));
  if (nonce === 0) throw new Error(`This wallet sent no transactions on Robinhood Chain in ${YEAR}.`);
  if (nonce > MAX_SENT) throw new Error(`This wallet sent ${nonce.toLocaleString("en-US")} transactions in ${YEAR}, more than one card reads (${MAX_SENT.toLocaleString("en-US")}): that is a bot's year.`);

  // Blocks found before (in this browser) are kept; only the blocks after them are searched.
  // A cache that reaches past `to` already holds every block up to it. Either way each block is checked below.
  const c = cacheGet(w);
  const known: Sent = c ? c.sent.filter(([b]) => b <= to) : [];
  let sent: Sent;
  if (c && c.to >= to) sent = known;
  else {
    const [from, fromNonce] = c ? [c.to, c.nonce] : [0, 0];
    let reads = 0, found = 0;
    const nonceAt = async (b: number) => { reads++; return Number(BigInt(await ask<string>("eth_getTransactionCount", [w, hex(b)]))); };
    const say = (n: number) => onStep?.(`Finding the wallet's ${nonce.toLocaleString("en-US")} transactions: ${(fromNonce + n).toLocaleString("en-US")} found, ${reads.toLocaleString("en-US")} reads`);
    say(0);
    const tick = setInterval(() => say(found), 1000);
    try { sent = [...known, ...(await sentBlocks(nonceAt, from, to, fromNonce, nonce, { concurrency: CONCURRENCY, onFound: (n) => { found = n; } }))]; } finally { clearInterval(tick); }
  }
  if (sent.reduce((s, [, n]) => s + n, 0) !== nonce) throw new Error("The chain's answers did not add up; try again in a minute.");
  if (!c || c.to < to) cachePut(w, { to, nonce, sent });

  // Blocks and receipts are history, not state: Daybreak serves them, 20 to a batch.
  const txs: RawTx[] = [];
  for (let i = 0; i < sent.length; i += PER_BATCH) {
    onStep?.(`Reading the wallet's transactions: ${Math.round((i / sent.length) * 100)}%`);
    const part = sent.slice(i, i + PER_BATCH);
    const blocks = await batch<RpcBlock | null>(part.map(([b]) => ({ method: "eth_getBlockByNumber", params: [hex(b), true] })), signal);
    const mine = blocks.flatMap((blk, k) => {
      const [b, n] = part[k];
      if (!blk) throw new Error(`Block ${b} could not be read; try again in a minute.`);
      const own = blk.transactions.filter((t) => t.from.toLowerCase() === w);
      if (own.length !== n) throw new Error(`Block ${b} holds ${own.length} of the wallet's transactions where its nonce says ${n}; try again in a minute.`);
      return own.map((t) => ({ t, b, time: Number(BigInt(blk.timestamp)) }));
    });
    for (let j = 0; j < mine.length; j += PER_BATCH) {
      const chunk = mine.slice(j, j + PER_BATCH);
      const receipts = await batch<RpcReceipt | null>(chunk.map(({ t }) => ({ method: "eth_getTransactionReceipt", params: [t.hash] })), signal);
      receipts.forEach((r, k) => {
        const { t, b, time } = chunk[k];
        if (!r) throw new Error(`Transaction ${t.hash.slice(0, 10)}… could not be read; try again in a minute.`);
        if (r.status !== "0x1") return; // failed: it traded nothing
        txs.push({
          hash: t.hash.toLowerCase(), block: b, index: Number(BigInt(t.transactionIndex)), time, from: w, value: BigInt(t.value),
          gasWei: BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice ?? "0x0"), logs: r.logs.filter((l) => !l.removed).map((l) => ({ address: l.address, topics: l.topics, data: l.data })),
        });
      });
    }
  }
  txs.sort((a, b) => a.block - b.block || a.index - b.index);
  const swaps = txs.map(swapOf);
  const real = swaps.filter((s) => s !== null);
  if (!real.length) throw new Error(`This wallet made no swaps on Robinhood Chain in ${YEAR}.`);
  const t = tally(real);

  onStep?.("Reading ETH's dollar price at each swap…");
  // Each UTC day's ETH price comes from the WETH/USDG pool holding the most USDG at that day's first swap, read at
  // each swap's own block: one read per swap instead of seven, and every price is the chain's.
  const dayPool = new Map<number, Promise<string | null>>();
  const firstOfDay = new Map<number, number>();
  for (const s of real) { const d = Math.floor(s.time / 86400); if (!firstOfDay.has(d)) firstOfDay.set(d, s.block); }
  // Every pool's balance must answer: a pool left out by a busy RPC would change which pool prices the day.
  const deepestPool = async (b: number): Promise<string | null> => {
    const bal = await Promise.all(ETH_USD_POOLS.map((p) => withBackoff(() => call<string>("eth_call", [{ to: USDG, data: `0x70a08231${p.slice(2).padStart(64, "0")}` }, hex(b)], signal), 5, 1000).then((h) => BigInt(h.slice(0, 66)))));
    const i = bal.reduce((bi, v, k) => (v > bal[bi] ? k : bi), 0);
    return bal[i] === 0n ? null : ETH_USD_POOLS[i];
  };
  const ethAt = new Map<number, Promise<bigint | null>>();
  const perEth =(b: number, time: number) => {
    const d = Math.floor(time / 86400);
    if (!dayPool.has(d)) dayPool.set(d, deepestPool(firstOfDay.get(d) ?? b).catch(() => null));
    if (!ethAt.has(b)) ethAt.set(b, dayPool.get(d)!.then((p) => (p ? withBackoff(() => ethUsdInPool(p, b, signal), 5, 1000) : null)).catch(() => null));
    return ethAt.get(b)!;
  };
  let priced = 0;
  const usd = await mapLimit(real, 3, async (s) => {
    const v = swapUsdE6(s, s.quote === ETH && s.token !== USDG ? await perEth(s.block, s.time) : null);
    onStep?.(`Reading ETH's dollar price at each swap: ${Math.round((++priced / real.length) * 100)}%`);
    return v;
  });
  const unpriced = usd.filter((v) => v === null).length;

  onStep?.("Working out each token's realized PnL…");
  let best: WrappedFigures["best"] = null;
  for (const [token, trades] of byToken(real)) {
    const p = yearPnl(trades);
    if (!p || p.net <= 0n) continue;
    const lastSell = [...p.trades].reverse().find((x) => x.side === "sell")!;
    const usdE6 = p.quote === USDG ? p.net : await perEth(lastSell.block, lastSell.time).then((e) => (e === null ? null : (p.net * e) / 10n ** 18n));
    if (usdE6 !== null && usdE6 > 0n && (!best || usdE6 > best.usdE6)) best = { symbol: token, usdE6 };
  }
  const names = new Map<string, string>();
  const name = async (a: string) => { if (!names.has(a)) names.set(a, await asset(a, signal).then((x) => x.symbol).catch(() => `${a.slice(0, 6)}…`)); return names.get(a)!; };

  const figures: WrappedFigures = {
    wallet: w, to, toTime, sent: nonce, swaps: t.swaps, tokens: t.tokens,
    top: t.top && { symbol: await name(t.top.token), count: t.top.count },
    days: t.days, first: t.first, months: t.months,
    volumeE6: unpriced ? null : usd.reduce<bigint>((s, v) => s + v!, 0n), unpriced,
    best: best && { symbol: await name(best.symbol), usdE6: best.usdE6 },
  };
  return { figures, swaps: real, usd };
}
