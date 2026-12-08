"use client";

import { useState } from "react";
import { LuFileCheck2, LuFileX2, LuUpload } from "react-icons/lu";
import { sha256Hex, shortHash, type Receipt } from "@/lib/receipt";
import { cn } from "@/lib/utils";

/**
 * "Check a file" on a proof page. Drop the image and its Lumeo receipt (.receipt.json): the image's SHA-256 must be
 * the receipt's, and the receipt's source must be this transaction with this exact amount. Everything runs in the
 * browser; nothing is uploaded. X recompresses images, so a file saved from X will not match: the link is the proof
 * that survives posting, this check is for the original file.
 */
type Verdict = { ok: boolean; lines: string[] };

export default function CheckFile({ tx, exacts }: { tx: string; exacts: string[] }) {
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [over, setOver] = useState(false);

  async function check(files: File[]) {
    const receiptFile = files.find((f) => /\.json$/i.test(f.name) || f.type === "application/json");
    const image = files.find((f) => f !== receiptFile);
    if (!image) return setVerdict({ ok: false, lines: ["Drop the image file, with its .receipt.json if you have it."] });
    const hash = await sha256Hex(image);
    if (!receiptFile) {
      return setVerdict({ ok: false, lines: [`${image.name}: SHA-256 ${shortHash(hash)}.`, "Drop its .receipt.json too, to compare it with this transaction."] });
    }
    let parsed: Receipt | Receipt[];
    try { parsed = JSON.parse(await receiptFile.text()); } catch { return setVerdict({ ok: false, lines: ["That receipt is not valid JSON."] }); }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const r = list.find((x) => x?.sha256 === hash);
    if (!r) return setVerdict({ ok: false, lines: [`${image.name} does not match the receipt: its SHA-256 is ${shortHash(hash)}.`, "The file was changed after export, or it is another file (a copy saved from X is recompressed and never matches)."] });
    const lines = [`File matches the receipt byte for byte (${shortHash(hash)}).`];
    const s = r.source;
    if (!s) return setVerdict({ ok: false, lines: [...lines, "But the receipt names no transaction: its words were typed, not read from the chain."] });
    if (s.tx.toLowerCase() !== tx.toLowerCase()) return setVerdict({ ok: false, lines: [...lines, `But the receipt points to another transaction (${s.tx.slice(0, 10)}…).`] });
    if (!exacts.includes(s.exact)) return setVerdict({ ok: false, lines: [...lines, `But the receipt's amount (${s.exact}) is not this transaction's.`] });
    setVerdict({ ok: true, lines: [...lines, "The receipt points to this transaction and its exact amount.", `${r.checks.filter((c) => c.pass).length} of ${r.checks.length} brand checks passed at export.`] });
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void check([...e.dataTransfer.files]); }}
        className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed p-6 text-center transition", over ? "border-orange-400/70 bg-orange-400/5" : "border-white/15 bg-white/[0.02] hover:border-white/30")}
      >
        <LuUpload className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="text-sm font-medium">Drop the image and its .receipt.json</span>
        <span className="text-xs text-muted-foreground">Checked in your browser. Nothing is uploaded.</span>
        <input type="file" multiple accept="image/*,.json,application/json" className="sr-only" aria-label="Check a file against this transaction" onChange={(e) => void check([...(e.target.files ?? [])])} />
      </label>
      {verdict && (
        <div role="status" className={cn("flex gap-3 rounded-2xl p-4 text-sm ring-1", verdict.ok ? "bg-emerald-400/[0.06] ring-emerald-400/25" : "bg-amber-400/[0.06] ring-amber-400/25")}>
          {verdict.ok ? <LuFileCheck2 className="mt-0.5 size-4 shrink-0 text-emerald-300" /> : <LuFileX2 className="mt-0.5 size-4 shrink-0 text-amber-300" />}
          <div className="space-y-1">{verdict.lines.map((l) => <p key={l}>{l}</p>)}</div>
        </div>
      )}
    </div>
  );
}
