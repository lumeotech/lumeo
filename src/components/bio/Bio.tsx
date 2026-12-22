"use client";

import { useEffect, useMemo, useState } from "react";
import NextLink from "next/link";
import { LuArrowDown, LuArrowUp, LuCheck, LuExternalLink, LuLink, LuPlus, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bioLink, cleanBio, cleanLink, decodeBio, LAYOUT_LABEL, LAYOUTS, LIMITS, LOGO_BUDGET, linkProblem, QR_LOGO_BUDGET, PATTERN_LABEL, PATTERNS, type Layout, type Pattern, type SharedBio } from "@/lib/bio";
import { colorOf } from "@/lib/kit";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { fitLogo, unpackLogo, type Pixels } from "@/lib/game/link";
import { encodeQr } from "@/lib/qr";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import BioPage from "./BioPage";

const WORDS_KEY = "lumeo.link.words.v1";
type Row = { label: string; url: string };
type Words = { name: string; bio: string; layout: Layout; pattern: Pattern; qr: boolean; links: Row[] };
const NONE: Words = { name: "", bio: "", layout: "stack", pattern: "none", qr: false, links: [{ label: "", url: "" }] };
const read = <T,>(key: string, other: T): T => { try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? other; } catch { return other; } };

/** The logo pixels a link carries, as a picture an <img> can show. */
function pictureOf(px: Pixels): string {
  const c = document.createElement("canvas");
  c.width = px.w; c.height = px.h;
  c.getContext("2d")!.putImageData(new ImageData(px.rgba, px.w, px.h), 0, 0);
  return c.toDataURL("image/png");
}

const Footer = () => (
  <p className="mx-auto mt-12 max-w-md text-center text-[12px] leading-snug opacity-70">
    Made with <NextLink href="/" className="font-semibold underline underline-offset-2">Lumeo</NextLink>. Anyone can make a page like this, and Lumeo has not checked who made it: look at the address under each button before you open it. <a href="/link" className="underline underline-offset-2">Make your own</a>
  </p>
);

/** /link: with nothing after the #, the editor; with a page after the #, that page. */
export default function Bio({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ shared: SharedBio | null; own: boolean } | null>(null);
  useEffect(() => {
    const look = () => { const own = location.hash.length < 2; setFrom({ own, shared: own ? null : decodeBio(location.hash) }); };
    look();
    addEventListener("hashchange", look);
    return () => removeEventListener("hashchange", look);
  }, []);
  const logo = useMemo(() => (from?.shared ? pictureOf(from.shared.logo) : ""), [from]);

  if (!from) return <div className="min-h-svh" />;
  if (from.own) return <>{header}<Maker />{footer}</>;
  if (!from.shared) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link page is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a page from your own brand kit.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/link">Make your own</a></Button>
        </main>
      </>
    );
  }
  return <main><BioPage bio={from.shared.bio} logo={logo} self={location.href} className="min-h-svh"><Footer /></BioPage></main>;
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [all, setAll] = useState<Record<string, Words>>({});
  const [logo, setLogo] = useState<{ kit: string; bytes: Uint8Array } | null>(null);
  const [wrong, setWrong] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* no storage: the ready-made kits are still there */ }
    const list = kitChoices(raw), active = activeKitId(raw);
    setKits(list); setId(list.find((k) => k.id === active)?.id ?? list[0].id); setAll(read(WORDS_KEY, {}));
  }, []);
  const kit = kits.find((k) => k.id === id)?.kit, words: Words = { ...NONE, ...(id ? all[id] : null) }, qrOn = words.qr;

  useEffect(() => {
    if (!kit || !id) return;
    let gone = false;
    setWrong(false);
    openLogo(kit.logo.src).then((src) => { if (!gone) setLogo({ kit: id, bytes: fitLogo((side) => logoPixels(src, side), qrOn ? QR_LOGO_BUDGET : LOGO_BUDGET).bytes }); }).catch(() => { if (!gone) setWrong(true); });
    return () => { gone = true; };
  }, [kit, id, qrOn]);
  const set = (w: Partial<Words>) => { if (!id) return; const next = { ...all, [id]: { ...words, ...w } }; setAll(next); setCopied(false); try { localStorage.setItem(WORDS_KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ } };
  const setRow = (i: number, r: Partial<Row>) => set({ links: words.links.map((l, j) => (j === i ? { ...l, ...r } : l)) });
  const move = (i: number, by: number) => { const l = [...words.links]; [l[i], l[i + by]] = [l[i + by], l[i]]; set({ links: l }); };

  // The preview shows the copy of the logo the link carries, so the brand sees what its visitors will see.
  const picture = useMemo(() => { const px = logo ? unpackLogo(logo.bytes) : null; return px ? pictureOf(px) : ""; }, [logo]);
  const bio = kit && logo?.kit === id ? cleanBio({
    ...words, name: words.name.trim() || kit.name, display: kit.type.display, body: kit.type.text,
    colors: [colorOf(kit, "ground") ?? kit.colors[0].value, colorOf(kit, "accent") ?? kit.colors[1]?.value ?? kit.colors[0].value, colorOf(kit, "text") ?? kit.colors[2]?.value ?? "#FFFFFF"],
    links: words.links.map((l) => ({ label: l.label, url: cleanLink(l.url, "x") })),
  }) : null;
  const link = bio && logo ? bioLink(location.origin, bio, logo.bytes) : "";
  const qrTooLong = useMemo(() => { if (!words.qr || !link) return false; try { encodeQr(link, "L"); return false; } catch { return true; } }, [words.qr, link]);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Put it in your X bio. Anyone who opens it sees your page; nothing is stored." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the page as a visitor and copy the address from there." }); }
  }

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="bg-[#0b0a0a] lg:h-[calc(100svh-4rem)] lg:overflow-y-auto">
        {bio && picture ? <BioPage bio={bio} logo={picture} self={link} className="min-h-[34rem] lg:min-h-full" /> : <div className="grid min-h-[34rem] place-content-center p-6 text-center" role="status">{wrong ? "This kit's logo could not be read. Pick another kit, or add the logo again in Studio." : ""}</div>}
      </div>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">One link<br />for your bio</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">A page with all your links, drawn in your kit: logo, colors and fonts. Every button shows the address it opens, so visitors can tell the real links from a copy.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2"><Label htmlFor="link-name">Name</Label><Input id="link-name" className="h-11" maxLength={LIMITS.name} value={words.name} placeholder={kit?.name} onChange={(e) => set({ name: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="link-bio">One line about it</Label><Input id="link-bio" className="h-11" maxLength={LIMITS.bio} value={words.bio} placeholder="Brand tools for builders" onChange={(e) => set({ bio: e.target.value })} /></div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Links</legend>
          {words.links.map((l, i) => {
            const problem = linkProblem(l.url);
            return (
              <div key={i} className="space-y-2 rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
                <div className="flex gap-1.5">
                  <Input aria-label={`Link ${i + 1} address`} className="h-11 min-w-0 flex-1" inputMode="url" maxLength={LIMITS.url} value={l.url} placeholder={i === 0 ? "@yourproject or x.com/…" : "t.me/…, yoursite.com, docs…"} aria-invalid={!!problem} aria-describedby={problem ? `link-note-${i}` : undefined} onChange={(e) => setRow(i, { url: e.target.value })} />
                  <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Remove link ${i + 1}`} onClick={() => set({ links: words.links.filter((_, j) => j !== i) })}><LuX aria-hidden /></Button>
                </div>
                <div className="flex gap-1.5">
                  <Input aria-label={`Link ${i + 1} button words`} className="h-11 min-w-0 flex-1" maxLength={LIMITS.label} value={l.label} placeholder="Button words (optional)" onChange={(e) => setRow(i, { label: e.target.value })} />
                  <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Move link ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><LuArrowUp aria-hidden /></Button>
                  <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Move link ${i + 1} down`} disabled={i === words.links.length - 1} onClick={() => move(i, 1)}><LuArrowDown aria-hidden /></Button>
                </div>
                {problem && <p id={`link-note-${i}`} className="text-sm text-amber-300">{problem} It stays off the page until then.</p>}
              </div>
            );
          })}
          {words.links.length < LIMITS.links && <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => set({ links: [...words.links, { label: "", url: "" }] })}><LuPlus aria-hidden />Add a link</Button>}
        </fieldset>

        <div className="space-y-2"><p className="text-sm font-medium">Layout</p><Pills label="Layout" value={words.layout} options={LAYOUTS.map((v) => [v, LAYOUT_LABEL[v]] as const)} onChange={(v) => set({ layout: v })} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Pattern</p><Pills label="Pattern" value={words.pattern} options={PATTERNS.map((v) => [v, PATTERN_LABEL[v]] as const)} onChange={(v) => set({ pattern: v })} /></div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-orange-500" checked={words.qr} onChange={(e) => set({ qr: e.target.checked })} />Show a QR code of the page at the bottom</label>

        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the page's link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it as a visitor</a> : <span>Open it as a visitor</span>}</Button>
          {link && <p className="text-[13px] leading-relaxed text-muted-foreground">The whole page is inside the link, {link.length.toLocaleString("en-US")} characters long, and nothing is uploaded or stored. To change it later, edit here and put the new link in your bio. Swap and chart pages are left off.</p>}
          {qrTooLong && <p className="text-sm text-amber-300">This link is too long for a QR code, so the page shows none. A flat logo or fewer links makes it shorter.</p>}
        </div>
      </div>
    </main>
  );
}
