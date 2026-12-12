import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { sameOrigin, withSession } from "@/server/account/http";
import { isAdmin } from "@/server/community/service";
import { xApi } from "./api";
import { open, xConfig, type XConfig } from "./oauth";
import { xStore, type XStore } from "./store";

/**
 * The X scheduler is the owner's only. The gate is Lumeo's owner check: a wallet sign-in session (update 37, the
 * session cookie) whose wallet is in COMMUNITY_ADMINS, the same list that may hide community designs. Anyone else, and
 * every request while accounts or that list are not set, gets the same 404 as a route that does not exist. Writes must
 * also come from a page on this site.
 */
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
export const notFound = () => json({ error: "not found" }, 404);

export async function isOwner(req: NextRequest, write = false) {
  if (write && !sameOrigin(req)) return false;
  try {
    return isAdmin((await withSession(req))?.session?.wallet);
  } catch {
    return false;
  }
}

export type Ctx = { store: XStore; cfg: XConfig | null; missing: string[] };

/** The store and the X settings; null when there is no database (production without DATABASE_URL). */
export function ctx(req: NextRequest): Ctx | null {
  const store = xStore();
  if (!store) return null;
  const c = xConfig(process.env, req.nextUrl.origin);
  return Array.isArray(c) ? { store, cfg: null, missing: c } : { store, cfg: c, missing: [] };
}

export const apiOf = (cfg: XConfig) => xApi(cfg);
export const opener = (cfg: XConfig) => (s: string) => open(s, cfg.tokenKey);
