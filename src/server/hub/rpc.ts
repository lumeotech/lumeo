import "server-only";

/** One batched JSON-RPC call to Robinhood Chain, trying the configured RPC first, then the public ones. */
const RPCS = [process.env.AGENT_RPC_URL, process.env.CHAIN_RPC_URL, "https://rpc.mainnet.chain.robinhood.com", "https://robinhood.drpc.org"].filter((u): u is string => !!u && u.startsWith("https://"));

export async function chainBatch(calls: { method: string; params: unknown[] }[]): Promise<unknown[]> {
  if (!calls.length) return [];
  const body = JSON.stringify(calls.map((c, i) => ({ jsonrpc: "2.0", id: i, method: c.method, params: c.params })));
  let last: unknown = null;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(6000) });
      if (!r.ok) { last = r.status; continue; }
      const j = (await r.json()) as { id: number; result?: unknown; error?: unknown }[] | { id: number; result?: unknown; error?: unknown };
      const list = Array.isArray(j) ? j : [j];
      if (list.some((x) => x.error)) { last = "rpc error"; continue; }
      const out: unknown[] = new Array(calls.length).fill(null);
      for (const x of list) if (typeof x.id === "number" && x.id < out.length) out[x.id] = x.result ?? null;
      return out;
    } catch (e) { last = e; }
  }
  throw new Error(`chain not reachable (${String(last).slice(0, 60)})`);
}
