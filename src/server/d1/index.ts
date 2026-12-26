import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1 } from "./sql.ts";

/** The D1 database (wrangler.jsonc binding DB, tables in db/d1), or null outside the Worker. */
export function d1(): D1 | null {
  try { return (getCloudflareContext().env as { DB?: D1 }).DB ?? null; } catch { return null; }
}
