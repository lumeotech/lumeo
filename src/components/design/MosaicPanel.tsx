"use client";

import { useEffect, useRef, useState } from "react";
import { LuGrip, LuLoaderCircle, LuRefreshCw } from "react-icons/lu";
import { fontOf, paintHex, type Doc, type FrameNode, type MosaicNode } from "@/lib/design/model";
import { addMosaic } from "@/lib/design/mosaic";
import type { Patch } from "@/lib/design/ops";
import { dotsPath, MAX_DOTS, mosaicFields, shortWallet, type Mask, type MosaicFields } from "@/lib/holder-mosaic";
import { readHolders, RECENT_HOURS, type HolderRead } from "@/lib/holder-mosaic-read";
import type { Kit } from "@/lib/kit";
import { FONT_VAR } from "../render";
import { Section, Seg, Swatches } from "./Panels";

/**
 * Holder mosaic (Materials panel): a token's holders read from Robinhood Chain in the browser, drawn as the kit's logo
 * or a word, one dot per wallet. The layer stores dots only; refreshing it reads the new blocks and fills new cells.
 */

const hint = "text-[13px] leading-snug text-muted-foreground";
const line = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";
const main = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-white disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";
const field = "h-9 w-full rounded-lg bg-white/[0.06] px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400/70 max-md:h-11";
const SIDE = 256;
const group = (n: number) => n.toLocaleString("en-US");

/** The shape as a bitmap: the kit logo's ink (its alpha, or what differs from its corner on an opaque file), or a word set in the kit's display face. */
async function shapeMask(kit: Kit, shape: "logo" | "word", word: string): Promise<{ mask: Mask; ratio: number }> {
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  if (shape === "logo") {
    const img = new Image();
    img.src = kit.logo.src;
    await img.decode();
    const ratio = kit.logo.aspect || img.naturalWidth / img.naturalHeight || 1;
    c.width = ratio >= 1 ? SIDE : Math.round(SIDE * ratio); c.height = ratio >= 1 ? Math.round(SIDE / ratio) : SIDE;
    g.drawImage(img, 0, 0, c.width, c.height);
  } else {
    const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[fontOf(kit, "display")]).trim() || "sans-serif";
    const font = `800 160px ${family}`;
    await document.fonts.load(font, word).catch(() => null);
    g.font = font;
    const w = Math.ceil(g.measureText(word).width) + 24;
    c.width = Math.min(1024, w); c.height = 200;
    g.font = font; g.textBaseline = "middle";
    g.fillText(word, 12, 104, c.width - 24);
  }
  const px = g.getImageData(0, 0, c.width, c.height).data, on = new Uint8Array(c.width * c.height);
  for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
  // An opaque logo file (a JPEG, a logo on a square): its ink is what differs from the corner color.
  if (on.reduce((s, v) => s + v, 0) > on.length * 0.92) {
    const d = (i: number) => Math.abs(px[i * 4] - px[0]) + Math.abs(px[i * 4 + 1] - px[1]) + Math.abs(px[i * 4 + 2] - px[2]);
    for (let i = 0; i < on.length; i++) on[i] = d(i) > 90 ? 1 : 0;
  }
  return { mask: { w: c.width, h: c.height, on }, ratio: c.width / c.height };
}

/** The signed-in wallet, if any (the same session the dashboard uses). */
function useWallet() {
  const [wallet, setWallet] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((j: { wallet?: string | null }) => setWallet(j.wallet ?? null)).catch(() => setWallet(null));
  }, []);
  return wallet;
}

function Preview({ kit, f, ratio, label }: { kit: Kit; f: MosaicFields; ratio: number; label: string }) {
  const w = 240, h = Math.round(w / ratio), box = { x: 0, y: 0, w, h };
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${h}`} className="block max-h-44 w-full rounded-md p-3" style={{ background: paintHex(kit, "ground") }}>
      <path d={dotsPath(f.cells, f.dot, box, f.filled, Infinity)} fill={paintHex(kit, "text")} opacity={0.16} />
      <path d={dotsPath(f.cells, f.dot, box, 0, f.filled)} fill={paintHex(kit, "accent")} />
      {f.you !== null && <path d={dotsPath(f.cells, f.dot * 1.35, box, f.you, f.you + 1)} fill={paintHex(kit, "extra")} stroke={paintHex(kit, "text")} strokeWidth={1.5} />}
    </svg>
  );
}

/** What a read says, in one or two lines: how many, which holders, and the signed-in wallet. */
function readLine(r: { holders: number; filled: number; capped: boolean; mode: "all" | "recent"; you: number | null; symbol: string }, wallet: string | null) {
  const who = r.mode === "all" ? `${group(r.holders)} holder${r.holders === 1 ? "" : "s"} of ${r.symbol || "this token"}` : `${group(r.holders)} wallet${r.holders === 1 ? "" : "s"} holding ${r.symbol || "it"}, active in the last ${RECENT_HOURS} hours`;
  const cap = r.capped ? ` The ${group(r.filled)} most recently active are drawn.` : "";
  const you = wallet ? (r.you !== null ? ` You are the ringed dot (${shortWallet(wallet)}).` : ` ${shortWallet(wallet)} is not among them.`) : "";
  return `${who}, one dot each.${cap}${you}`;
}

export default function HolderMosaic({ doc, kit, frame, show }: { doc: Doc; kit: Kit; frame: FrameNode | null; show: (r: { doc: Doc; id: string }, name?: string) => void }) {
  const [token, setToken] = useState("");
  const [shape, setShape] = useState<"logo" | "word">(kit.logo.src ? "logo" : "word");
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [got, setGot] = useState<{ read: HolderRead; fields: MosaicFields; ratio: number; word: string; shape: "logo" | "word" } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const wallet = useWallet();
  const valid = /^0x[0-9a-fA-F]{40}$/.test(token.trim());

  async function read() {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError(null); setGot(null); setBusy(0);
    try {
      const r = await readHolders(token, { signal: ac.signal, onProgress: setBusy });
      const w = (word.trim() || r.token.symbol || "HOLD").slice(0, 24);
      if (!r.holders.length) throw new Error(r.mode === "all" ? "This token has no holders yet." : `No wallet holding it was active in the last ${RECENT_HOURS} hours.`);
      const { mask, ratio } = await shapeMask(kit, shape, w);
      setGot({ read: r, fields: mosaicFields(r.holders, mask, r.token.address, wallet), ratio, word: w, shape });
    } catch (e) {
      if (!ac.signal.aborted) setError((e as Error).message || "The chain could not be read. Try again.");
    } finally {
      if (abort.current === ac) { abort.current = null; setBusy(null); }
    }
  }

  function add() {
    if (!frame || !got) return;
    const { read: r } = got;
    show(addMosaic(doc, kit, frame.id, { token: r.token.address, symbol: r.token.symbol, shape: got.shape, word: got.word, mode: r.mode, block: r.block, at: new Date().toISOString() }, got.fields, got.ratio), "Add holder mosaic");
  }

  return (
    <fieldset className="grid grid-cols-1 gap-2.5 border-t border-white/[0.07] pt-4">
      <legend className="sr-only">Holder mosaic</legend>
      <p className="text-[13px] font-semibold">Holder mosaic</p>
      <p className={hint}>Your token&apos;s holders drawn as your logo or a word, one dot per wallet, in the kit&apos;s colors. Read from Robinhood Chain in your browser; no address or balance is printed.</p>
      <label className="grid gap-1 text-xs text-muted-foreground">Token contract
        <input value={token} onChange={(e) => setToken(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && valid && busy === null) void read(); }}
          placeholder="0x… on Robinhood Chain" spellCheck={false} autoComplete="off" className={`${field} font-mono text-xs`} />
      </label>
      <Seg label="Shape" value={shape} onChange={setShape} options={[["logo", "Logo"], ["word", "Word"]] as const} />
      {shape === "logo" && !kit.logo.src && <p className={hint}>This kit has no logo yet: pick Word, or add a logo to the kit.</p>}
      {shape === "word" && (
        <label className="grid gap-1 text-xs text-muted-foreground">Word
          <input value={word} onChange={(e) => setWord(e.target.value.slice(0, 24))} placeholder={got?.read.token.symbol || "The token's symbol"} className={field} />
        </label>
      )}
      {busy === null
        ? <button type="button" onClick={() => void read()} disabled={!valid || (shape === "logo" && !kit.logo.src)} className={line}><LuGrip aria-hidden="true" />Read holders</button>
        : <button type="button" onClick={() => abort.current?.abort()} className={line} aria-live="polite"><LuLoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Reading · {Math.round(busy * 100)}% · Cancel</button>}
      {got && (
        <div className="grid grid-cols-1 gap-2">
          <Preview kit={kit} f={got.fields} ratio={got.ratio} label={`${got.read.token.symbol || "Token"} holders as ${got.shape === "logo" ? "the kit logo" : got.word}`} />
          <p className="text-xs text-muted-foreground" aria-live="polite">{readLine({ ...got.fields, mode: got.read.mode, symbol: got.read.token.symbol }, wallet)}</p>
          {got.read.mode === "recent" && <p className="text-xs text-muted-foreground">The token&apos;s full history could not be read from this network, so only recently active holders are counted.</p>}
          <button type="button" onClick={add} disabled={!frame} className={main}>{frame ? "Add to the frame" : "Select a frame to add it"}</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-rose-400/[0.08] p-3 text-[13px] text-rose-200">{error}</p>}
      <p className="text-xs text-muted-foreground">At most {group(MAX_DOTS)} dots. A big token shows its most recently active holders.</p>
    </fieldset>
  );
}

/** The selected mosaic's own settings (right panel): its dot color and Refresh, which reads the new blocks. */
export function MosaicProps({ kit, n, onPatch }: { kit: Kit; n: MosaicNode; onPatch: (p: Patch) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const wallet = useWallet();

  async function refresh() {
    setBusy(true); setNote(null);
    try {
      const r = await readHolders(n.token);
      const { mask } = await shapeMask(kit, n.shape, n.word || n.symbol || "HOLD");
      const f = mosaicFields(r.holders, mask, n.token, wallet, n);
      const more = f.filled - n.filled;
      onPatch({ ...f, mode: r.mode, block: r.block, at: new Date().toISOString() } as Patch);
      setNote(more > 0 ? `${group(more)} new holder${more === 1 ? "" : "s"}, ${more === 1 ? "a new dot" : "new dots"} on the shape.` : more < 0 ? `${group(-more)} fewer holders since the last read.` : "No new holders since the last read.");
    } catch (e) {
      setNote((e as Error).message || "The chain could not be read. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Holder mosaic">
      <p className="text-xs text-muted-foreground">{readLine({ ...n, symbol: n.symbol }, wallet)}</p>
      <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Dots</span><Swatches kit={kit} value={n.paint} onPick={(p) => p && onPatch({ paint: p } as Patch)} /></div>
      <button type="button" onClick={() => void refresh()} disabled={busy} className={line}>
        {busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <LuRefreshCw aria-hidden="true" />}{busy ? "Reading new blocks…" : "Refresh holders"}
      </button>
      <p className="text-xs text-muted-foreground" aria-live="polite">{note ?? `Read ${new Date(n.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}, up to block ${group(n.block)}.`}</p>
    </Section>
  );
}
