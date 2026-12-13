import { NextResponse, type NextRequest } from "next/server";
import { AskError } from "@/lib/brand-check";
import { allow, clientIp } from "@/lib/rate";
import { checkBrand } from "@/server/chain-hub/brand-check";
import { chainStore } from "@/server/chain-hub/store";

/**
 * GET /api/brand-check?q=<X account, website, post, contract or ticker> — whose brand it is, with the evidence
 * (src/lib/brand-check.ts). Open to other sites and bots: no key, 60 an hour per address.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });

export async function GET(req: NextRequest) {
  if (!allow(`brand-check:${clientIp(req.headers)}`, 60, 3_600_000)) return json({ error: "That is 60 checks in an hour from this address. Try again later." }, 429);
  try {
    return json(await checkBrand(req.nextUrl.searchParams.get("q") ?? "", { store: chainStore(), fetch }));
  } catch (e) {
    if (e instanceof AskError) return json({ error: e.message }, e.status);
    console.error(`[brand-check] ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "The check is not reachable right now. Try again in a minute." }, 503);
  }
}
