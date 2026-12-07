import { NextResponse } from "next/server";
import { API_VERSION } from "@/lib/api/v1";
import { FORMATS } from "@/lib/formats";
import { BG_STYLES } from "@/lib/layout";

/** GET /api/v1/formats — the formats, typefaces and background styles the layouts endpoint accepts. */
export function GET() {
  return NextResponse.json(
    {
      version: API_VERSION,
      formats: FORMATS.map((f) => ({ id: f.id, name: f.name, width: f.width, height: f.height, text: f.text, use: f.use })),
      fonts: ["display", "text", "mono"],
      styles: BG_STYLES,
    },
    { headers: { "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" } },
  );
}
