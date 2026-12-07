import { NextResponse } from "next/server";
import { API_VERSION } from "@/lib/api/v1";
import { FORMATS } from "@/lib/formats";
import { BG_STYLES } from "@/lib/layout";
import { STARTER_KITS } from "@/lib/starter-kits";

/** GET /api/v1/formats — the formats, typefaces, background styles and ready-made kits the layouts endpoint accepts. */
export function GET() {
  return NextResponse.json(
    {
      version: API_VERSION,
      formats: FORMATS.map((f) => ({ id: f.id, name: f.name, width: f.width, height: f.height, text: f.text, use: f.use })),
      fonts: ["display", "text", "mono"],
      styles: BG_STYLES,
      kits: STARTER_KITS.map((k) => ({ id: k.id, name: k.name, note: k.note, colors: k.colors, fonts: { headline: k.display, body: k.body }, logo: `https://lumeo.technology${k.logo.src}` })),
    },
    { headers: { "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" } },
  );
}
