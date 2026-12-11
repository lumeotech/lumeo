import { NextResponse, type NextRequest } from "next/server";
import { queryToArgs, toV1Body } from "@/lib/api/mcp";
import { API_VERSION, ApiError, parseRequest, planRequest } from "@/lib/api/v1";
import { allow, clientIp } from "@/lib/rate";
import { hubDb } from "@/server/hub/store";

/**
 * GET /api/v1/image?text=…&format=…&kit=…|hub=…|colors=…&layout=… — one planned layout as an SVG file: the link the
 * MCP make_post tool hands back. Planning is deterministic, so the link redraws the same image; only a layout that
 * passes all six checks is served. Nothing is stored.
 */
export const maxDuration = 20;

const HEADERS = { "x-lumeo-api-version": API_VERSION, "access-control-allow-origin": "*" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store", ...HEADERS } });

export async function GET(req: NextRequest) {
  if (!allow(`img:${clientIp(req.headers)}`, 600, 3_600_000)) return err("rate limit: 600 images an hour", 429);
  const q = req.nextUrl.searchParams;
  try {
    const { body } = await toV1Body(queryToArgs(q), { hubKit: async (slug) => (await hubDb()?.bySlug(slug))?.kit ?? null });
    const plan = planRequest(parseRequest({ ...body, include: ["svg"] }));
    const want = q.get("layout");
    const l = want ? plan.layouts.find((x) => x.id === want) : plan.layouts.find((x) => x.pass);
    if (!l?.pass || !l.svg) return err("no layout that passes all six checks under that id", 422);
    return new NextResponse(l.svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        // The SVG is shown as a document when the link is opened: no scripts, only its fonts, styles and logo image.
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https: data:",
        "cache-control": q.has("hub") ? "public, max-age=300" : "public, max-age=86400",
        "x-lumeo-layout": l.id,
        ...HEADERS,
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("could not draw this image", 500);
  }
}
