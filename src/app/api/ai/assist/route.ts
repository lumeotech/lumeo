import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured, assist, type LayoutSummary } from "@/lib/ai";
import { ROLES, acceptSuggestions } from "@/lib/ai-guard";
import { formatById } from "@/lib/formats";
import { allow, clientIp } from "@/lib/rate";

/**
 * POST /api/ai/assist: the editor's design assistant. "review" scores the visual and proposes up to four fixes;
 * "ask" turns one request into one suggestion. Suggestions are layout operations, headline or supporting-line
 * rewrites and a kit color role for the headline. Rewrites that change a number or overflow the format are dropped.
 * The browser applies a suggestion only when the person clicks it, then runs the brand checks again.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const isRect = (r: unknown): r is LayoutSummary["safe"] => !!r && typeof r === "object" && ["x", "y", "w", "h"].every((k) => Number.isFinite((r as Record<string, number>)[k]));

type Body = { intent?: unknown; instruction?: unknown; source?: unknown; layout?: Partial<LayoutSummary>; checks?: unknown; copy?: { headline?: unknown; support?: unknown }; roles?: unknown };

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`assist:${clientIp(req.headers)}`, 30, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const intent = b.intent === "review" ? "review" : b.intent === "ask" ? "ask" : null;
  const instruction = typeof b.instruction === "string" ? b.instruction.trim().slice(0, 200) : "";
  const l = b.layout;
  const f = formatById(String(l?.format ?? ""));
  const headline = typeof b.copy?.headline === "string" ? b.copy.headline.slice(0, 200) : "";
  const support = typeof b.copy?.support === "string" ? b.copy.support.slice(0, 200) : null;
  const source = [typeof b.source === "string" ? b.source.slice(0, 600) : "", headline, support ?? ""].join(" ");
  const roles = Array.isArray(b.roles) ? ROLES.filter((r) => (b.roles as unknown[]).includes(r)) : ["ground", "accent", "text"];
  const checks = Array.isArray(b.checks)
    ? (b.checks as { name?: unknown; pass?: unknown; detail?: unknown }[]).slice(0, 8).map((c) => ({ name: String(c.name ?? ""), pass: c.pass === true, detail: String(c.detail ?? "").slice(0, 160) }))
    : [];
  if (!intent || (intent === "ask" && instruction.length < 3)) return json({ error: "Say what you want changed." }, 400);
  if (!f || !l || !Number.isFinite(l.width) || !Number.isFinite(l.height) || !isRect(l.safe) || !Array.isArray(l.items) || l.items.length > 12 || !l.items.every((i) => isRect(i?.rect) && typeof i.kind === "string")) {
    return json({ error: "layout summary is malformed" }, 400);
  }
  try {
    const out = await assist({
      intent, instruction, checks, roles, maxChars: f.maxChars,
      copy: { headline, support },
      layout: { format: f.id, width: l.width!, height: l.height!, safe: l.safe, textZone: isRect(l.textZone) ? l.textZone : null, items: l.items.map((i) => ({ kind: i.kind, rect: i.rect })) },
    });
    const suggestions = acceptSuggestions(source, f, out.suggestions, roles);
    const score = typeof out.score === "number" ? Math.max(0, Math.min(100, Math.round(out.score))) : null;
    return json({ reply: out.reply.slice(0, 300), score, suggestions });
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    return json({ error: "The AI service is unavailable right now." }, 502);
  }
}
