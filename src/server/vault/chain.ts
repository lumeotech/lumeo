import "server-only";
import {
  createPublicClient, createWalletClient, defineChain, http, parseAbi, parseAbiItem, recoverMessageAddress, zeroHash,
  type Address, type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { RPC_BATCH, type BlockRef, type Meter, type NvdaVault, type Transfer, type VaultChain } from "./runner.ts";

/**
 * Robinhood Chain adapter for the LumeoVault distributor (DRAFT: nothing is deployed). Every RPC request is counted on
 * the tick's Meter (JSON-RPC calls made together are sent as one batched request, which counts once).
 *
 * Env:
 *   VAULT_ADDRESS     the deployed LumeoVault. Without it the job does nothing.
 *   DISTRIBUTOR_KEY   secret: the server wallet holding SWAPPER_ROLE and DISTRIBUTOR_ROLE (never the admin).
 *   CHAIN_RPC_URL     default the public Robinhood Chain RPC. CHAIN_ID default 4663.
 *   VAULT_PAYOUT      "off" stops LumeoVault's own swaps and payouts; its epochs still close, for the NVDA vault.
 *   QUOTER_V2         Uniswap QuoterV2; without it swaps are skipped and the inputs wait in the vault (as in GpuNode).
 *   USDG_PAYOUT_FEE   pool fee USDG -> payout token, default 500. LUMEO_USDG_FEE: $LUMEO -> USDG, default 3000.
 *   SWAP_SLIPPAGE_BPS default 100: the swap floor is a fresh quote minus this.
 *   VAULT_EXCLUDE     extra addresses (comma separated) that never count as holders, e.g. team or treasury wallets.
 * The payout token, USDG, $LUMEO, the router and the epoch clock are read from the vault's immutables.
 *
 * The Lumeo NVDA vault (HolderVault) is paid in the same tick (`nvdaVault`), only when both are set:
 *   NVDA_VAULT_ADDRESS      the deployed HolderVault.
 *   NVDA_DISTRIBUTOR_KEY    secret: its operator wallet, holding DISTRIBUTOR_ROLE there (never its admin).
 *   NVDA_FIRST_EPOCH        its first epoch to pay, in its own numbering (default 0).
 *   NVDA_WHITELIST_BPS      optional secret: the whitelisted wallets' pool, shared equally; the rest goes to holders by
 *                           weight. Unset: one pool by weight, as LumeoVault pays.
 * Swaps into NVDA are not run here: whatever else it holds waits in the vault.
 */
export const VAULT_ENV = {
  vault: process.env.VAULT_ADDRESS as Address | undefined,
  rpc: process.env.CHAIN_RPC_URL || "https://rpc.mainnet.chain.robinhood.com",
  chainId: Number(process.env.CHAIN_ID || "4663"),
  quoter: process.env.QUOTER_V2 as Address | undefined,
  usdgPayoutFee: Number(process.env.USDG_PAYOUT_FEE || "500"),
  lumeoUsdgFee: Number(process.env.LUMEO_USDG_FEE || "3000"),
  slippageBps: Number(process.env.SWAP_SLIPPAGE_BPS || "100"),
  payoutOff: process.env.VAULT_PAYOUT === "off",
  nvdaVault: process.env.NVDA_VAULT_ADDRESS as Address | undefined,
  nvdaFirstEpoch: Number(process.env.NVDA_FIRST_EPOCH || "0"),
  nvdaWhitelistBps: process.env.NVDA_WHITELIST_BPS?.trim() ? Number(process.env.NVDA_WHITELIST_BPS) : undefined,
  exclude: (process.env.VAULT_EXCLUDE ?? "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => /^0x[0-9a-f]{40}$/.test(a)),
};

export const VAULT_ABI = parseAbi([
  "function payout() view returns (address)",
  "function usdg() view returns (address)",
  "function lumeo() view returns (address)",
  "function router() view returns (address)",
  "function genesis() view returns (uint256)",
  "function maxPayoutBps() view returns (uint256)",
  "function epochBudget() view returns (uint256)",
  "function distributed(uint64 epoch) view returns (bool)",
  "function whitelist() view returns (address[])",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function swapToPayout(bytes path, uint256 amountIn, uint256 minOut) returns (uint256)",
  "function distribute(uint64 epoch, address[] holders, uint256[] amounts)",
]);
export const NVDA_VAULT_ABI = parseAbi([
  "function nvda() view returns (address)",
  "function usdg() view returns (address)",
  "function idlex() view returns (address)",
  "function router() view returns (address)",
  "function genesis() view returns (uint256)",
  "function maxPayoutBps() view returns (uint256)",
  "function distributed(uint64 epoch) view returns (bool)",
  "function distribute(uint64 epoch, address[] holders, uint256[] amounts)",
]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)"]);
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const QUOTER = parseAbi(["function quoteExactInput(bytes path, uint256 amountIn) returns (uint256 amountOut, uint160[] a, uint32[] b, uint256 c)"]);

export const chainDef = () =>
  defineChain({
    id: VAULT_ENV.chainId,
    name: "Robinhood Chain",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [VAULT_ENV.rpc] } },
  });

/** A read-only client (not counted): for the rule route's admin check. */
// The public RPC answers 429 under load: retry with a growing delay (viem backs off exponentially from retryDelay).
export const publicClient = () =>
  createPublicClient({ chain: chainDef(), transport: http(VAULT_ENV.rpc, { retryCount: 5, retryDelay: 300, timeout: 15_000 }) });

/** Uniswap v3 path: token, fee, token, fee, token... */
export const packPath = (tokens: Address[], fees: number[]) => {
  let hex = tokens[0].slice(2).toLowerCase();
  for (let i = 0; i < fees.length; i++) hex += fees[i].toString(16).padStart(6, "0") + tokens[i + 1].slice(2).toLowerCase();
  return `0x${hex}` as Hex;
};

/** True when `signer` is a LumeoVault admin (DEFAULT_ADMIN_ROLE). */
export async function isVaultAdmin(signer: Address) {
  if (!VAULT_ENV.vault) return false;
  return publicClient().readContract({ address: VAULT_ENV.vault, abi: VAULT_ABI, functionName: "hasRole", args: [zeroHash, signer] });
}
export { recoverMessageAddress };

/** The server wallet (secret DISTRIBUTOR_KEY) that sends the vault's and PixelRewards' transactions. */
export function distributorAccount(name: "DISTRIBUTOR_KEY" | "NVDA_DISTRIBUTOR_KEY" = "DISTRIBUTOR_KEY") {
  // Wallets export the key without 0x, and a pasted secret can carry spaces or a newline.
  const raw = process.env[name]?.trim();
  if (!raw) throw new Error(`${name} is not set`);
  const key = (raw.startsWith("0x") ? raw : `0x${raw}`) as Hex;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error(`${name} is not 64 hex characters (it has ${key.length - 2})`);
  return privateKeyToAccount(key);
}

/** Blocks probed per round of the block search, in one batched request. */
const PROBES = 16;
/** JSON-RPC calls per batched request. */
const BATCH = RPC_BATCH;
/** The public RPC refuses calls (429) for a few seconds at a time: wait 1, 2 and 4 s before giving up. Each try counts on the Meter. */
const RETRY = { retryCount: 3, retryDelay: 1_000 };

export function vaultChain(meter: Meter): VaultChain {
  const vault = VAULT_ENV.vault;
  if (!vault) throw new Error("VAULT_ADDRESS is not set");
  const chain = chainDef();
  const transport = http(VAULT_ENV.rpc, { batch: { batchSize: BATCH, wait: 0 }, ...RETRY, onFetchRequest: () => meter.spend() });
  const pub = createPublicClient({ chain, transport, pollingInterval: 1_000 });
  let fixed: Promise<{ payout: Address; usdg: Address; lumeo: Address; router: Address; genesis: number }> | null = null;
  const immutables = () =>
    (fixed ??= Promise.all([
      pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "payout" }),
      pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "usdg" }),
      pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "lumeo" }),
      pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "router" }),
      pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "genesis" }),
    ]).then(([payout, usdg, lumeo, router, genesis]) => ({ payout, usdg, lumeo, router, genesis: Number(genesis) })));
  const blockRef = async (n: bigint): Promise<BlockRef> => ({ block: n, t: Number((await pub.getBlock({ blockNumber: n })).timestamp) });

  async function send(functionName: "swapToPayout" | "distribute", args: readonly unknown[]): Promise<Hex> {
    const wallet = createWalletClient({ chain, transport, account: distributorAccount() });
    // The sender leads the error: the log keeps only its start, and a wrong key shows up as the wrong address.
    const { request } = await pub
      .simulateContract({ account: wallet.account, address: vault!, abi: VAULT_ABI, functionName, args: args as never })
      .catch((e: Error & { shortMessage?: string }) => {
        throw new Error(`${functionName} from ${wallet.account.address}: ${e.shortMessage ?? e.message}`);
      });
    const hash = await wallet.writeContract(request as never);
    const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status !== "success") throw new Error(`${functionName} reverted: ${hash}`);
    return hash;
  }

  return {
    async genesis() {
      return (await immutables()).genesis;
    },

    // Probes PROBES blocks across [lo, hi] per round, all in one request, keeping lo.t <= t < hi.t.
    async blockAt(t, after) {
      let hi = await blockRef(await pub.getBlockNumber());
      if (hi.t <= t) return hi;
      let lo = after && after.t <= t ? after : await blockRef(0n);
      while (hi.block - lo.block > 1n) {
        const span = hi.block - lo.block;
        const picks = new Set<bigint>();
        for (let i = 1; i <= PROBES; i++) {
          const n = lo.block + (span * BigInt(i)) / BigInt(PROBES + 1);
          if (n > lo.block && n < hi.block) picks.add(n);
        }
        if (picks.size === 0) picks.add(lo.block + 1n);
        const refs = await Promise.all([...picks].map(blockRef));
        for (const r of refs) {
          if (r.t <= t && r.block > lo.block) lo = r;
          if (r.t > t && r.block < hi.block) hi = r;
        }
      }
      return lo;
    },

    // One getLogs, then the times of the blocks the logs are in (taken from the logs when the node includes them).
    // When too many blocks would need fetching, the range is cut at a block so the call stays within `maxCalls`.
    async transfers(from, to, maxCalls) {
      const { lumeo } = await immutables();
      const raw = await pub.getLogs({ address: lumeo, event: TRANSFER, fromBlock: from, toBlock: to });
      const times = new Map<bigint, number>();
      for (const l of raw) if (l.blockTimestamp != null) times.set(l.blockNumber, Number(l.blockTimestamp));
      let missing = [...new Set(raw.map((l) => l.blockNumber).filter((b) => !times.has(b)))].sort((a, b) => (a < b ? -1 : 1));
      let end = to;
      const room = Math.max(1, maxCalls - 1) * BATCH;
      if (missing.length > room) {
        end = missing[room] - 1n;
        missing = missing.slice(0, room);
      }
      const refs = await Promise.all(missing.map(blockRef));
      for (const r of refs) times.set(r.block, r.t);
      const logs: Transfer[] = raw
        .filter((l) => l.blockNumber <= end)
        .map((l) => ({ block: l.blockNumber, index: l.logIndex, from: l.args.from!, to: l.args.to!, value: l.args.value! }));
      return { logs, times, to: end };
    },

    async lumeoDecimals() {
      const { lumeo } = await immutables();
      return pub.readContract({ address: lumeo, abi: ERC20, functionName: "decimals" });
    },

    async isContract(addresses) {
      const codes = await Promise.all(addresses.map((a) => pub.getCode({ address: a as Address })));
      // EIP-7702 delegated wallets (code 0xef0100...) are people, not contracts: they count.
      return new Map(addresses.map((a, i) => [a, Boolean(codes[i] && codes[i] !== "0x" && !codes[i]!.toLowerCase().startsWith("0xef0100"))]));
    },

    async whitelist() {
      return [...(await pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "whitelist" }))];
    },

    async epochBudget() {
      return pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "epochBudget" });
    },

    async distributed(epoch) {
      return pub.readContract({ address: vault, abi: VAULT_ABI, functionName: "distributed", args: [BigInt(epoch)] });
    },

    // USDG -> payout, and $LUMEO -> USDG -> payout. The floor is a fresh QuoterV2 quote minus the slippage.
    async swapAll() {
      if (!VAULT_ENV.quoter) return { skipped: "QUOTER_V2 not set" };
      const { payout, usdg, lumeo } = await immutables();
      const legs: [Address, Hex][] = [
        [usdg, packPath([usdg, payout], [VAULT_ENV.usdgPayoutFee])],
        [lumeo, packPath([lumeo, usdg, payout], [VAULT_ENV.lumeoUsdgFee, VAULT_ENV.usdgPayoutFee])],
      ];
      const out: Record<string, string> = {};
      for (const [token, path] of legs) {
        const bal = await pub.readContract({ address: token, abi: ERC20, functionName: "balanceOf", args: [vault] });
        if (bal === 0n) continue;
        const { result } = await pub.simulateContract({ address: VAULT_ENV.quoter, abi: QUOTER, functionName: "quoteExactInput", args: [path, bal] });
        const minOut = (result[0] * BigInt(10_000 - VAULT_ENV.slippageBps)) / 10_000n;
        if (minOut === 0n) continue;
        out[token.toLowerCase()] = await send("swapToPayout", [path, bal, minOut]);
      }
      return out;
    },

    async distribute(epoch, holders, amounts) {
      return send("distribute", [BigInt(epoch), holders as Address[], amounts]);
    },

    async excluded() {
      const { usdg, lumeo, router } = await immutables();
      return [vault, usdg, lumeo, router].map((a) => a.toLowerCase()).concat(VAULT_ENV.exclude);
    },
  } satisfies VaultChain;
}

/** The Lumeo NVDA vault for the same tick, or undefined until NVDA_VAULT_ADDRESS and NVDA_DISTRIBUTOR_KEY are both set. */
export function nvdaVault(meter: Meter): NvdaVault | undefined {
  const vault = VAULT_ENV.nvdaVault;
  if (!vault || !process.env.NVDA_DISTRIBUTOR_KEY?.trim()) return undefined;
  const chain = chainDef();
  const transport = http(VAULT_ENV.rpc, { batch: { batchSize: BATCH, wait: 0 }, ...RETRY, onFetchRequest: () => meter.spend() });
  const pub = createPublicClient({ chain, transport, pollingInterval: 1_000 });
  const read = <F extends "nvda" | "usdg" | "idlex" | "router" | "genesis" | "maxPayoutBps">(functionName: F) =>
    pub.readContract({ address: vault, abi: NVDA_VAULT_ABI, functionName });
  return {
    async genesis() {
      return Number(await read("genesis"));
    },
    async budget() {
      const [nvda, bps] = await Promise.all([read("nvda"), read("maxPayoutBps")]);
      const held = await pub.readContract({ address: nvda, abi: ERC20, functionName: "balanceOf", args: [vault] });
      return (held * bps) / 10_000n;
    },
    async distributed(epoch) {
      return pub.readContract({ address: vault, abi: NVDA_VAULT_ABI, functionName: "distributed", args: [BigInt(epoch)] });
    },
    async distribute(epoch, holders, amounts) {
      const wallet = createWalletClient({ chain, transport, account: distributorAccount("NVDA_DISTRIBUTOR_KEY") });
      const args = [BigInt(epoch), holders as Address[], amounts] as const;
      const { request } = await pub
        .simulateContract({ account: wallet.account, address: vault, abi: NVDA_VAULT_ABI, functionName: "distribute", args })
        .catch((e: Error & { shortMessage?: string }) => {
          throw new Error(`NVDA distribute from ${wallet.account.address}: ${e.shortMessage ?? e.message}`);
        });
      const hash = await wallet.writeContract(request);
      const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
      if (receipt.status !== "success") throw new Error(`NVDA distribute reverted: ${hash}`);
      return hash;
    },
    async excluded() {
      const [nvda, usdg, idlex, router] = await Promise.all([read("nvda"), read("usdg"), read("idlex"), read("router")]);
      return [vault, nvda, usdg, idlex, router].map((a) => a.toLowerCase());
    },
  };
}
