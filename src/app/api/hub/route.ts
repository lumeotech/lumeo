import { NextResponse, type NextRequest } from "next/server";
import { MAX_BODY } from "@/lib/hub";
import { allow, clientIp } from "@/lib/rate";
import { readProof } from "@/server/agent/proof";
import { publish, remove, update, type Deps } from "@/server/hub/service";
import { hubDb } from "@/server/hub/store";

/**
 * POST /api/hub — publish, edit or take down a Hub (update 27). Publishing reads the owner record on the project's
 * domain; editing needs the owner key (its SHA-256 is compared, nothing heavier); new posts are checked against the
 * chain. Rate-limited per address. Without DATABASE_URL Hubs are off (503).
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "Too large: use an SVG logo or a smaller PNG." }, 413);
  let body: { action?: string; slug?: string; domain?: string; key?: string; content?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const action = body.action;
  if (action !== "publish" && action !== "update" && action !== "remove") return json({ error: "action: publish, update or remove" }, 400);
  if (!allow(`hub:${action}:${ip}`, action === "publish" ? 12 : 60, 3_600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  const store = hubDb();
  if (!store) return json({ error: "Hubs are not switched on here yet." }, 503);
  const deps: Deps = { store, fetch, events: async (tx) => (await readProof(tx)).proof.events };
  const slug = String(body.slug ?? "").toLowerCase();
  const key = String(body.key ?? "");
  try {
    const r = action === "publish" ? await publish({ slug, domain: String(body.domain ?? ""), key, content: body.content }, deps)
      : action === "update" ? await update({ slug, key, content: body.content }, deps)
      : await remove({ slug, key }, deps);
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}
