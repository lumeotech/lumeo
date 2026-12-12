import { NextResponse, type NextRequest } from "next/server";
import { aiConfigured, ask } from "@/lib/ai";
import { assistAnswer } from "@/lib/ai-tasks";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/ai/assist: the editor's design assistant. "review" scores the visual and proposes up to four fixes;
 * "ask" turns one request into one suggestion. Suggestions are layout operations, headline or supporting-line
 * rewrites and a kit color role for the headline. Rewrites that change a number or overflow the format are dropped.
 * The browser applies a suggestion only when the person clicks it, then runs the brand checks again.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`assist:${clientIp(req.headers)}`, 30, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let b: Parameters<typeof assistAnswer>[1];
  try {
    b = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const a = await assistAnswer(ask, b);
  return json(a.body, a.status);
}
