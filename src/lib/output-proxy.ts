/**
 * Rules for GET /api/compute/output, which passes a finished GPU background through on Lumeo's own origin.
 *
 * The answer is served from lumeo.technology, so it must never be a document that can run a script there (an SVG or
 * HTML file opened in a tab would run with the site's origin and could read the Hub owner keys in localStorage). Only
 * raster images and WAV audio (a brand video's voice-over) pass, with a sandbox CSP, nosniff and a Content-Disposition, and only from GpuNode's own outputs path or
 * GpuNode's Blob store. Pure, so it is tested (tests/output-proxy.test.ts).
 */

/** The only types passed on: raster images and WAV audio, which a browser never runs as a document. SVG is refused. */
export const OUTPUT_TYPES = ["image/png", "image/jpeg", "image/webp", "audio/wav", "audio/x-wav"] as const;
const EXT: Record<(typeof OUTPUT_TYPES)[number], string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "audio/wav": "wav", "audio/x-wav": "wav" };

/** The upstream content type reduced to one of OUTPUT_TYPES, or null when it is anything else. */
export function outputType(contentType: string | null | undefined): (typeof OUTPUT_TYPES)[number] | null {
  const t = (contentType ?? "").split(";")[0].trim().toLowerCase();
  return (OUTPUT_TYPES as readonly string[]).includes(t) ? (t as (typeof OUTPUT_TYPES)[number]) : null;
}

/** Headers for a passed-on output: even opened in a tab, it is a sandboxed image or sound that cannot run anything. */
export function outputHeaders(type: (typeof OUTPUT_TYPES)[number]): Record<string, string> {
  return {
    "content-type": type,
    "content-security-policy": "default-src 'none'; sandbox",
    "content-disposition": `inline; filename="lumeo-output.${EXT[type]}"`,
    "cache-control": "public, max-age=86400, s-maxage=604800, immutable",
    "x-content-type-options": "nosniff",
  };
}

/**
 * Whether an output URL may be fetched: GpuNode's own outputs path on its base URL, or a file on GpuNode's public
 * Vercel Blob store. With `blobHost` set (GPUNODE_OUTPUT_HOST, e.g. "abc123.public.blob.vercel-storage.com") only that
 * one store is accepted; without it any public Blob store is, which is why the type and header rules above matter.
 */
export function isOutputUrl(raw: string, baseUrl: string, blobHost: string | null): URL | null {
  let u: URL;
  try {
    u = new URL(raw, baseUrl);
  } catch {
    return null;
  }
  const base = new URL(baseUrl);
  if (u.username || u.password) return null;
  if (u.origin === base.origin && /^\/api\/network\/outputs\/[0-9a-zA-Z_.-]+$/.test(u.pathname)) return u;
  if (u.protocol !== "https:" || u.port) return null;
  const host = blobHost?.trim().toLowerCase() || null;
  if (host ? u.hostname === host : /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/.test(u.hostname)) return u;
  return null;
}
