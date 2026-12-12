import { decodeTrades } from "./pnl.ts";

/**
 * /check: reading the proof QR out of an image. Pure helpers (the decoding itself runs in the browser with jsQR):
 * which link a code may point to, and the regions of an image worth trying when the whole frame does not decode.
 */

/**
 * The transaction a decoded QR points to, or null when the code is not a Lumeo proof link. Only
 * https://lumeo.technology/p/<tx> (or www.) with a full transaction hash counts; anything else is never followed.
 */
export function proofTxFromQr(data: string): string | null {
  let u: URL;
  try { u = new URL(data.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/^(www\.)?lumeo\.technology$/i.test(u.hostname) || u.port || u.username || u.password || u.search || u.hash) return null;
  const m = /^\/p\/(0x[0-9a-fA-F]{64})\/?$/.exec(u.pathname);
  return m ? m[1].toLowerCase() : null;
}

/** The trades a PnL card's QR points to (https://lumeo.technology/p/pnl/<code>), or null for any other code. */
export function pnlTradesFromQr(data: string): string[] | null {
  let u: URL;
  try { u = new URL(data.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/^(www\.)?lumeo\.technology$/i.test(u.hostname) || u.port || u.username || u.password || u.search || u.hash) return null;
  const m = /^\/p\/pnl\/([A-Za-z0-9_-]+)\/?$/.exec(u.pathname);
  return m ? decodeTrades(m[1]) : null;
}

/** For a QR that is not a proof link: only its host, for a message like "this code points to example.com". */
export function qrHost(data: string): string | null {
  try {
    const u = new URL(data.trim());
    return /^https?:$/.test(u.protocol) ? u.hostname : null;
  } catch {
    return null;
  }
}

export type Region = { x: number; y: number; w: number; h: number; scale: number };

/**
 * Where to look, in order: the whole image (scaled to at most `maxSide`), then the corners and the bottom middle
 * where Lumeo places the code (a busy screenshot can hide it from a whole-frame search), each enlarged when small so a
 * module is a few pixels wide.
 */
export function regionsFor(width: number, height: number, maxSide = 1800): Region[] {
  const fit = (w: number, h: number) => Math.min(maxSide / Math.max(w, h), Math.max(1, 900 / Math.max(w, h)), 3);
  const out: Region[] = [{ x: 0, y: 0, w: width, h: height, scale: fit(width, height) }];
  const hw = Math.ceil(width * 0.55), hh = Math.ceil(height * 0.55);
  const parts: [number, number, number, number][] = [
    [width - hw, height - hh, hw, hh], // bottom right
    [width - hw, 0, hw, hh], // top right
    [Math.floor((width - hw) / 2), height - hh, hw, hh], // bottom middle
    [0, height - hh, hw, hh], // bottom left
    [0, 0, hw, hh], // top left
  ];
  for (const [x, y, w, h] of parts) out.push({ x, y, w, h, scale: fit(w, h) });
  return out;
}
