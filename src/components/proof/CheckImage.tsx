"use client";

import jsQR from "jsqr";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LuExternalLink, LuImageUp, LuLoaderCircle, LuScanLine, LuShieldCheck, LuShieldQuestion, LuTriangleAlert } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_CHAIN, isTxHash } from "@/lib/agent";
import { proofTxFromQr, qrHost, regionsFor } from "@/lib/check";
import { proofPath, type Proof, type ProofEvent } from "@/lib/proof";
import { cn } from "@/lib/utils";

/**
 * /check: drop, paste or pick a screenshot of a Lumeo visual (from X, a chat, anywhere). The browser finds the proof
 * QR (jsQR), accepts only a lumeo.technology/p/<tx> link, reads that transaction and shows what the chain says next to
 * the image, so anyone can compare the figure. The image never leaves the browser; only the tx hash is sent.
 */

type Found = { tx: string; box: { x: number; y: number }[] };
type State =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "none" }
  | { step: "other"; host: string | null }
  | { step: "proof"; found: Found; proof: Proof | null; error: string | null };

const verb = (e: ProofEvent) => (e.kind === "burn" ? "burned" : "minted");
const utc = (t: number) => new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

async function loadBitmap(file: Blob): Promise<{ src: CanvasImageSource; width: number; height: number }> {
  if ("createImageBitmap" in window) {
    const b = await createImageBitmap(file);
    return { src: b, width: b.width, height: b.height };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return { src: img, width: img.naturalWidth, height: img.naturalHeight };
}

/** Tries the whole image, then the corners, each at a scale where a module is a few pixels; the first code wins. */
async function findQr(file: Blob): Promise<{ data: string; box: { x: number; y: number }[]; width: number; height: number } | null> {
  const bmp = await loadBitmap(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  for (const [i, r] of regionsFor(bmp.width, bmp.height).entries()) {
    const w = Math.max(1, Math.round(r.w * r.scale)), h = Math.max(1, Math.round(r.h * r.scale));
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = r.scale < 1;
    ctx.drawImage(bmp.src, r.x, r.y, r.w, r.h, 0, 0, w, h);
    const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: i === 0 ? "attemptBoth" : "dontInvert" });
    if (code?.data) {
      const l = code.location;
      const box = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map((p) => ({ x: r.x + p.x / r.scale, y: r.y + p.y / r.scale }));
      return { data: code.data, box, width: bmp.width, height: bmp.height };
    }
    await nextFrame(); // keep the page responsive between tries
  }
  return null;
}

export default function CheckImage() {
  const [state, setState] = useState<State>({ step: "idle" });
  const [image, setImage] = useState<{ url: string; width: number; height: number } | null>(null);
  const [over, setOver] = useState(false);
  const [manual, setManual] = useState("");
  const urlRef = useRef<string | null>(null);

  async function check(file: File | Blob | undefined) {
    if (!file || !file.type.startsWith("image/")) return setState({ step: "none" });
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    setImage({ url, width: 0, height: 0 });
    setState({ step: "reading" });
    try {
      const qr = await findQr(file);
      if (!qr) return setState({ step: "none" });
      setImage({ url, width: qr.width, height: qr.height });
      const tx = proofTxFromQr(qr.data);
      if (!tx) return setState({ step: "other", host: qrHost(qr.data) });
      const found = { tx, box: qr.box };
      setState({ step: "proof", found, proof: null, error: null });
      const r = await fetch(`/api/proof/${tx}`);
      const j = await r.json();
      setState({ step: "proof", found, proof: r.ok ? (j as Proof) : null, error: r.ok ? null : (j.error ?? `answered ${r.status}`) });
    } catch {
      setState({ step: "none" });
    }
  }

  // Paste a screenshot anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) void check(item.getAsFile() ?? undefined);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const proof = state.step === "proof" ? state.proof : null;
  const box = state.step === "proof" ? state.found.box : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div className="space-y-4">
        <label
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void check([...e.dataTransfer.files].find((f) => f.type.startsWith("image/"))); }}
          className={cn("relative flex min-h-[280px] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border border-dashed p-4 text-center transition", over ? "border-orange-400/70 bg-orange-400/5" : "border-white/15 bg-card hover:border-white/30")}
        >
          {image ? (
            <span className="relative block w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt="The image being checked" className="block h-auto w-full rounded-2xl" />
              {box && image.width > 0 && (
                <svg viewBox={`0 0 ${image.width} ${image.height}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                  <polygon points={box.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#34d399" strokeWidth={Math.max(3, image.width / 300)} strokeLinejoin="round" />
                </svg>
              )}
            </span>
          ) : (
            <>
              <LuImageUp className="size-7 text-muted-foreground" aria-hidden="true" />
              <span className="text-base font-semibold">Drop a screenshot, paste it, or pick one</span>
              <span className="max-w-sm text-sm text-muted-foreground">A visual made from a transaction, saved or screenshotted from X or anywhere else. A photo of a screen works too.</span>
            </>
          )}
          <input type="file" accept="image/*" className="sr-only" aria-label="Pick an image to check" onChange={(e) => void check(e.target.files?.[0])} />
        </label>
        <p className="text-xs text-muted-foreground">Read in your browser: the image is not uploaded. Only the transaction hash in its code is sent, to read the chain.</p>
      </div>

      <div className="space-y-4" aria-live="polite">
        {state.step === "idle" && (
          <section className="space-y-3 rounded-3xl bg-card p-5 text-sm ring-1 ring-white/10">
            <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase"><LuScanLine className="size-3.5" />How it works</p>
            <p>Visuals Lumeo makes from a transaction carry a small QR code. It holds the address of the proof page for that transaction.</p>
            <p>This page finds the code, reads that transaction from {AGENT_CHAIN.name} and shows the figure the image must read. Then you compare.</p>
            <p className="text-muted-foreground">A phone camera can open the same proof page straight from the screen. On a computer, open the image full size before you take the screenshot.</p>
          </section>
        )}
        {state.step === "reading" && (
          <section className="flex items-center gap-2 rounded-3xl bg-card p-5 text-sm ring-1 ring-white/10"><LuLoaderCircle className="size-4 animate-spin" />Looking for the proof code…</section>
        )}
        {state.step === "none" && (
          <section className="space-y-2 rounded-3xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">
            <p className="flex items-center gap-2 font-semibold"><LuShieldQuestion className="size-4 text-amber-300" />No proof code found</p>
            <p className="text-muted-foreground">Try a sharper or larger screenshot (open the image full size first), or crop closer to the code. Visuals made before the code was added carry the proof line instead (&ldquo;Checked on {AGENT_CHAIN.name}: lumeo.technology/p/…&rdquo;): paste its transaction below.</p>
            <p className="text-muted-foreground">No code and no proof line means the figure on the image was not checked by Lumeo.</p>
          </section>
        )}
        {state.step === "other" && (
          <section className="space-y-2 rounded-3xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">
            <p className="flex items-center gap-2 font-semibold"><LuTriangleAlert className="size-4 text-amber-300" />Not a Lumeo proof code</p>
            <p className="text-muted-foreground">This code points {state.host ? <>to <span className="font-mono text-foreground">{state.host}</span></> : "somewhere else"}, not to a proof page on lumeo.technology. Lumeo does not open it, and it proves nothing about the figure.</p>
          </section>
        )}
        {state.step === "proof" && (
          <section className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-emerald-400/25">
            <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck className="size-3.5" />Proof code found</p>
            <p className="text-xs text-muted-foreground">It points to transaction <span className="font-mono text-foreground">{state.found.tx.slice(0, 10)}…{state.found.tx.slice(-4)}</span>. Read from {AGENT_CHAIN.name} just now:</p>
            {state.error && <p className="rounded-2xl bg-amber-400/[0.06] p-3 text-sm ring-1 ring-amber-400/25">{state.error}</p>}
            {!proof && !state.error && <p className="flex items-center gap-2 text-sm"><LuLoaderCircle className="size-4 animate-spin" />Reading the chain…</p>}
            {proof && proof.events.length === 0 && <p className="text-sm">That transaction has no burn or mint of a token, so no figure on this image can be right.</p>}
            {proof?.events.map((e) => (
              <div key={e.id} className="space-y-3">
                <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/10">
                  <p className="text-xs text-muted-foreground">The figure on this image must read</p>
                  <p className="mt-1 font-heading text-3xl font-extrabold tracking-tight">{e.mustRead}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{verb(e)}. If the image shows any other number, the image is wrong.</p>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Exact</dt><dd className="font-mono break-all text-right">{e.exact}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Token</dt><dd className="truncate text-right">{e.token.name || "Unnamed"} <span className="font-mono text-muted-foreground">{e.token.address.slice(0, 8)}…{e.token.address.slice(-4)}</span></dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Block</dt><dd className="font-mono">{e.block.toLocaleString("en-US")}{proof.time ? ` · ${utc(proof.time)}` : ""}</dd></div>
                </dl>
                <div className="flex flex-wrap gap-3 text-xs">
                  <Link href={proofPath(e.tx)} className="inline-flex items-center gap-1 text-emerald-300 underline underline-offset-4"><LuShieldCheck className="size-3.5" />Proof page</Link>
                  <a href={e.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-4">Explorer<LuExternalLink className="size-3" /></a>
                </div>
              </div>
            ))}
            <p className="text-[11px] leading-relaxed text-muted-foreground">The code is a pointer, not a signature: anyone can copy it onto another image. What counts is the comparison: the number on the image against the number on the chain.</p>
          </section>
        )}

        <section className="space-y-2 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/10">
          <label htmlFor="check-tx" className="text-xs text-muted-foreground">Or open a proof by transaction hash</label>
          <div className="flex gap-2">
            <Input id="check-tx" value={manual} spellCheck={false} onChange={(e) => setManual(e.target.value.trim())} placeholder="0x… transaction hash" className="h-10 border-0 bg-white/[0.05] font-mono text-xs ring-1 ring-white/10" />
            <Button asChild={isTxHash(manual)} disabled={!isTxHash(manual)} className="h-10 rounded-full">
              {isTxHash(manual) ? <Link href={proofPath(manual)}>Open</Link> : <span>Open</span>}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
