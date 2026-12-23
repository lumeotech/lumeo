import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeAbiParameters, decodeFunctionData, encodeAbiParameters, pad, parseAbi, parseAbiParameters, toHex, zeroAddress } from "viem";
import { AGENT_CHAIN } from "../src/lib/agent.ts";
import { TRANSFER_TOPIC } from "../src/lib/chart.ts";
import { HOLDER_MIN, LUMEO_TOKEN } from "../src/lib/holders.ts";
import { checkDelivery, lumeoCall, quoteLumeo } from "../src/lib/lumeo-swap.ts";

const wallet = "0x1111111111111111111111111111111111111111";
const other = "0x2222222222222222222222222222222222222222";
const ctx = { chainId: AGENT_CHAIN.id, beneficiary: wallet, destinationToken: zeroAddress } as const;
const quote = { tokens: BigInt(HOLDER_MIN) * 10n ** 18n, eth: 7693164321419922n, maxEth: 7770095964634122n };

test("quotes the hooked Robinhood ETH pool for exactly the requested tokens with a 1% cap", async t => {
  const rpc = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body));
    assert.equal(method, "eth_call");
    assert.equal(params[0].to, "0x8dc178efb8111bb0973dd9d722ebeff267c98f94");
    const { args } = decodeFunctionData({ abi: parseAbi(["function quoteExactOutputSingle(((address,address,uint24,int24,address),bool,uint128,bytes))"]), data: params[0].data });
    const [[pool, direction, tokens]] = args;
    assert.equal(pool[1].toLowerCase(), LUMEO_TOKEN);
    assert.equal(pool[4].toLowerCase(), "0xb496109611aafb4f4b3792fff19f7bc80e5d65cc");
    assert.equal(direction, true);
    assert.equal(tokens, quote.tokens);
    return Response.json({ result: encodeAbiParameters(parseAbiParameters("uint256,uint256"), [quote.eth, 100000n]) });
  });
  await assert.rejects(quoteLumeo(0n));
  await assert.rejects(quoteLumeo(1n << 128n));
  assert.deepEqual(await quoteLumeo(quote.tokens), quote);
  assert.equal(rpc.mock.callCount(), 1);
});

test("the router settles at most the ETH cap and sends both tokens and change to the holder", () => {
  const call = lumeoCall(quote, wallet, quote.maxEth, ctx);
  assert.equal(call.to, "0x8876789976decbfcbbbe364623c63652db8c0904");
  assert.equal(call.value, quote.maxEth);
  const { args: [commands, [v4, refund]] } = decodeFunctionData({ abi: parseAbi(["function execute(bytes,bytes[]) payable"]), data: call.data });
  assert.equal(commands, "0x1004");
  const [actions, [swap, settle, receive]] = decodeAbiParameters(parseAbiParameters("bytes,bytes[]"), v4);
  assert.equal(actions, "0x080c0e");
  const [[pool, direction, amount, cap]] = decodeAbiParameters(parseAbiParameters("((address,address,uint24,int24,address),bool,uint128,uint128,uint256,bytes)"), swap);
  assert.deepEqual([pool[0], pool[1].toLowerCase(), pool[2], pool[3], pool[4].toLowerCase()],
    [zeroAddress, LUMEO_TOKEN, 0, 200, "0xb496109611aafb4f4b3792fff19f7bc80e5d65cc"]);
  assert.deepEqual([direction, amount, cap], [true, quote.tokens, quote.maxEth]);
  assert.deepEqual(decodeAbiParameters(parseAbiParameters("address,uint256"), settle), [zeroAddress, quote.maxEth]);
  const transfer = parseAbiParameters("address,address,uint256");
  const [token, to, delta] = decodeAbiParameters(transfer, receive);
  assert.deepEqual([token.toLowerCase(), to, delta], [LUMEO_TOKEN, wallet, 0n]);
  assert.deepEqual(decodeAbiParameters(transfer, refund), [zeroAddress, wallet, 0n]);
});

test("a changed wallet, chain, asset or ETH principal invalidates the purchase", () => {
  for (const change of [{ beneficiary: other }, { beneficiary: undefined }, { chainId: 8453 }, { destinationToken: other }] as const) {
    assert.throws(() => lumeoCall(quote, wallet, quote.maxEth, { ...ctx, ...change }));
  }
  for (const amount of [quote.maxEth - 1n, quote.maxEth + 1n]) assert.throws(() => lumeoCall(quote, wallet, amount, ctx));
});

test("only a confirmed $LUMEO transfer of the right amount to the signed-in wallet completes the purchase", async t => {
  const hash = toHex(1, { size: 32 });
  const log = { blockNumber: "0x1", address: LUMEO_TOKEN, topics: [TRANSFER_TOPIC, pad(other), pad(wallet)], data: toHex(quote.tokens, { size: 32 }) };
  const receipt = { status: "0x1", transactionHash: hash, logs: [log] };
  let result: unknown = null;
  t.mock.method(globalThis, "fetch", async () => Response.json({ result }));
  for (result of [null, { ...receipt, logs: [] }, { ...receipt, status: "0x0" }, { ...receipt, transactionHash: toHex(2, { size: 32 }) },
    { ...receipt, logs: [{ ...log, removed: true }] }, { ...receipt, logs: [{ ...log, address: other }] }]) {
    await assert.rejects(checkDelivery(hash, wallet, quote.tokens));
  }
  result = receipt;
  await assert.rejects(checkDelivery("action-id", wallet, quote.tokens));
  await assert.rejects(checkDelivery(hash, other, quote.tokens));
  await assert.rejects(checkDelivery(hash, wallet, quote.tokens + 1n));
  await checkDelivery(hash, wallet, quote.tokens);
});
