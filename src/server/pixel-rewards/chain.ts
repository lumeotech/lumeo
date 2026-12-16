import "server-only";
import { createPublicClient, createWalletClient, encodeFunctionData, http, parseAbi, type Address } from "viem";
import { chainDef, distributorAccount, VAULT_ENV } from "@/server/vault/chain";
import type { RewardChain } from "./run.ts";

/**
 * PixelRewards on Robinhood Chain. Both values are Worker secrets, never vars: the repo is public and nothing
 * economic is shown (owner, 2026-12-16).
 *   PIXEL_REWARDS  the contract. Without it the job and the claim box are off.
 *   PIXEL_TEAM     the whitelisted team wallets, comma separated; each is checked against the contract every hour.
 * The transactions are sent by DISTRIBUTOR_KEY, the wallet holding DISTRIBUTOR_ROLE.
 */
export const pixelRewardsAddress = () => {
  const a = process.env.PIXEL_REWARDS?.trim();
  return a && /^0x[0-9a-fA-F]{40}$/.test(a) ? (a as Address) : null;
};
const teamList = () => (process.env.PIXEL_TEAM ?? "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => /^0x[0-9a-f]{40}$/.test(a)) as Address[];

const ABI = parseAbi([
  "function genesis() view returns (uint256)",
  "function lumeo() view returns (address)",
  "function credited(uint64) view returns (bool)",
  "function whitelisted(address) view returns (bool)",
  "function available() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function rulesAt(uint64) view returns ((uint256 minReward, uint256 maxReward, uint256 hourlyCap, uint256 minHolding))",
  "function credit(uint64 round, bytes32 seed, address[] wallets, uint256[] amounts, uint256[] jobs)",
  "function claim(address to) returns (uint256)",
]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)"]);

const client = () => createPublicClient({ chain: chainDef(), transport: http(VAULT_ENV.rpc, { batch: { batchSize: 50, wait: 0 }, retryCount: 2, retryDelay: 300, timeout: 15_000 }) });

export function rewardChain(): RewardChain | null {
  const address = pixelRewardsAddress();
  if (!address) return null;
  const pub = client(), read = <T,>(functionName: string, args: unknown[] = []) => pub.readContract({ address, abi: ABI, functionName: functionName as never, args: args as never }) as Promise<T>;
  let token: Promise<Address> | null = null;
  return {
    genesis: async () => Number(await read<bigint>("genesis")),
    credited: (r) => read<boolean>("credited", [BigInt(r)]),
    rules: (r) => read("rulesAt", [BigInt(r)]),
    async team() {
      const all = teamList(), on = await Promise.all(all.map((w) => read<boolean>("whitelisted", [w])));
      return all.filter((_, i) => on[i]);
    },
    async balances(wallets) {
      const lumeo = await (token ??= read<Address>("lumeo"));
      const b = await Promise.all(wallets.map((w) => pub.readContract({ address: lumeo, abi: ERC20, functionName: "balanceOf", args: [w as Address] })));
      return new Map(wallets.map((w, i) => [w, b[i]]));
    },
    available: () => read<bigint>("available"),
    async credit(round, plan) {
      const wallet = createWalletClient({ chain: chainDef(), transport: http(VAULT_ENV.rpc), account: distributorAccount() });
      const { request } = await pub.simulateContract({ account: wallet.account, address, abi: ABI, functionName: "credit", args: [BigInt(round), plan.seed, plan.wallets, plan.amounts, plan.jobs] })
        .catch((e: Error & { shortMessage?: string }) => { throw new Error(`credit ${round} from ${wallet.account.address}: ${e.shortMessage ?? e.message}`); });
      const hash = await wallet.writeContract(request);
      const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
      if (receipt.status !== "success") throw new Error(`credit ${round} reverted: ${hash}`);
      return hash;
    },
  };
}

/** A wallet's unclaimed $LUMEO from Pixel share (wei), or null while rewards are off. */
export async function rewardOf(wallet: string): Promise<bigint | null> {
  const address = pixelRewardsAddress();
  return address ? client().readContract({ address, abi: ABI, functionName: "balanceOf", args: [wallet as Address] }) : null;
}

/** The claim transaction for the wallet's own browser wallet to send: everything it holds, to itself. */
export const claimTx = (wallet: string) => ({ to: pixelRewardsAddress()!, data: encodeFunctionData({ abi: ABI, functionName: "claim", args: [wallet as Address] }), chainId: VAULT_ENV.chainId });
