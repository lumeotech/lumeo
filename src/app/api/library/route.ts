import { NextResponse, type NextRequest } from "next/server";
import { SLUG } from "@/lib/hub";
import { json } from "@/server/account/http";
import { libraryStore } from "@/server/pixels/library";

/** GET /api/library?brand=<slug>: the brand's ready backgrounds from the library, most picked first (up to 24). */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("brand") ?? "";
  if (!SLUG.test(slug)) return json({ error: "Which brand?" }, 400);
  const store = libraryStore();
  if (!store) return json({ items: [] });
  try {
    const items = (await store.list(slug, 24)).map((i) => ({ ...i, url: `/api/library/${i.id}` }));
    return NextResponse.json({ items }, { headers: { "cache-control": "public, max-age=60" } });
  } catch { return json({ error: "Storage is not reachable right now. Try again in a minute." }, 503); }
}
