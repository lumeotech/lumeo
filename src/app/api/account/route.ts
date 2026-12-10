import type { NextRequest } from "next/server";
import { cleanData, MAX_ACCOUNT_DATA } from "@/lib/account";
import { json, sameOrigin, withSession, OFF } from "@/server/account/http";

/**
 * GET /api/account — the signed-in account's kits, templates, recent exports and Hub links.
 * PUT /api/account — replaces them with this device's (checked piece by piece, at most about 4.5 MB).
 */
const NO_LOGO = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };

export async function GET(req: NextRequest) {
  try {
    const s = await withSession(req);
    if (!s) return json({ error: OFF }, 503);
    if (!s.session) return json({ error: "Sign in first." }, 401);
    const row = await s.store.data(s.session.accountId);
    return json({ wallet: s.session.wallet, data: cleanData(row?.data, NO_LOGO), updatedAt: row?.updatedAt ?? null });
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}

export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Save from lumeo.technology." }, 403);
  const raw = await req.text();
  if (raw.length > MAX_ACCOUNT_DATA) return json({ error: "Too large to keep in an account: remove some kits or use smaller logos." }, 413);
  let body: { data?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  try {
    const s = await withSession(req);
    if (!s) return json({ error: OFF }, 503);
    if (!s.session) return json({ error: "Sign in first." }, 401);
    const now = Date.now();
    await s.store.putData(s.session.accountId, cleanData(body.data, NO_LOGO), now);
    return json({ ok: true, updatedAt: now });
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}
