import { NextResponse, type NextRequest } from "next/server";
import { allowedOutputUrl } from "@/lib/gpunode";

/**
 * GET /api/compute/output?u=<GpuNode output URL>: passes a finished background through on Lumeo's origin, so the studio
 * can draw it on a canvas for the PNG download without a cross-origin taint. Only GpuNode output URLs are allowed, the
 * body is streamed as is (no image processing here), and the response is cached since outputs never change.
 */
export const maxDuration = 15;

export async function GET(req: NextRequest) {
  const u = allowedOutputUrl(req.nextUrl.searchParams.get("u") ?? "");
  if (!u) return NextResponse.json({ error: "not an allowed output URL" }, { status: 400 });
  const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok || !res.body) return NextResponse.json({ error: "output not available" }, { status: 502 });
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return NextResponse.json({ error: "output is not an image" }, { status: 502 });
  return new NextResponse(res.body, {
    headers: { "content-type": type, "cache-control": "public, max-age=86400, s-maxage=604800, immutable", "x-content-type-options": "nosniff" },
  });
}
