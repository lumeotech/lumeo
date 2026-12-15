import type { NextRequest } from "next/server";
import { MAX_OUTPUT } from "@/lib/pixels";
import { json, sameOrigin, withSession } from "@/server/account/http";
import { pixelDeps } from "@/server/pixels/deps";
import { finish } from "@/server/pixels/service";

/** POST /api/pixels/done?id=…&thumb=… with the drawn file as the body (JPEG or MP4). */
export const maxDuration = 30;
const TYPES = new Set(["image/jpeg", "video/mp4", "video/webm"]);

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Share from lumeo.technology." }, 403);
  const d = pixelDeps();
  if (!d) return json({ error: "Pixel share is not switched on here yet." }, 503);
  const type = req.headers.get("content-type") ?? "", size = Number(req.headers.get("content-length") ?? 0);
  if (!TYPES.has(type)) return json({ error: "Send a JPEG, MP4 or WebM." }, 415);
  if (!size || size > MAX_OUTPUT) return json({ error: "That file is too large." }, 413);
  try {
    const wallet = (await withSession(req).catch(() => null))?.session?.wallet;
    if (!wallet) return json({ error: "Sign in first." }, 401);
    const id = req.nextUrl.searchParams.get("id") ?? "", thumb = req.nextUrl.searchParams.get("thumb");
    const file = new Blob([await req.arrayBuffer()], { type });
    const r = await finish(wallet, id, thumb, file, d);
    return r.ok ? json(r) : json({ error: r.error }, r.status);
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
