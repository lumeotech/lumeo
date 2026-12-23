// Core 0.10.4 includes provider-specific fallback URLs even with runtime overrides.
// Replace those literals at build time, before they reach browser bundles or source maps.
const { getChainMeta } = require("@spicenet-io/spiceflow-core");

module.exports = function publicRpc(source) {
  for (const [chain, url] of Object.entries({
    1: "https://eth.drpc.org",
    4114: "https://rpc.mainnet.citrea.xyz",
    8453: "https://mainnet.base.org",
    42161: "https://arb1.arbitrum.io/rpc",
  })) {
    source = source.replaceAll(getChainMeta(Number(chain)).rpcUrl, url);
  }
  if (/\.alchemy\.com\/v2\/[\w-]+/.test(source)) throw new Error("Unexpected RPC credential in Spice Flow");
  return source;
};
