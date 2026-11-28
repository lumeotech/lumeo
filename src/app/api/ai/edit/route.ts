import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured, editPlan, type LayoutSummary } from "@/lib/ai";
import { acceptOps } from "@/lib/ai-guard";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/ai/edit {instruction, layout} → move / scale / align operations for the canvas editor.
 * The layout summary holds only geometry (frame, safe area, layer boxes). The browser applies the operations and
 * runs the brand checks again, so an AI edit can never be exported if it breaks the kit.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const isRect = (r: unknown): r is LayoutSummary["safe"] => !!r && typeof r === "object" && ["x", "y", "w", "h"].every((k) => Number.isFinite((r as Record<string, number>)[k]));

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`edit:${clientIp(req.headers)}`, 30, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let body: { instruction?: unknown; layout?: Partial<LayoutSummary> };
  try {
    body = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const instruction = String(body.instruction ?? "").trim();
  const l = body.layout;
  if (instruction.length < 3 || instruction.length > 200) return json({ error: "Write an instruction of 3 to 200 characters." }, 400);
  if (!l || !Number.isFinite(l.width) || !Number.isFinite(l.height) || !isRect(l.safe) || !Array.isArray(l.items) || l.items.length > 4 || !l.items.every((i) => isRect(i?.rect) && ["logo", "headline", "support"].includes(i.kind))) {
    return json({ error: "layout summary is malformed" }, 400);
  }
  const summary: LayoutSummary = { format: String(l.format ?? ""), width: l.width!, height: l.height!, safe: l.safe, items: l.items.map((i) => ({ kind: i.kind, rect: i.rect })) };
  try {
    const plan = await editPlan(instruction, summary);
    return json({ ops: acceptOps(plan.ops), reply: plan.reply.slice(0, 200) });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    return json({ error: "The AI service is unavailable right now." }, 502);
  }
}
