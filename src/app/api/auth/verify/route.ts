import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/rate";
import { hostOf, json, sameOrigin, setSession, OFF } from "@/server/account/http";
import { signIn } from "@/server/account/service";
import { accountStore } from "@/server/account/store";

/**
 * POST /api/auth/verify — { message, signature }: the EIP-4361 message the wallet signed. On success the session
 * cookie is set (httpOnly, Secure, SameSite=Lax, 24 hours). Nothing else is asked of the wallet.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Sign in from lumeo.technology." }, 403);
  if (!allow(`auth:verify:${clientIp(req.headers)}`, 20, 600_000)) return json({ error: "Too many tries from this address. Wait a few minutes." }, 429);
  const store = accountStore();
  if (!store) return json({ error: OFF }, 503);
  let body: { message?: unknown; signature?: unknown };
  try { body = JSON.parse((await req.text()).slice(0, 5000)); } catch { return json({ error: "body must be JSON" }, 400); }
  try {
    const r = await signIn(store, body, hostOf(req));
    if (!r.ok) return json({ error: r.error }, r.status);
    return setSession(json({ wallet: r.wallet, expiresAt: r.expiresAt }), r.token, r.expiresAt);
  } catch {
    return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503);
  }
}
