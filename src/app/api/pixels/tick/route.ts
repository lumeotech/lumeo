import { json } from "@/server/account/http";
import { pixelDeps } from "@/server/pixels/deps";
import { tick } from "@/server/pixels/service";

/** POST /api/pixels/tick with "Authorization: Bearer <CRON_SECRET>": gives up jobs nobody drew in time and tells their chat. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Forbidden" }, 401);
  const d = pixelDeps();
  if (!d) return json({ skipped: "off" });
  try { return json({ expired: await tick(d) }); } catch { return json({ error: "storage" }, 503); }
}
