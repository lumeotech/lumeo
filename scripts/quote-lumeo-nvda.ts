// Read-only check of the $LUMEO -> NVDA route for the collab NVDA pot, so the owner can see whether a HolderVault
// funded in $LUMEO could swap to NVDA. Reads only, through robinhood.drpc.org: no keys, nothing is sent.
//   1. NVDA, USDG and the SwapRouter02 from Idlex's HolderVault (the second vault uses the same ones), the factory
//      from the router.
//   2. Every Uniswap v3 pool for $LUMEO/USDG, USDG/NVDA and $LUMEO/NVDA at the four fee tiers, with its liquidity.
//   3. With QUOTER_V2 set: QuoterV2.quoteExactInput for each path that has pools, at a few sizes, and how much worse
//      each size does than the smallest one (the price impact).
// Usage: node --experimental-strip-types scripts/quote-lumeo-nvda.ts
//        QUOTER_V2=0x... node --experimental-strip-types scripts/quote-lumeo-nvda.ts
import { keccak_256 } from "@noble/hashes/sha3.js";
import { IDLEX } from "../src/lib/idlex-stats.ts";

const RPC = "https://robinhood.drpc.org";
const LUMEO = (process.env.LUMEO_TOKEN ?? "0x5be717bedbd31be918e7ba830da24b851055454d").toLowerCase();
const QUOTER = process.env.QUOTER_V2?.toLowerCase();
const FEES = [100, 500, 3000, 10000];
const SIZES = [10_000n, 100_000n, 1_000_000n, 10_000_000n]; // whole $LUMEO

let id = 0;
async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  for (let tries = 0; ; tries++) {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }), signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({ error: { message: `HTTP ${r.status}` } }))) as { result?: T; error?: { message?: string } };
    if (j.result !== undefined && !j.error) return j.result;
    const msg = j.error?.message ?? "no result";
    if (tries < 4 && /rate limit|429|too many/i.test(msg)) { await new Promise((ok) => setTimeout(ok, 600 * 2 ** tries)); continue; }
    throw new Error(`${method}: ${msg}`);
  }
}
const sel = (sig: string) => Buffer.from(keccak_256(new TextEncoder().encode(sig))).toString("hex").slice(0, 8);
const pad = (hex: string) => hex.replace(/^0x/, "").padStart(64, "0");
const call = (to: string, data: string) => rpc<string>("eth_call", [{ to, data }, "latest"]);
const addr = (word: string) => `0x${word.slice(-40)}`.toLowerCase();
const read = async (to: string, sig: string) => addr(await call(to, `0x${sel(sig)}`));

const [nvda, usdg, router] = await Promise.all([read(IDLEX.vault, "nvda()"), read(IDLEX.vault, "usdg()"), read(IDLEX.vault, "router()")]);
const [factory, weth] = await Promise.all([read(router, "factory()"), read(router, "WETH9()")]);
const decimals = Number(BigInt(await call(LUMEO, `0x${sel("decimals()")}`)));
const name: Record<string, string> = { [LUMEO]: "$LUMEO", [usdg]: "USDG", [nvda]: "NVDA", [weth]: "WETH" };
console.log(`From Idlex's HolderVault: NVDA ${nvda}, USDG ${usdg}, router ${router}, factory ${factory}, WETH ${weth}. $LUMEO ${LUMEO} (${decimals} decimals).\n`);

// Routes tried, token by token: straight to NVDA, through USDG (Idlex's own route), through WETH.
const ROUTES = [[LUMEO, nvda], [LUMEO, usdg, nvda], [LUMEO, weth, nvda], [LUMEO, weth, usdg, nvda]];
type Pool = { a: string; b: string; fee: number; pool: string; liquidity: bigint };
const pools: Pool[] = [];
const pairs = new Map<string, [string, string]>();
for (const r of ROUTES) for (let i = 0; i + 1 < r.length; i++) pairs.set(`${r[i]}-${r[i + 1]}`, [r[i], r[i + 1]]);
for (const [a, b] of pairs.values()) {
  for (const fee of FEES) {
    const pool = addr(await call(factory, `0x${sel("getPool(address,address,uint24)")}${pad(a)}${pad(b)}${pad(fee.toString(16))}`));
    if (BigInt(pool) === 0n) continue;
    const liquidity = BigInt(await call(pool, `0x${sel("liquidity()")}`));
    pools.push({ a, b, fee, pool, liquidity });
  }
}
console.log("Pools:");
if (!pools.length) console.log("  none");
for (const p of pools) console.log(`  ${name[p.a]}/${name[p.b]} fee ${p.fee}: ${p.pool}, liquidity ${p.liquidity}${p.liquidity === 0n ? " (EMPTY)" : ""}`);

const live = (a: string, b: string) => pools.filter((p) => p.a === a && p.b === b && p.liquidity > 0n).map((p) => p.fee);
// Every fee combination with liquidity at each hop, as a Uniswap v3 path (token, fee, token, ...).
const paths: { label: string; hex: string }[] = ROUTES.flatMap((r) => {
  let out = [{ label: name[r[0]], hex: r[0].slice(2) }];
  for (let i = 0; i + 1 < r.length; i++) {
    out = out.flatMap((p) => live(r[i], r[i + 1]).map((f) => ({ label: `${p.label} -${f}-> ${name[r[i + 1]]}`, hex: `${p.hex}${f.toString(16).padStart(6, "0")}${r[i + 1].slice(2)}` })));
  }
  return out;
});
console.log(`\nPaths with liquidity at every hop: ${paths.length ? paths.map((p) => p.label).join("; ") : "none. A vault funded in $LUMEO could not swap to NVDA today."}`);

if (!paths.length) process.exit(0);
if (!QUOTER) {
  console.log("\nSet QUOTER_V2 to the Uniswap QuoterV2 on Robinhood Chain to quote these paths.");
  process.exit(0);
}
const encodeQuote = (hex: string, amount: bigint) => {
  const bytes = hex.length / 2;
  const data = hex.padEnd(Math.ceil(bytes / 32) * 64, "0");
  return `0x${sel("quoteExactInput(bytes,uint256)")}${pad("40")}${pad(amount.toString(16))}${pad(bytes.toString(16))}${data}`;
};
for (const p of paths) {
  console.log(`\n${p.label}`);
  let first: number | null = null;
  for (const size of SIZES) {
    const amountIn = size * 10n ** BigInt(decimals);
    try {
      const out = BigInt(`0x${(await call(QUOTER, encodeQuote(p.hex, amountIn))).slice(2, 66)}`);
      const per = Number(out) / Number(amountIn); // NVDA has 18 decimals, like $LUMEO
      first ??= per;
      const impact = first > 0 ? ((1 - per / first) * 100).toFixed(2) : "?";
      console.log(`  ${size.toLocaleString("en-US")} $LUMEO -> ${(Number(out) / 1e18).toFixed(6)} NVDA (${impact}% worse than the smallest size)`);
    } catch (e) {
      console.log(`  ${size.toLocaleString("en-US")} $LUMEO -> quote failed: ${(e as Error).message.slice(0, 120)}`);
    }
  }
}
