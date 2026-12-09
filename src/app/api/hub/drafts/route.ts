import { NextResponse, type NextRequest } from "next/server";
import { SHIP_ID } from "@/lib/build-record";
import { SLUG } from "@/lib/hub";
import { allow, clientIp } from "@/lib/rate";
import { decideDraft, draftShip, listDrafts } from "@/server/hub/record";
import { recordDeps } from "@/server/hub/record-deps";

/**
 * POST /api/hub/drafts — Autopilot drafts (update 30), for the Hub's owner only (the owner key).
 * list: the drafts, newest first (GPU jobs still running are read, a few per call). make: a draft from a ship on the
 * record. done / delete: mark a draft posted, or drop it. Lumeo never posts anywhere by itself.
 */
export const maxDuration = 25;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 4000) return json({ error: "Too large." }, 413);
  let b: { action?: string; slug?: string; key?: string; id?: string; ship?: string };
  try { b = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const slug = String(b.slug ?? "").toLowerCase();
  if (!SLUG.test(slug)) return json({ error: "No Hub with that name." }, 404);
  if (!allow(`drafts:${clientIp(req.headers)}`, 240, 3_600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  const d = recordDeps();
  if (!d) return json({ error: "Hubs are not switched on here yet." }, 503);
  const key = String(b.key ?? "");
  try {
    const r = b.action === "list" ? await listDrafts(slug, key, d)
      : b.action === "make" ? (SHIP_ID.test(String(b.ship ?? "")) ? await draftShip(slug, key, String(b.ship), d) : { ok: false as const, status: 400, error: "ship: a ship id" })
      : b.action === "done" || b.action === "delete" ? await decideDraft(slug, key, String(b.id ?? ""), b.action, d)
      : { ok: false as const, status: 400, error: "action: list, make, done or delete" };
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}
