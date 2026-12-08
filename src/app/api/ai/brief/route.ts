import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured, brief, captions } from "@/lib/ai";
import { acceptDirections } from "@/lib/ai-guard";
import { acceptAlt, acceptCaptions, plainAlt, visualText } from "@/lib/caption";
import { formatById } from "@/lib/formats";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/ai/brief {idea, format, brand?} → three creative directions (headline, support line, layout, mood, why).
 * Directions that change or invent a number, or do not fit the format, are dropped before they reach the studio.
 *
 * POST /api/ai/brief {kind: "caption", headline, support?, format, brand?, proof?} → three captions for X and an alt
 * text for a finished visual (update 19). One AI call; a caption whose figures are not exactly the visual's is dropped,
 * and an alt text that fails the same rule is replaced by a plain one built from the visual's words.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`brief:${clientIp(req.headers)}`, 12, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let body: { kind?: unknown; idea?: unknown; format?: unknown; brand?: unknown; headline?: unknown; support?: unknown; proof?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  if (body.kind === "caption") return caption(body);
  const idea = String(body.idea ?? "").replace(/\s+/g, " ").trim();
  const format = formatById(String(body.format ?? ""));
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 40) : undefined;
  if (idea.length < 4 || idea.length > 600) return json({ error: "Describe the announcement in 4 to 600 characters." }, 400);
  if (!format || !format.text) return json({ error: "Pick a format with text." }, 400);
  try {
    const out = await brief(idea, format, brand);
    const directions = acceptDirections(idea, format, out.directions);
    if (!directions.length) return json({ error: "No direction kept your numbers and fit this format. Try a shorter description." }, 422);
    return json({ directions });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    return json({ error: "The AI service is unavailable right now." }, 502);
  }
}

async function caption(body: { format?: unknown; brand?: unknown; headline?: unknown; support?: unknown; proof?: unknown }) {
  const format = formatById(String(body.format ?? ""));
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 40) || null : null;
  if (typeof body.headline !== "string" || (body.support != null && typeof body.support !== "string")) return json({ error: "headline (and support) must be text" }, 400);
  const v = visualText(body.headline, (body.support as string | null | undefined) ?? null);
  if (v.headline.length < 2 || v.headline.length > 120 || (v.support?.length ?? 0) > 200) return json({ error: "The visual's words must be 2 to 120 characters, plus an optional supporting line." }, 400);
  if (!format || !format.text) return json({ error: "Pick a format with text." }, 400);
  const proof = body.proof === true;
  const fallback = plainAlt(v.headline, v.support, { brand, format: format.name, proof });
  try {
    const out = await captions({ headline: v.headline, support: v.support, format: format.name, brand, proof });
    const kept = acceptCaptions(v.figures, out.captions);
    const alt = acceptAlt(out.alt, v.figures, fallback);
    if (!kept.length) return json({ error: "No caption kept the figures on the visual exactly. Try again.", alt: alt.alt }, 422);
    return json({ captions: kept, alt: alt.alt, altWritten: alt.written, dropped: Math.max(0, Math.min(3, out.captions.length) - kept.length) });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message, alt: fallback }, e.status);
    return json({ error: "The AI service is unavailable right now.", alt: fallback }, 502);
  }
}

/** GET /api/ai/brief → whether AI is set up here, so the studio can show or hide its AI panels. */
export function GET() {
  return json({ configured: aiConfigured() });
}
