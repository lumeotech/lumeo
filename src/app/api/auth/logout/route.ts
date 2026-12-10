import type { NextRequest } from "next/server";
import { clearSession, json, sameOrigin, tokenOf } from "@/server/account/http";
import { signOut } from "@/server/account/service";
import { accountStore } from "@/server/account/store";

/** POST /api/auth/logout — ends this browser's session (the server forgets it) and clears the cookie. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Sign out from lumeo.technology." }, 403);
  const store = accountStore();
  try { if (store) await signOut(store, tokenOf(req)); } catch { /* the cookie still goes */ }
  return clearSession(json({ ok: true }));
}
