import { NextResponse, type NextRequest } from "next/server";
import { SLUG } from "@/lib/hub";
import { allow, clientIp } from "@/lib/rate";
import { MAX_REMIX_BODY } from "@/lib/remix";
import { readProof } from "@/server/agent/proof";
import { decide, queue, submit, type RemixDeps } from "@/server/hub/remix";
import { hubStores } from "@/server/hub/store";

/**
 * POST /api/hub/remix — the remix queue (update 28).
 * submit: anyone sends a post made with a Hub's kit (the six checks run here again; a figure needs its transaction).
 * queue / decide: the Hub's owner, with the owner key, sees what waits and approves, rejects or takes down.
 * Limits: the body size, sends per address per hour, and per Hub a full queue and a daily total.
 */
export const maxDuration = 20;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_REMIX_BODY) return json({ error: "Too large: the image is resized in the browser before it is sent." }, 413);
  let b: { action?: string; slug?: string; key?: string; id?: string; decision?: string; remix?: unknown };
  try { b = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const slug = String(b.slug ?? "").toLowerCase();
  if (!SLUG.test(slug)) return json({ error: "No Hub with that name." }, 404);
  const ip = clientIp(req.headers);
  const action = b.action;
  if (action === "submit") {
    if (!allow(`remix:${ip}`, 20, 3_600_000) || !allow(`remix:${slug}:${ip}`, 6, 3_600_000)) return json({ error: "You have sent a lot in the last hour. Wait a little." }, 429);
  } else if (action === "queue" || action === "decide") {
    if (!allow(`remix-owner:${ip}`, 300, 3_600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  } else return json({ error: "action: submit, queue or decide" }, 400);
  const stores = hubStores();
  if (!stores) return json({ error: "Hubs are not switched on here yet." }, 503);
  const d: RemixDeps = { ...stores, events: async (tx) => (await readProof(tx)).proof.events };
  try {
    const r = action === "submit" ? await submit(slug, b.remix, d)
      : action === "queue" ? await queue(slug, String(b.key ?? ""), d)
      : await decide(slug, String(b.key ?? ""), String(b.id ?? ""), b.decision, d);
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}
