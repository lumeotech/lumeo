import "server-only";

/** One JSON-RPC batch to Robinhood Chain; a call that errors comes back as null (the others still count). dRPC, last, takes 3 calls a batch. */
const RPCS = [process.env.CHAIN_RPC_URL, process.env.AGENT_RPC_URL, "https://robinhood.daybreak-rpc.network", "https://robinhood.drpc.org"].filter((u, i, all): u is string => !!u && u.startsWith("https://") && all.indexOf(u) === i);

export async function rpcBatch(calls: { method: string; params: unknown[] }[]): Promise<unknown[]> {
  if (!calls.length) return [];
  const body = JSON.stringify(calls.map((c, i) => ({ jsonrpc: "2.0", id: i, method: c.method, params: c.params })));
  let last: unknown = null;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) { last = r.status; continue; }
      const j = (await r.json()) as { id: number; result?: unknown; error?: unknown }[] | { id: number; result?: unknown; error?: unknown };
      const out: unknown[] = new Array(calls.length).fill(null);
      for (const x of Array.isArray(j) ? j : [j]) if (typeof x.id === "number" && x.id < out.length && !x.error) out[x.id] = x.result ?? null;
      return out;
    } catch (e) { last = e; }
  }
  throw new Error(`chain not reachable (${String(last).slice(0, 60)})`);
}
