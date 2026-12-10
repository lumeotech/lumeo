import { neon } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";
import { cleanEvent, DAILY_TOTAL, MAX_BYTES, PER_CLIENT_HOUR } from "@/lib/events";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/events: opt-in studio events (which layouts were shown, which one was downloaded, how it was edited).
 * The studio only sends these after the visitor ticks "Help improve Lumeo". Payloads never carry the logo, the kit
 * colors or the sentence; every field has a type and a size (src/lib/events.ts) and anything else is rejected. Limited
 * per client and in total per day, so the table cannot fill the database the Hubs and the vault job share; rows older
 * than a year are deleted now and then. Without DATABASE_URL the event is accepted and dropped, so the studio works the
 * same before storage is set up. Table: db/001_events.sql.
 */
export const maxDuration = 5;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!allow(`events:${clientIp(req.headers)}`, PER_CLIENT_HOUR, 3_600_000)) return json({ error: "Too many events from this address." }, 429);
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const ev = cleanEvent(body);
  if (typeof ev === "string") return json({ error: ev }, 400);

  const url = process.env.DATABASE_URL?.trim();
  if (!url) return json({ stored: false }, 202);
  try {
    const sql = neon(url);
    const [{ n }] = await sql`select count(*)::int as n from lumeo_events where created_at > now() - interval '1 day'`;
    if (Number(n) >= DAILY_TOTAL) return json({ stored: false, error: "enough events for today" }, 429);
    await sql`insert into lumeo_events (kind, payload) values (${String(ev.kind)}, ${JSON.stringify(ev)}::jsonb)`;
    if (Math.random() < 0.01) await sql`delete from lumeo_events where created_at < now() - interval '365 days'`.catch(() => {});
    return json({ stored: true }, 201);
  } catch {
    return json({ stored: false, error: "storage unavailable" }, 503);
  }
}
