import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured, brief } from "@/lib/ai";
import { acceptDirections } from "@/lib/ai-guard";
import { formatById } from "@/lib/formats";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/ai/brief {idea, format, brand?} → three creative directions (headline, support line, layout, mood, why).
 * Directions that change or invent a number, or do not fit the format, are dropped before they reach the studio.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`brief:${clientIp(req.headers)}`, 12, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let body: { idea?: unknown; format?: unknown; brand?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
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

/** GET /api/ai/brief → whether AI is set up here, so the studio can show or hide its AI panels. */
export function GET() {
  return json({ configured: aiConfigured() });
}
