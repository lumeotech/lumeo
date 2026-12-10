import { NextResponse } from "next/server";
import { networkStatus } from "@/server/compute/network";

/**
 * GET /api/compute/status: which renderer runs (GPU nodes first, Workers AI only as a labelled fallback), the image
 * models on GPU nodes with how many nodes offer each now, and Lumeo's own jobs: how many were verified, the median
 * time from filing to verified, and the latest receipts.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const s = await networkStatus();
  const errors = [s.mode === "live" && !s.models ? "could not read the model list" : null, !s.lumeo ? "could not read Lumeo's jobs" : null].filter(Boolean);
  return NextResponse.json(errors.length ? { ...s, error: errors.join("; ") } : s, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=60" } });
}
