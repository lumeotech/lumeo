import { NextResponse, type NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { LinkError } from "@/lib/safe-fetch";
import { readLink } from "@/server/link-kit";
import { countTokenKit } from "@/server/token-kits";

/**
 * POST /api/kit/from-link {link} → kit candidates read from a website, an X profile, a GitHub repo (update 39) or a token's contract address on any chain: ranked logos as
 * data: URLs, exact colors with where each came from, fonts mapped to Lumeo's faces, name and a tone hint.
 * Rate limited per client; the link and the answer are not stored or logged. For a contract address only the chain is
 * counted, per day (src/server/token-kits.ts).
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!allow(`kit-link:${clientIp(req.headers)}`, 8, 10 * 60_000)) return json({ error: "Too many links read from here. Try again in a few minutes." }, 429);
  let body: { link?: unknown };
  try { body = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
  if (typeof body.link !== "string") return json({ error: "link must be text" }, 400);
  try {
    const kit = await readLink(body.link, { githubToken: process.env.GITHUB_TOKEN?.trim() || null });
    if (kit.chain) await countTokenKit(kit.chain);
    return json(kit);
  } catch (e) {
    if (e instanceof LinkError) return json({ error: e.message }, e.status);
    return json({ error: "Could not read that link right now." }, 502);
  }
}
