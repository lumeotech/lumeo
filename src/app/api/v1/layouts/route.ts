import { NextResponse, type NextRequest } from "next/server";
import { draftFor, txUrl, type ChainEvent } from "@/lib/agent";
import { proofLine, proofUrl } from "@/lib/proof";
import { API_VERSION, ApiError, bestSvg, keyAllowed, parseRequest, planRequest, txRequest, wantsSvg, type TxEvent } from "@/lib/api/v1";
import { allow, clientIp } from "@/lib/rate";
import { proofError, proofFor } from "@/server/agent/proof";

/**
 * POST /api/v1/layouts — plan on-brand layouts from a kit and one sentence.
 *
 * Anyone can call it (60 requests an hour per address). A key raises that to 1,200 an hour: send
 * "Authorization: Bearer lk_…". Keys are checked against SHA-256 hashes in LUMEO_API_KEYS; the keys themselves are
 * never stored. Nothing in the request is kept. With "Accept: image/svg+xml" the answer is the best passing layout as
 * an SVG file (its id in x-lumeo-layout) instead of JSON. With "tx" instead of "text", a Robinhood Chain burn or mint
 * becomes the sentence, its figure copied from the chain (the agent's guard). Docs: /docs#api.
 */
export const maxDuration = 20;

/** Reads the tx and returns the agent's draft for its first burn or mint, or throws an ApiError that says why not. */
async function fromTx(t: { tx: string; token?: string }): Promise<{ text: string; event: TxEvent }> {
  let events: ChainEvent[];
  try { events = (await proofFor(t.tx, t.token)).proof.events; } catch (e) {
    const p = proofError(e);
    throw new ApiError(p.status === 404 ? "tx: no such transaction on Robinhood Chain (yet)" : "could not read Robinhood Chain right now; try again in a minute", p.status);
  }
  const d = events.map((e) => draftFor(e)).find((x) => x !== null);
  if (!d) throw new ApiError(`tx: no burn or mint${t.token ? " of that token" : ""} in this transaction`, 422);
  return { text: d.text, event: { kind: d.kind, figure: d.figure, exact: d.exact, token: { address: d.token.address, name: d.token.name, symbol: d.token.symbol }, tx: d.tx, block: d.block, link: txUrl(d.tx), proof: proofUrl(d.tx) } };
}

const MAX_BYTES = 256_000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, GET, OPTIONS", "access-control-allow-headers": "content-type, authorization", "access-control-expose-headers": "x-lumeo-layout, x-lumeo-event, x-lumeo-proof, x-ratelimit-limit" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store", "x-lumeo-api-version": API_VERSION, ...CORS, ...extra } });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export function GET() {
  return json({
    version: API_VERSION,
    usage: "POST JSON to this URL. Formats: GET /api/v1/formats. Docs: https://lumeo.technology/docs#api",
    example: { text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"], style: "mesh" },
  });
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const key = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  const keyed = await keyAllowed(key, process.env.LUMEO_API_KEYS);
  if (key && !keyed) return json({ error: "unknown API key" }, 401);
  const [max, who] = keyed ? [1200, `key:${key!.slice(-8)}`] : [60, `ip:${clientIp(req.headers)}`];
  if (!allow(`v1:${who}`, max, 3_600_000)) return json({ error: `rate limit: ${max} requests an hour${keyed ? "" : "; send an API key for more"}` }, 429, { "retry-after": "60", "x-ratelimit-limit": String(max) });

  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "body too large: link to the logo instead of inlining a big file" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  try {
    const t = txRequest(body);
    if (t) parseRequest({ ...(body as object), text: "" }); // the rest of the request is checked before the chain is read
    const drafted = t ? await fromTx(t) : null;
    const parsedReq = parseRequest(drafted ? { ...(body as object), text: drafted.text } : body);
    const r = {
      ...parsedReq,
      proofText: drafted && parsedReq.proofLine !== false ? proofLine(drafted.event.tx) : null,
      proofQrUrl: drafted && parsedReq.proofQr !== false ? drafted.event.proof : null,
    };
    const eventHeader: Record<string, string> = drafted ? { "x-lumeo-event": `${drafted.event.kind} ${drafted.event.exact} ${drafted.event.tx}`, "x-lumeo-proof": drafted.event.proof } : {};
    if (wantsSvg(req.headers.get("accept"))) {
      const best = bestSvg(r);
      if (!best) return json({ error: "no layout passes every check for this request; ask for JSON to see why" }, 422);
      return new NextResponse(best.svg, { status: 200, headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "no-store", "x-lumeo-api-version": API_VERSION, "x-lumeo-layout": best.id, "x-ratelimit-limit": String(max), ...eventHeader, ...CORS } });
    }
    return json({ ...planRequest(r), ...(drafted ? { event: drafted.event } : {}) }, 200, { "x-ratelimit-limit": String(max), ...eventHeader });
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    return json({ error: "could not plan this request" }, 500);
  }
}
