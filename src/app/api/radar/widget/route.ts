import { NextResponse } from "next/server";
import { untilNextRun } from "@/lib/cron";
import { cardOf } from "@/lib/radar-card";
import { handleOf, type Launch } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar/widget?handle=<x account> — the radar's call on the newest launch that lists this X account, for the
 * browser extension (extension/). Public and read-only; only the handle is asked, nothing is kept. `found: false` when
 * the radar has no launch for it: the extension then says "not checked yet" and nothing else.
 */
export const maxDuration = 10;
const head = () => ({ "access-control-allow-origin": "*", "cache-control": `public, max-age=60, s-maxage=${untilNextRun()}` });

export async function GET(req: Request) {
  const handle = handleOf(`@${(new URL(req.url).searchParams.get("handle") ?? "").trim().replace(/^@/, "")}`);
  if (!handle) return NextResponse.json({ error: "Give an X account: ?handle=name" }, { status: 400, headers: head() });
  const store = radarStore();
  if (!store) return NextResponse.json({ error: "The radar is not running here." }, { status: 503, headers: head() });
  try {
    const launch = await store.byHandle(handle), twin = launch?.verdict?.twin;
    const twins = new Map<string, Launch>((twin ? await store.byTokens([twin]) : []).map((l) => [l.token, l]));
    return NextResponse.json(cardOf(handle, launch, twins), { headers: head() });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers: head() });
  }
}
