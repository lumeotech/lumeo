import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/account";
import { sessionOf, type AccountStore, type SessionRow } from "./service";
import { accountStore } from "./store";

/** Shared by the auth and account routes: no caching, same-site writes only, and the session from its cookie. */
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export const hostOf = (req: NextRequest) => req.nextUrl.host;

/** A write must come from a page on this site (the cookie is SameSite=Lax too). */
export function sameOrigin(req: NextRequest) {
  const o = req.headers.get("origin");
  try { return !!o && new URL(o).host === hostOf(req); } catch { return false; }
}

export const tokenOf = (req: NextRequest) => req.cookies.get(SESSION_COOKIE)?.value ?? null;

export async function withSession(req: NextRequest): Promise<{ store: AccountStore; session: SessionRow | null } | null> {
  const store = accountStore();
  if (!store) return null;
  return { store, session: await sessionOf(store, tokenOf(req)) };
}

export function setSession(res: NextResponse, token: string, expiresAt: number) {
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: new Date(expiresAt) });
  return res;
}
export function clearSession(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}

export const OFF = "Accounts are not switched on here yet.";
