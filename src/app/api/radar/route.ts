import { NextResponse } from "next/server";
import { untilNextRun } from "@/lib/cron";
import { projectPath } from "@/lib/chain-hub";
import { CALL_LABEL, mostCopied, type Call, type Checked } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

/**
 * GET /api/radar — the copycat radar's verdicts as JSON, public and read-only, for other bots and sites.
 *   ?q=<contract|name|ticker>  one launch by contract, or launches using a name or ticker
 *   ?call=official|lifted|copycat|unclear  (comma-separated) only these verdicts; default all
 *   ?limit=1..100  default 50
 *   ?top=1..30  instead: the brands most copied in that many days (copycats of their name, borrowed X pictures)
 */
export const maxDuration = 10;
const CALLS = Object.keys(CALL_LABEL) as Call[];
const head = () => ({ "access-control-allow-origin": "*", "cache-control": `public, max-age=60, s-maxage=${untilNextRun()}` });

const view = (l: Checked) => ({
  token: l.token, name: l.name, symbol: l.symbol, launchedAt: l.at, x: l.x, site: l.site,
  call: l.verdict!.call, label: CALL_LABEL[l.verdict!.call], text: l.verdict!.text, checkedAt: l.checkedAt,
  hubPage: l.verdict!.call === "official" ? `https://lumeo.technology${projectPath(l.token)}` : null,
});

export async function GET(req: Request) {
  const u = new URL(req.url), q = (u.searchParams.get("q") ?? "").trim().slice(0, 60);
  const calls = (u.searchParams.get("call") ?? "").split(",").map((c) => c.trim()).filter((c): c is Call => CALLS.includes(c as Call));
  const limit = Math.min(100, Math.max(1, Number(u.searchParams.get("limit")) || 50));
  const store = radarStore();
  if (!store) return NextResponse.json({ error: "The radar is not running here." }, { status: 503, headers: head() });
  try {
    const days = Math.min(30, Math.max(0, Math.floor(Number(u.searchParams.get("top")) || 0)));
    if (days) {
      const top = mostCopied(await store.recent(1000, ["copycat", "lifted"]), new Date(Date.now() - days * 86_400_000).toISOString(), 10);
      return NextResponse.json({ days, top: top.map((c) => ({ ...c, hubPage: c.token ? `https://lumeo.technology${projectPath(c.token)}` : null })), about: "https://lumeo.technology/radar" }, { headers: head() });
    }
    const rows = q ? (await store.find(q, limit)).filter((l) => !calls.length || calls.includes(l.verdict!.call)) : await store.recent(limit, calls.length ? calls : undefined);
    return NextResponse.json({ launches: rows.map(view), about: "https://lumeo.technology/radar" }, { headers: head() });
  } catch {
    return NextResponse.json({ error: "Storage is not reachable right now." }, { status: 503, headers: head() });
  }
}
