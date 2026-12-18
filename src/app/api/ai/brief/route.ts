import { NextResponse, type NextRequest } from "next/server";
import { aiConfigured, ask } from "@/lib/ai";
import { briefAnswer } from "@/lib/ai-tasks";
import { allowAi } from "@/server/holders/access";

/**
 * POST /api/ai/brief {idea, format, brand?} → three creative directions (headline, support line, layout, mood, why).
 * Directions that change or invent a number, or do not fit the format, are dropped before they reach the studio.
 *
 * POST /api/ai/brief {kind: "caption", headline, support?, format, brand?, proof?} → three captions for X and an alt
 * text for a finished visual (update 19). One AI call; a caption whose figures are not exactly the visual's is dropped,
 * and an alt text that fails the same rule is replaced by a plain one built from the visual's words.
 *
 * POST /api/ai/brief {kind: "translate", headline, support?, langs, format, brand?} → the visual's words in each
 * language asked for (update 24). One AI call; a translation that changes, drops or adds a figure, or does not fit the
 * format's headline limit, is dropped and its language listed in `missing`. A card sends {parts, names} in place of the
 * headline: its short texts in order, and the project names that must come back as they are.
 *
 * POST /api/ai/brief {kind: "slots", idea, brand?} → the slots of one brand video series video (update 49b). A row is
 * kept only when its value is in the sentence character for character; a slot that brings in a new figure is emptied.
 *
 * POST /api/ai/brief {kind: "week", brief, angles, langs, maxChars, tags?, keep?, brand?} → the days asked for of a week
 * from one brief (the /design week planner): image words and a post per language. A day that changes a figure, repeats
 * an opener or breaks the voice comes back written from the brief's own lines, and is counted in `dropped`.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!(await allowAi(req, "brief", 12))) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let body: Parameters<typeof briefAnswer>[1];
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const a = await briefAnswer(ask, body);
  return json(a.body, a.status);
}

/** GET /api/ai/brief → whether AI is set up here, so the studio can show or hide its AI panels. */
export function GET() {
  return json({ configured: aiConfigured() });
}
