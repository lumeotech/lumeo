"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuUpload } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { logoColors } from "@/lib/embroider";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "@/lib/game/link";
import { palette, type FontKey } from "@/lib/kit";
import { markOf, type Mark } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { logoImage } from "./logo-image";
import { logoPixels, openLogo } from "./play/piece";

/** The logo a maker page works on: a kit's, an uploaded one in its own colors, or the one a share link carried. */
type Source = { key: string; name: string; logo: string | Pixels; colors: string[] | null; display: FontKey; id?: string; title?: string; packed?: string };
export type KitLogo = { source: Source; colors: string[]; mark: Mark | null };
export type Shared = { id: string } | { packed: string };

const MAX_UPLOAD = 8 * 1024 * 1024;
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/** `read` says what the address asks for. `logo` is null while the logo is being read; `share(title)` is what a link has to carry. */
export function useKitLogo(read: () => { kit: string | null; packed: string | null }) {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<Source | null>(null);
  const [upload, setUpload] = useState<Source | null>(null);
  const [broken, setBroken] = useState(false);
  const [logo, setLogo] = useState<KitLogo | null>(null);
  const [bytes, setBytes] = useState<{ key: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw), want = read();
    setKits(list);
    setId((list.find((k) => k.id === want.kit) ?? list.find((k) => k.id === activeKitId(raw)) ?? list[0]).id);
    if (!want.packed) return;
    const s = decodeGame(want.packed);
    if (s) setLinked({ key: `link:${want.packed.slice(-32)}`, name: s.game.name, logo: s.logo, colors: s.game.colors, display: s.game.display, title: s.game.title === s.game.name ? "" : s.game.title, packed: want.packed });
    else setBroken(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null;
  const source = useMemo<Source | null>(() => upload ?? linked ?? (choice && { key: choice.id, name: choice.kit.name, logo: choice.kit.logo.src, colors: palette(choice.kit), display: choice.kit.type.display, ...(choice.own ? {} : { id: choice.id }) }), [upload, linked, choice]);

  useEffect(() => {
    if (!source) return;
    let gone = false;
    logoImage(source.logo).catch(() => null).then((img) => {
      if (gone) return;
      const mark = img && markOf(img, source.colors ?? logoColors(img, 4));
      setLogo({ source, colors: source.colors ?? mark?.colors ?? [], mark });
      // The link carries the logo as it was cut out, without the plate it may have come on.
      if (img) void openLogo({ w: img.w, h: img.h, rgba: new Uint8ClampedArray(img.rgba) }).then((src) => { if (!gone) setBytes({ key: source.key, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); });
    });
    return () => { gone = true; };
  }, [source]);

  const now = logo?.source === source ? logo : null;
  function share(title = "", always = false): Shared | null {
    if (!now?.mark) return null;
    if (now.source.id && !always) return { id: now.source.id };
    if (bytes?.key !== now.source.key) return null;
    // A link carries three or four colors: a logo with fewer repeats its last one.
    const colors = [...now.colors, ...Array(3).fill(now.colors.at(-1))].slice(0, Math.max(3, Math.min(4, now.colors.length)));
    const game = cleanGame({ name: now.source.name, title: title || now.source.name, message: "", url: "", colors, display: now.source.display, body: "text", scene: null });
    return game && { packed: encodeGame(game, bytes.bytes) };
  }
  function file(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return void toast.error("Use a PNG, JPG, WebP or SVG file.");
    if (f.size > MAX_UPLOAD) return void toast.error("That file is over 8 MB. Use a smaller logo file.");
    const r = new FileReader();
    r.onload = () => setUpload({ key: `up:${f.name}:${f.size}:${f.lastModified}`, name: f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Logo", logo: String(r.result), colors: null, display: "display" });
    r.onerror = () => toast.error("The file could not be read.");
    r.readAsDataURL(f);
  }
  return { kits, id, logo: now, source, linked, upload, broken, share, file, pick: (v: string) => { setId(v); setUpload(null); setLinked(null); } };
}

export function LogoPicker({ of, label = "Logo" }: { of: ReturnType<typeof useKitLogo>; label?: string }) {
  const input = useRef<HTMLInputElement>(null), { kits, id, linked, upload } = of;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={of.pick} align="end" className="h-11 w-full px-3 text-sm" />
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { of.file(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex gap-2">
        <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => input.current?.click()}><LuUpload aria-hidden />{upload ? "Upload another" : "Upload a logo"}</Button>
        {(upload || linked) && id && <Button variant="ghost" className="h-11 rounded-full" onClick={() => of.pick(id)}>Use the kit&apos;s</Button>}
      </div>
      {upload ? <p className="text-[13px] text-muted-foreground">Using {upload.name}, in its own colors. It stays in this browser.</p> : linked ? <p className="text-[13px] text-muted-foreground">Using the logo from the link.</p> : null}
    </div>
  );
}

/** Live's Pills, copied: importing them from live/Live pulls that whole studio (and its video stack) into the page. */
export function Pills<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium" aria-hidden>{label}</p>
      <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} disabled={disabled} onClick={() => onChange(v)}
            className={cn("min-w-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
        ))}
      </div>
    </div>
  );
}
