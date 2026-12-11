import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * GpuNode job webhooks are signed like this (gpunode src/server/network/webhooks.ts):
 *   GpuNode-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
 * The check uses the raw request body, compares in constant time and refuses old timestamps so a captured delivery
 * can't be replayed later.
 */
export const SIGNATURE_TOLERANCE_S = 300;

export const signGpuNodePayload = (secret: string, t: number, body: string) => createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");

export type SignatureResult = { ok: true; t: number } | { ok: false; reason: string };

export function verifyGpuNodeSignature(secret: string, header: string | null, body: string, nowS = Math.floor(Date.now() / 1000), tolerance = SIGNATURE_TOLERANCE_S): SignatureResult {
  if (!header) return { ok: false, reason: "missing GpuNode-Signature header" };
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isInteger(t) || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return { ok: false, reason: "malformed GpuNode-Signature header" };
  if (Math.abs(nowS - t) > tolerance) return { ok: false, reason: "signature timestamp too old or in the future" };
  const want = Buffer.from(signGpuNodePayload(secret, t, body), "hex");
  const got = Buffer.from(v1, "hex");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: "signature does not match" };
  return { ok: true, t };
}

/**
 * The network names its signature header after itself, so the webhook reads any "<name>-signature" header whose value
 * has the t=…,v1=… form instead of one fixed name. The HMAC check above is what makes it trusted, not the name.
 */
export function signatureHeader(headers: Iterable<[string, string]>): string | null {
  for (const [k, v] of headers) if (k.toLowerCase().endsWith("-signature") && /(^|,)\s*t=\d+/.test(v) && /v1=/.test(v)) return v;
  return null;
}
