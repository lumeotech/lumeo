/**
 * Render receipts. Every file the studio exports gets a receipt: the SHA-256 of its exact bytes, the layout it came
 * from and the six checks it passed, the kit's colors (never the logo, only a hash of it) and where the background
 * came from, and, when the figure was read from a transaction, that transaction (source). Anyone can check a receipt against the file with a stock tool (sha256sum, shasum -a 256, Get-FileHash);
 * if one byte of the file changes, the hash no longer matches. Made in the browser; nothing is sent anywhere.
 */

import type { ChainSource } from "./proof.ts";

export const RECEIPT_VERSION = 1;

export type Receipt = {
  lumeoReceipt: typeof RECEIPT_VERSION;
  file: string;
  sha256: string;
  bytes: number;
  type: string;
  format: { id: string; width: number; height: number };
  layout: { id: string; variant: string };
  checks: { name: string; pass: boolean }[];
  kit: { name: string; colors: string[]; logoSha256: string | null };
  /** gpu: a job verified on GPU nodes, with its public receipt page. workers-ai: the labelled fallback renderer. The hash is of the picture as rendered; finish: what a shader in the browser did to it ("cast": the logo made of that surface). */
  background:
    | { source: "drawn"; style: string; seed: number }
    | { source: "gpu"; job: string | null; sha256: string | null; model?: string; receipt?: string; explorer?: string; finish?: string }
    | { source: "workers-ai"; model: string; sha256: string | null; finish?: string };
  /** Present when the words came from a chain event: chain id 4663, the tx, its block, the token and the exact amount. */
  source?: ChainSource;
  created: string;
};

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** SHA-256 of some bytes, as lowercase hex (the form sha256sum and Get-FileHash print, case aside). */
export async function sha256Hex(data: ArrayBuffer | Uint8Array | Blob | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data)
    : data instanceof Blob ? new Uint8Array(await data.arrayBuffer())
    : data instanceof Uint8Array ? data : new Uint8Array(data);
  return hex(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
}

export type ReceiptInput = {
  file: string;
  blob: Blob;
  layout: { id: string; variant: string; format: string; width: number; height: number; checks: { name: string; pass: boolean }[] };
  kit: { name: string; colors: string[]; logoSrc: string | null };
  background: Receipt["background"];
  source?: ChainSource | null;
  now?: Date;
};

export async function makeReceipt(i: ReceiptInput): Promise<Receipt> {
  return {
    lumeoReceipt: RECEIPT_VERSION,
    file: i.file,
    sha256: await sha256Hex(i.blob),
    bytes: i.blob.size,
    type: i.blob.type || "application/octet-stream",
    format: { id: i.layout.format, width: i.layout.width, height: i.layout.height },
    layout: { id: i.layout.id, variant: i.layout.variant },
    checks: i.layout.checks.map((c) => ({ name: c.name, pass: c.pass })),
    kit: { name: i.kit.name, colors: i.kit.colors.map((c) => c.toUpperCase()), logoSha256: i.kit.logoSrc ? await sha256Hex(i.kit.logoSrc) : null },
    background: i.background,
    ...(i.source ? { source: i.source } : {}),
    created: (i.now ?? new Date()).toISOString(),
  };
}

/** True when a file's bytes still match its receipt. */
export async function verifyReceipt(r: Pick<Receipt, "sha256" | "bytes">, file: Blob | ArrayBuffer | Uint8Array): Promise<boolean> {
  const size = file instanceof Blob ? file.size : file.byteLength;
  return size === r.bytes && (await sha256Hex(file)) === r.sha256;
}

export const shortHash = (h: string) => `${h.slice(0, 8)}…${h.slice(-8)}`;
export const receiptJson = (r: Receipt | Receipt[]) => JSON.stringify(r, null, 2);
