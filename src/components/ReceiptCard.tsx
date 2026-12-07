"use client";

import { useRef } from "react";
import { LuClipboardCopy, LuFileCheck2, LuFileDown, LuReceipt } from "react-icons/lu";
import { toast } from "sonner";
import { receiptJson, sha256Hex, shortHash, type Receipt } from "@/lib/receipt";
import { saveBlob } from "./export";

/**
 * The receipt of the last export: the SHA-256 of each file's bytes, with copy, save and check. "Check a file" hashes
 * a file in the browser and says whether it matches one of these receipts byte for byte.
 */
export default function ReceiptCard({ items, zip }: { items: Receipt[]; zip: string | null }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const one = items.length === 1 ? items[0] : null;

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(one ? one.sha256 : items.map((r) => `${r.sha256}  ${r.file}`).join("\n"));
      toast.success(one ? "SHA-256 copied" : "Hashes copied", { description: "Compare with sha256sum, shasum -a 256 or Get-FileHash." });
    } catch {
      toast.error("Could not copy.");
    }
  }

  async function check(file: File | undefined) {
    if (!file) return;
    const h = await sha256Hex(file);
    const hit = items.find((r) => r.sha256 === h && r.bytes === file.size);
    if (hit) toast.success("Matches the receipt", { description: `${hit.file} · ${shortHash(h)} · ${hit.checks.filter((c) => c.pass).length} of ${hit.checks.length} checks passed` });
    else toast.error("No receipt matches this file", { description: `SHA-256 ${shortHash(h)}: it is not a file from this export, or it was changed.` });
  }

  return (
    <div className="space-y-2 rounded-2xl bg-emerald-400/[0.05] p-3 ring-1 ring-emerald-400/20">
      <div className="flex items-center gap-2">
        <LuReceipt className="size-4 shrink-0 text-emerald-300" />
        <p className="text-xs font-medium">{one ? "Receipt" : `Receipts for ${items.length} files`}</p>
        <span className="ml-auto font-mono text-[10px] text-emerald-300">SHA-256</span>
      </div>
      {one ? (
        <p className="truncate font-mono text-[11px] text-muted-foreground" title={one.sha256}>{shortHash(one.sha256)} · {one.checks.filter((c) => c.pass).length}/{one.checks.length} checks</p>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted-foreground">Every file in {zip ?? "the ZIP"} has its hash in <span className="font-mono">receipts.json</span>, inside the same ZIP.</p>
      )}
      <div className="grid grid-cols-3 gap-1">
        <ReceiptButton label="Copy" onClick={() => void copyHash()}><LuClipboardCopy className="size-3.5" /></ReceiptButton>
        <ReceiptButton label="Save" onClick={() => saveBlob(new Blob([receiptJson(one ?? items)], { type: "application/json" }), `${(one?.file ?? zip ?? "lumeo").replace(/\.[a-z0-9]+$/i, "")}.receipt.json`)}><LuFileDown className="size-3.5" /></ReceiptButton>
        <ReceiptButton label="Check a file" onClick={() => fileRef.current?.click()}><LuFileCheck2 className="size-3.5" /></ReceiptButton>
      </div>
      <input ref={fileRef} type="file" aria-label="Check a file against the receipt" className="sr-only" onChange={(e) => { void check(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

function ReceiptButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground">
      {children}{label}
    </button>
  );
}
