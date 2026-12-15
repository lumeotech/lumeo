import type { NextRequest } from "next/server";
import { AskError } from "@/lib/brand-check";
import { allow, clientIp } from "@/lib/rate";
import type { WatchRow } from "@/lib/watch";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { checkBrand } from "@/server/chain-hub/brand-check";
import { chainStore } from "@/server/chain-hub/store";
import { isAdmin } from "@/server/community/service";
import { pointStore } from "@/server/points/store";
import { decide, report, type WatchDeps } from "@/server/watch/service";
import { watchStore } from "@/server/watch/store";

/**
 * GET /api/watch — copycats holders caught, the signed-in wallet's own reports, and for the owner the open ones.
 * POST /api/watch {input} — report a post, X account, website or contract (signed in). PATCH {id, status} — the owner.
 */
export const maxDuration = 30;
const OFF = "Brand watch is not switched on here yet.", DOWN = "Storage is not reachable right now. Try again in a minute.";
const walletOf = async (req: NextRequest) => (await withSession(req).catch(() => null))?.session?.wallet ?? null;
/** Others see who reported only as a short address. */
const open = (r: WatchRow) => ({ ...r, wallet: `${r.wallet.slice(0, 6)}…${r.wallet.slice(-4)}` });
function deps(): WatchDeps | null {
  const store = watchStore(), points = pointStore();
  return store && points && { store, check: (q) => checkBrand(q, { store: chainStore(), fetch }), award: (ref, w, n) => points.add("watch", ref, w, n) };
}

export async function GET(req: NextRequest) {
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    const wallet = await walletOf(req), admin = isAdmin(wallet);
    const [caught, mine, waiting] = await Promise.all([d.store.list("caught", 30), wallet ? d.store.mine(wallet, 20) : [], admin ? d.store.list("open", 50) : []]);
    return json({ caught: caught.map(open), mine, open: waiting, wallet, admin });
  } catch { return json({ error: DOWN }, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Report from lumeo.technology." }, 403);
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  if (!allow(`watch:${clientIp(req.headers)}`, 20, 3_600_000)) return json({ error: "That is 20 reports in an hour from this address. Try again later." }, 429);
  try {
    const wallet = await walletOf(req);
    if (!wallet) return json({ error: "Sign in first, so the catch is credited to your wallet." }, 401);
    const body = (await req.json().catch(() => null)) as { input?: unknown } | null;
    const r = await report(wallet, body?.input, d);
    return r.ok ? json({ ...r, row: r.row && (r.row.wallet === wallet ? r.row : open(r.row)) }) : json({ error: r.error }, r.status);
  } catch (e) {
    if (e instanceof AskError) return json({ error: e.message }, e.status);
    return json({ error: "The check is not reachable right now. Try again in a minute." }, 503);
  }
}

export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const d = deps();
  if (!d) return json({ error: OFF }, 503);
  try {
    if (!isAdmin(await walletOf(req))) return json({ error: "Only the owner marks reports." }, 403);
    const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown } | null;
    const r = await decide(body?.id, body?.status, d);
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch { return json({ error: DOWN }, 503); }
}
