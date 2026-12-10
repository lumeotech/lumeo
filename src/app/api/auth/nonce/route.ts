import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { json, sameOrigin, OFF } from "@/server/account/http";
import { issueNonce } from "@/server/account/service";
import { accountStore } from "@/server/account/store";

/** POST /api/auth/nonce — a single-use nonce for the wallet sign-in message (update 37), good for ten minutes. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Sign in from lumeo.technology." }, 403);
  if (!allow(`auth:nonce:${clientIp(req.headers)}`, 30, 600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  const store = accountStore();
  if (!store) return json({ error: OFF }, 503);
  try { return json({ nonce: await issueNonce(store) }); } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
