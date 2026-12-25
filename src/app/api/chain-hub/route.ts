import { NextResponse, type NextRequest } from "next/server";
import { isTokenizedAsset } from "@/lib/chain-hub";
import { untilNextRun } from "@/lib/cron";
import { MAX_BODY } from "@/lib/hub";
import { allow, clientIp } from "@/lib/rate";
import { sameOrigin, withSession } from "@/server/account/http";
import { alarm, claim, takedown, update } from "@/server/chain-hub/service";
import { rpcBatch } from "@/server/chain-hub/rpc";
import { chainStore } from "@/server/chain-hub/store";
import { telegram } from "@/server/telegram/alarm";

/**
 * GET /api/chain-hub — the directory: listed Robinhood Chain projects, deepest pool first.
 * POST /api/chain-hub — claim a page (domain, X post, wallet or GitHub repo), edit it with its owner key, switch its Brand
 * alarm, or take it down (docs/chain-hub-plan.md). Rate-limited per address; the wallet proof reads the signed-in wallet from the session.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200, cache = "no-store") => NextResponse.json(body, { status, headers: { "cache-control": cache } });
const OFF = "The Robinhood Chain Hub is not switched on here yet.";

export async function GET() {
  const store = chainStore();
  if (!store) return json({ error: OFF }, 503);
  try {
    return json({ projects: (await store.listed(300)).filter((p) => !isTokenizedAsset(p.name, { website: null, x: null })) }, 200, `public, max-age=60, s-maxage=${untilNextRun()}`);
  } catch {
    return json({ error: "Storage is not reachable right now." }, 503);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Send this from lumeo.technology." }, 403);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "Too large: use an SVG logo or a smaller PNG." }, 413);
  let b: { action?: string; token?: string; key?: string; method?: string; post?: string; repo?: string; content?: unknown; reason?: string; contact?: string; off?: unknown };
  try { b = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const action = b.action;
  if (action !== "claim" && action !== "update" && action !== "takedown" && action !== "alarm") return json({ error: "action: claim, update, alarm or takedown" }, 400);
  if (!allow(`chain-hub:${action}:${clientIp(req.headers)}`, action === "update" || action === "alarm" ? 60 : 12, 3_600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  const store = chainStore();
  if (!store) return json({ error: OFF }, 503);
  const token = String(b.token ?? "").toLowerCase();
  const key = String(b.key ?? "");
  try {
    const wallet = b.method === "wallet" ? (await withSession(req))?.session?.wallet ?? null : null;
    const deps = { store, rpc: rpcBatch, fetch, wallet };
    const r = action === "claim" ? await claim({ token, key, method: String(b.method ?? ""), post: b.post, repo: b.repo }, deps)
      : action === "update" ? await update({ token, key, content: b.content }, deps)
      : action === "alarm" ? await alarm({ token, key, off: b.off === true }, { store, telegram: telegram() })
      : await takedown({ token, key, method: b.method, post: b.post, repo: b.repo, reason: b.reason, contact: b.contact }, { ...deps, newId: () => crypto.randomUUID() });
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: "Storage or the chain is not reachable right now. Try again in a minute." }, 503);
  }
}
