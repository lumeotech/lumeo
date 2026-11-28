import { neon } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";
import { FORMATS as ALL_FORMATS } from "@/lib/formats";

/**
 * POST /api/events: opt-in studio events (which layouts were shown, which one was downloaded, how it was edited).
 * The studio only sends these after the visitor ticks "Help improve Lumeo". Payloads never carry the logo, the kit
 * colors or the sentence; anything outside the allowed shape is rejected. Without DATABASE_URL the event is accepted
 * and dropped, so the studio works the same before storage is set up. Table: db/001_events.sql.
 */
export const maxDuration = 5;

const MAX_BYTES = 8_000;
const KINDS = new Set(["download", "download-all"]);
const FORMATS = new Set<string>(ALL_FORMATS.map((f) => f.id));
const ALLOWED = new Set(["v", "kind", "format", "formats", "variants", "shown", "chosen", "edited", "edits", "fonts", "colors", "textLength", "figures"]);

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

function clean(e: Record<string, unknown>): Record<string, unknown> | string {
  if (e.v !== 1) return "v must be 1";
  if (typeof e.kind !== "string" || !KINDS.has(e.kind)) return "unknown kind";
  for (const k of Object.keys(e)) if (!ALLOWED.has(k)) return `field not allowed: ${k}`;
  if (e.format !== undefined && !FORMATS.has(String(e.format))) return "unknown format";
  if (e.shown !== undefined && !(Array.isArray(e.shown) && e.shown.length <= 8 && e.shown.every((f) => Array.isArray(f) && f.length <= 32 && f.every((n) => typeof n === "number" && Number.isFinite(n))))) return "shown must be feature vectors";
  if (e.edits !== undefined && !(Array.isArray(e.edits) && e.edits.length <= 8)) return "edits must be a short list";
  return e;
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "too large" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const ev = clean(body);
  if (typeof ev === "string") return json({ error: ev }, 400);

  const url = process.env.DATABASE_URL?.trim();
  if (!url) return json({ stored: false }, 202);
  try {
    const sql = neon(url);
    await sql`insert into lumeo_events (kind, payload) values (${String(ev.kind)}, ${JSON.stringify(ev)}::jsonb)`;
    return json({ stored: true }, 201);
  } catch {
    return json({ stored: false, error: "storage unavailable" }, 503);
  }
}
