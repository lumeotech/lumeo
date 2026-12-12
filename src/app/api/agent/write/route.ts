import { NextResponse, type NextRequest } from "next/server";
import { AGENT_CHAIN, acceptAgentWrites, briefFor, cleanSymbol, isTxHash, txUrl } from "@/lib/agent";
import { aiConfigured, ask } from "@/lib/ai";
import { agentWrite } from "@/lib/ai-tasks";
import { formatById } from "@/lib/formats";
import { AiError } from "@/lib/openrouter";
import { proofUrl } from "@/lib/proof";
import { allow, clientIp } from "@/lib/rate";
import { proofFor } from "@/server/agent/proof";

/**
 * POST /api/agent/write {tx, id, format} → up to three AI-written options for one queued draft (Agent v1).
 *
 * The figure is never taken from the browser: the server reads the event from Robinhood Chain again by its tx hash
 * and log id, and the model is given only the figure, the token's name and symbol and the format. Every option then
 * passes the agent's guard (acceptAgentWrites): the figure copied exactly and no other number, no emoji or hashtags,
 * the headline within the format's limit. Nothing is posted or stored.
 */
export const maxDuration = 30;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: NextRequest) {
  if (!aiConfigured()) return json({ error: "AI is not set up on this deployment yet." }, 503);
  if (!allow(`agent-write:${clientIp(req.headers)}`, 12, 10 * 60_000)) return json({ error: "Too many requests. Try again in a few minutes." }, 429);
  let b: { tx?: unknown; id?: unknown; format?: unknown };
  try { b = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
  if (!isTxHash(b.tx)) return json({ error: "tx: a transaction hash, 0x and 64 hex characters" }, 400);
  const format = formatById(String(b.format ?? ""));
  if (!format || !format.text) return json({ error: "Pick a format with text." }, 400);

  let events;
  try { events = (await proofFor(b.tx)).proof.events; } catch { return json({ error: "Could not read Robinhood Chain right now. Try again in a minute." }, 502); }
  const e = events.find((x) => x.id.toLowerCase() === String(b.id ?? "").toLowerCase()) ?? (b.id === undefined ? events[0] : undefined);
  if (!e) return json({ error: "That event is not in this transaction." }, 404);

  const { figure } = briefFor(e);
  try {
    const out = await agentWrite(ask, { kind: e.kind, figure, symbol: cleanSymbol(e.token.symbol), tokenName: e.token.name.slice(0, 40), chain: AGENT_CHAIN.name }, format);
    const options = acceptAgentWrites(e, format.maxChars, out.options);
    if (!options.length) return json({ error: "No AI option kept the exact figure and fit this format. Use the agent's own sentence." }, 422);
    return json({ figure, exact: e.exact, link: txUrl(e.tx), proof: proofUrl(e.tx), options });
  } catch (err) {
    if (err instanceof AiError) return json({ error: err.message }, err.status);
    return json({ error: "The AI service is unavailable right now." }, 502);
  }
}
