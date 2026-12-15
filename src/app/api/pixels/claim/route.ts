import type { NextRequest } from "next/server";
import { allow } from "@/lib/rate";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { pixelDeps } from "@/server/pixels/deps";
import { claim } from "@/server/pixels/service";

/** POST /api/pixels/claim — the next job for the signed-in holder's browser to draw, or {job: null}. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Share from lumeo.technology." }, 403);
  const d = pixelDeps();
  if (!d) return json({ error: "Pixel share is not switched on here yet." }, 503);
  try {
    const wallet = (await withSession(req).catch(() => null))?.session?.wallet;
    if (!wallet) return json({ error: "Sign in first." }, 401);
    if (!allow(`pixels:${wallet}`, 40, 60_000)) return json({ job: null });
    const r = await claim(wallet, d);
    return r.ok ? json({ job: r.job, ...(r.job ? {} : await d.store.status()) }) : json({ error: r.error }, r.status);
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
