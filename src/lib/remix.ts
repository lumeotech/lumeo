/**
 * Remix (update 28): community posts and memes made with a Hub's locked kit. Anyone may send one when the Hub allows
 * it; it waits in a queue until the Hub's owner approves it, then shows on the Hub with its credit. The words go
 * through the same layout engine and the same six checks as any Lumeo visual; a background image sits under the kit's
 * scrim, whose contrast check already assumes the worst pixel, so an image cannot break the checks.
 */
import { isTxHash } from "./agent.ts";
import { kitFromStored } from "./design/kits.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { HubKit } from "./hub.ts";
import { planLayouts, type Layout } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { proofLine, proofUrl } from "./proof.ts";

export const MAX_IMAGE = 220_000; // characters of the data URL, about 160 kB of image
export const MAX_REMIX_BODY = 260_000;
export const MAX_PENDING = 50; // per Hub: the queue refuses more until the owner decides
export const MAX_PER_DAY = 200; // per Hub, all senders
export const QUEUE_PAGE = 10;
export const WALL_SIZE = 24;

export type RemixStatus = "pending" | "approved" | "rejected";
export type RemixInput = { text: string; format: FormatId; credit: string; tx: string | null; image: string | null };
export type Remix = { id: string; slug: string; text: string; format: FormatId; credit: string; tx: string | null; figure: string | null; hasImage: boolean; status: RemixStatus; createdAt: string };

const LINKISH = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|io|xyz|net|org|app|gg|fi|finance|co|me|ai|dev|link|to)\b|t\.me\/|@[a-z0-9_]{2,}\.)/i;
const ADDRESS = /\b0x[0-9a-f]{40}\b/i;
const CREDIT = /^[\p{L}\p{N} @._-]{2,32}$/u;

/** A background image for a remix: PNG, JPEG or WebP (checked by its first bytes), small enough to store. */
export function imageProblem(src: string): string | null {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(src);
  if (!m) return "the image must be a PNG, JPEG or WebP";
  if (src.length > MAX_IMAGE) return "the image is too large (about 160 kB at most): it is resized for you in the browser";
  let head: string;
  try { head = atob(m[2].slice(0, 16)); } catch { return "the image could not be read"; }
  const b = [...head].map((c) => c.charCodeAt(0));
  const ok = m[1] === "png" ? b[0] === 0x89 && head.slice(1, 4) === "PNG"
    : m[1] === "jpeg" ? b[0] === 0xff && b[1] === 0xd8
    : head.slice(0, 4) === "RIFF" && head.slice(8, 12) === "WEBP";
  return ok ? null : "the image is not what its type says";
}

/** Cleans what a visitor sends. Words carry no links or addresses: a Hub is not a place to point people elsewhere. */
export function cleanRemix(raw: unknown): RemixInput | string {
  const r = (raw ?? {}) as Record<string, unknown>;
  const text = typeof r.text === "string" ? r.text.replace(/\s+/g, " ").trim() : "";
  if (text.length < 3) return "write the words of your post";
  if (text.length > 160) return "the words are too long (160 characters at most)";
  if (LINKISH.test(text) || ADDRESS.test(text)) return "links and addresses are not allowed in community posts";
  const format = typeof r.format === "string" ? formatById(r.format) : null;
  if (!format || !format.text) return "pick a format";
  const credit = typeof r.credit === "string" ? r.credit.trim() : "";
  if (!CREDIT.test(credit) || LINKISH.test(credit)) return "credit: a name or @handle, 2 to 32 letters or digits";
  let tx: string | null = null;
  if (r.tx != null && r.tx !== "") {
    if (typeof r.tx !== "string" || !isTxHash(r.tx.trim())) return "the transaction must be a 0x… hash of 66 characters";
    tx = r.tx.trim().toLowerCase();
  }
  let image: string | null = null;
  if (r.image != null && r.image !== "") {
    if (typeof r.image !== "string") return "the image could not be read";
    const p = imageProblem(r.image);
    if (p) return p;
    image = r.image;
  }
  return { text, format: format.id as FormatId, credit, tx, image };
}

/**
 * The remix laid out in the Hub's kit: the first variant that passes all six checks (with an image, one that shows a
 * background, when there is one), or null.
 */
export function remixLayout(kit: HubKit, r: { text: string; format: FormatId; tx: string | null; image?: string | null; hasImage?: boolean }, seed: number): Layout | null {
  const f = formatById(r.format);
  if (!f) return null;
  try {
    const opts = r.tx ? { proof: proofLine(r.tx), qr: proofUrl(r.tx) } : {};
    const ok = planLayouts(kitFromStored(kit), f, parseAnnouncement(r.text), seed, opts).filter((l) => l.pass);
    return ((r.image || r.hasImage) && ok.find((l) => l.usesBackground)) || ok[0] || null;
  } catch { return null; }
}

/** A stable small seed from the id, so a remix looks the same everywhere it is drawn. */
export function remixSeed(id: string): number {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h + 1;
}

export const remixImagePath = (id: string) => `/api/hub/remix/${id}/image`;
export const newRemixId = () => "rx_" + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const REMIX_ID = /^rx_[0-9a-f]{24}$/;
