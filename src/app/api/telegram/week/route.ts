import { json } from "@/server/account/http";
import { reportTime } from "@/lib/guard";
import { chainStore } from "@/server/chain-hub/store";
import { pixelStore } from "@/server/pixels/store";
import { pointStore } from "@/server/points/store";
import { telegram } from "@/server/telegram/alarm";
import { sendWeek } from "@/server/telegram/guard";
import { radarStore } from "@/server/radar/store";

/** POST /api/telegram/week with "Authorization: Bearer <CRON_SECRET>": on Mondays, each group with Brand alarm on gets its week. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Forbidden" }, 401);
  const now = new Date(), bot = telegram(), store = chainStore();
  if (!reportTime(now) && new URL(req.url).searchParams.get("now") !== "1") return json({ skipped: "not Monday" });
  if (!bot || !store) return json({ skipped: "off" });
  try {
    return json({ sent: await sendWeek({ store, bot, drawn: async (s) => (await pixelStore()?.doneSince(s)) ?? 0, top: async (s) => (await pointStore()?.board(3, s)) ?? [], radar: async (s) => (await radarStore()?.counts(s)) ?? null }, now) });
  } catch { return json({ error: "storage" }, 503); }
}
