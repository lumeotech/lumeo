import { NextResponse, type NextRequest } from "next/server";
import { handleMcp } from "@/lib/api/mcp";
import { keyAllowed } from "@/lib/api/v1";
import { allow, clientIp } from "@/lib/rate";
import { checkBrand } from "@/server/chain-hub/brand-check";
import { chainStore } from "@/server/chain-hub/store";
import { hubDb } from "@/server/hub/store";

/**
 * POST /api/mcp — Lumeo as a remote MCP server (Streamable HTTP, stateless, JSON answers): add this URL as a connector
 * in Claude, ChatGPT or any MCP client. Tools: list_kits, make_post, check_post, check_brand (src/lib/api/mcp.ts). The same keys
 * as API v1 ("Authorization: Bearer lk_…", 1,200 tool calls an hour); without one, 300 an hour per address, higher
 * than v1's 60 because assistant platforms call from shared addresses. Only tool calls count. Docs: /docs#mcp.
 */
export const maxDuration = 20;

const MAX_BYTES = 64_000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, GET, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, mcp-session-id", "access-control-expose-headers": "mcp-session-id" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...CORS } });
const rpcError = (code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id: null, error: { code, message } }, status);

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** No server-sent stream here: every answer comes back on its POST. 405 tells MCP clients so. */
export function GET() {
  return NextResponse.json({ usage: "Lumeo MCP server. Add https://lumeo.technology/api/mcp as a connector in an MCP client. Docs: https://lumeo.technology/docs#mcp" }, { status: 405, headers: { allow: "POST, OPTIONS", ...CORS } });
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const key = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  const keyed = await keyAllowed(key, process.env.LUMEO_API_KEYS);
  if (key && !keyed) return json({ error: "unknown API key" }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BYTES) return rpcError(-32600, "request too large", 413);
  let msg: unknown;
  try { msg = JSON.parse(raw); } catch { return rpcError(-32700, "parse error: the body must be JSON"); }

  if ((msg as { method?: unknown } | null)?.method === "tools/call") {
    const [max, who] = keyed ? [1200, `v1:key:${key!.slice(-8)}`] : [300, `mcp:ip:${clientIp(req.headers)}`];
    if (!allow(who, max, 3_600_000)) {
      const id = (msg as { id?: unknown }).id ?? null;
      return json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Rate limit: ${max} Lumeo tool calls an hour${keyed ? "" : " from this address; an API key raises it"}. Try again later.` }], isError: true } });
    }
  }

  try {
    const reply = await handleMcp(msg, {
      origin: new URL(req.url).origin,
      hubKit: async (slug) => (await hubDb()?.bySlug(slug))?.kit ?? null,
      brandCheck: (query) => checkBrand(query, { store: chainStore(), fetch }),
    });
    return reply ? json(reply) : new NextResponse(null, { status: 202, headers: CORS });
  } catch {
    return rpcError(-32603, "internal error", 500);
  }
}
