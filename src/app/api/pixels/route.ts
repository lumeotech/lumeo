import { json } from "@/server/account/http";
import { pixelStore } from "@/server/pixels/store";

/** GET /api/pixels — the queue: jobs waiting, holders' browsers drawing in the last 3 minutes, jobs done today. */
export async function GET() {
  const store = pixelStore();
  if (!store) return json({ error: "Pixel share is not switched on here yet." }, 503);
  try { return json(await store.status()); } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
