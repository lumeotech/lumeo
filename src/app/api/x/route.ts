import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { apiOf, ctx, isOwner, json, notFound, opener } from "@/server/x/owner";
import { runXTick } from "@/server/x/runner";
import { change, connect, disconnect, isFail, queue, setGap, view } from "@/server/x/service";

/**
 * The owner's X scheduler (src/app/x). Owner only (src/server/x/owner.ts): 404 for anyone else.
 *   GET  /api/x                                   account (no tokens), queue, gap, suggested slot
 *   POST /api/x {action: "connect"}               → {url} to send the owner to X
 *   POST /api/x {action: "disconnect"}            revoke at X and delete the tokens
 *   POST /api/x {action: "queue", idem, runAt, posts, now?}   now: also runs one tick at once instead of waiting for cron
 *   POST /api/x {action: "edit" | "cancel" | "retry", id, runAt?, posts?}
 *   POST /api/x {action: "gap", hours}
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!(await isOwner(req))) return notFound();
  const c = ctx(req);
  if (!c) return json({ error: "The X scheduler needs DATABASE_URL." }, 503);
  return json({ ...(await view(c.store, Date.now())), missing: c.missing });
}

export async function POST(req: NextRequest) {
  if (!(await isOwner(req, true))) return notFound();
  const c = ctx(req);
  if (!c) return json({ error: "The X scheduler needs DATABASE_URL." }, 503);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const now = Date.now();
  const out = await (async () => {
    switch (body.action) {
      case "connect":
      case "disconnect":
        if (!c.cfg) return { error: `Set these Worker secrets first: ${c.missing.join(", ")}`, status: 503 };
        try {
          return body.action === "connect" ? await connect(c.store, c.cfg, now) : await disconnect(c.store, apiOf(c.cfg), opener(c.cfg));
        } catch (e) {
          return { error: (e as Error).message, status: 502 };
        }
      case "queue": {
        const item = await queue(c.store, body, now, randomUUID());
        if (isFail(item) || body.now !== true || !c.cfg) return item;
        return { item, tick: await runXTick({ store: c.store, api: apiOf(c.cfg), tokenKey: c.cfg.tokenKey }) };
      }
      case "edit": case "cancel": case "retry": return change(c.store, body, now);
      case "gap": return setGap(c.store, body.hours);
      default: return { error: "action: connect, disconnect, queue, edit, cancel, retry or gap", status: 400 };
    }
  })();
  return isFail(out) ? json({ error: out.error }, out.status) : json(out);
}
