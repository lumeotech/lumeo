import { decodeFunctionResult, encodeAbiParameters, encodeFunctionData, isAddressEqual, isHash, parseAbi, parseAbiParameters, zeroAddress, type Address, type Hex } from "viem";
import { AGENT_CHAIN } from "./agent.ts";
import { decodeTransfer, type RpcLog } from "./chart.ts";
import { call } from "./chain-read.ts";
import { LUMEO_TOKEN } from "./holders.ts";

// Robinhood Chain v4 pool 0x958e79bb1cd5c076adbb378a866f4a2f6b5b94be1a9e290d9a7b270a74e02d04.
// Pons uses a hook, so the SDK's standard hookless routes cannot quote this last swap.
const pool = [zeroAddress, LUMEO_TOKEN, 0, 200, "0xb496109611aafb4f4b3792fff19f7bc80e5d65cc"] as const;
const quoter = "0x8dc178efb8111bb0973dd9d722ebeff267c98f94";
const router = "0x8876789976decbfcbbbe364623c63652db8c0904";
const quoteAbi = parseAbi(["function quoteExactOutputSingle(((address,address,uint24,int24,address),bool,uint128,bytes)) returns (uint256,uint256)"]);
const routerAbi = parseAbi(["function execute(bytes commands, bytes[] inputs) payable"]);
const take = parseAbiParameters("address,address,uint256");

export type LumeoQuote = { tokens: bigint; eth: bigint; maxEth: bigint };

export async function quoteLumeo(tokens: bigint, signal?: AbortSignal): Promise<LumeoQuote> {
  if (tokens <= 0n || tokens >= 1n << 128n) throw new Error("Invalid $LUMEO amount.");
  const data = encodeFunctionData({ abi: quoteAbi, args: [[pool, true, tokens, "0x"]] });
  const result = await call<Hex>("eth_call", [{ to: quoter, data }, "latest"], signal, 1);
  const [eth] = decodeFunctionResult({ abi: quoteAbi, data: result });
  const maxEth = (eth * 101n + 99n) / 100n;
  if (!eth || maxEth >= 1n << 128n) throw new Error("No usable $LUMEO quote.");
  return { tokens, eth, maxEth };
}

/** The same swap runs directly or in a Spice Flow batch. The executor never keeps the tokens or unspent ETH. */
export function lumeoCall(quote: LumeoQuote, wallet: Address, amount: bigint, ctx: { chainId: number; beneficiary?: Address; destinationToken: Address }) {
  if (ctx.chainId !== AGENT_CHAIN.id || !isAddressEqual(ctx.destinationToken, zeroAddress) ||
      !ctx.beneficiary || !isAddressEqual(ctx.beneficiary, wallet) || amount !== quote.maxEth) {
    throw new Error("Check the receiving wallet and ETH amount again.");
  }

  // SWAP_EXACT_OUT_SINGLE, SETTLE_ALL (capped ETH), TAKE (all $LUMEO).
  const swap = encodeAbiParameters(parseAbiParameters("((address,address,uint24,int24,address),bool,uint128,uint128,uint256,bytes)"),
    [[pool, true, quote.tokens, amount, 0n, "0x"]]);
  const settle = encodeAbiParameters(parseAbiParameters("address,uint256"), [zeroAddress, amount]);
  const receive = encodeAbiParameters(take, [LUMEO_TOKEN, wallet, 0n]);
  const v4 = encodeAbiParameters(parseAbiParameters("bytes,bytes[]"), ["0x080c0e", [swap, settle, receive]]);
  // V4_SWAP followed by SWEEP of the unused part of msg.value to the same wallet.
  const refund = encodeAbiParameters(take, [zeroAddress, wallet, 0n]);
  return { to: router, value: amount, data: encodeFunctionData({ abi: routerAbi, args: ["0x1004", [v4, refund]] }) } as const;
}

/** A source transfer or approval alone cannot complete a purchase. */
export async function checkDelivery(hash: string, wallet: Address, tokens: bigint) {
  if (!isHash(hash)) throw new Error("The Robinhood Chain receipt is not available yet.");
  type Receipt = { status: string; transactionHash: Hex; logs: (RpcLog & { address: string })[] };
  const receipt = await call<Receipt | null>("eth_getTransactionReceipt", [hash], undefined, 1);
  if (receipt?.status !== "0x1" || receipt.transactionHash.toLowerCase() !== hash.toLowerCase() ||
      !receipt.logs.some((log) => {
        if (log.address.toLowerCase() !== LUMEO_TOKEN) return false;
        const transfer = decodeTransfer(log);
        return transfer?.to === wallet.toLowerCase() && transfer.value === tokens;
      })) throw new Error("Could not confirm the $LUMEO transfer to your wallet yet.");
}
