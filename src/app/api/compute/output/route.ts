import { NextResponse, type NextRequest } from "next/server";
import { allowedOutputUrl } from "@/lib/gpunode";
import { outputHeaders, outputType } from "@/lib/output-proxy";

/**
 * GET /api/compute/output?u=<GpuNode output URL>: passes a finished background through on Lumeo's origin, so the studio
 * can draw it on a canvas for the PNG download without a cross-origin taint. Only GpuNode output URLs are allowed, only
 * PNG, JPEG, WebP or WAV (a voice-over) is passed on (never SVG or anything a browser could run as a page on this origin), with a sandbox
 * CSP; the body is streamed as is (no image processing here), and the response is cached since outputs never change.
 */
export const maxDuration = 15;

export async function GET(req: NextRequest) {
  const u = allowedOutputUrl(req.nextUrl.searchParams.get("u") ?? "");
  if (!u) return NextResponse.json({ error: "not an allowed output URL" }, { status: 400 });
  // "manual", not "error": Cloudflare Workers throw on "error". A redirect then is not ok, so it is refused below.
  const res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok || !res.body) return NextResponse.json({ error: "output not available" }, { status: 502 });
  const type = outputType(res.headers.get("content-type"));
  if (!type) {
    await res.body.cancel().catch(() => {});
    return NextResponse.json({ error: "output is not a PNG, JPEG or WebP image or a WAV file" }, { status: 502 });
  }
  return new NextResponse(res.body, { headers: outputHeaders(type) });
}
