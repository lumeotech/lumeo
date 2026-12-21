"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LuCheck, LuExternalLink, LuLink } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, cleanUrl, decodeGame, encodeGame, fitLogo, LIMITS, LOGO_BYTES, unpackLogo, type Shared } from "@/lib/game/link";
import GameStage from "./GameStage";
import { logoPixels, openLogo } from "./piece";

const WORDS_KEY = "lumeo.play.words.v1";
type Words = { title: string; message: string; url: string };
const NONE: Words = { title: "", message: "", url: "" };
const read = <T,>(key: string, other: T): T => { try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? other; } catch { return other; } };

/** /play: with nothing after the #, your own kit as a game and what you can set about it; with a game after the #, that game. */
export default function Play({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ shared: Shared | null; own: boolean } | null>(null);
  useEffect(() => {
    const look = () => { const own = location.hash.length < 2; setFrom({ own, shared: own ? null : decodeGame(location.hash) }); };
    look();
    addEventListener("hashchange", look);
    return () => removeEventListener("hashchange", look);
  }, []);

  if (!from) return <div className="min-h-svh" />;
  if (from.own) return <>{header}<Maker />{footer}</>;
  if (!from.shared) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This game link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a game from your own brand.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/play">Make your own</a></Button>
        </main>
      </>
    );
  }
  return (
    <main>
      <h1 className="sr-only">{from.shared.game.title}</h1>
      <GameStage shared={from.shared} className="h-svh">
        <p className="mt-6 max-w-[calc(100%-3.5rem)] text-[13px] leading-snug opacity-85">Made with <Link href="/" className="font-semibold underline underline-offset-2">Lumeo</Link>. Anyone can make a game like this; Lumeo has not checked who made it. <a href="/play" className="underline underline-offset-2">Make your own</a></p>
      </GameStage>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [all, setAll] = useState<Record<string, Words>>({});
  const [logo, setLogo] = useState<{ kit: string; bytes: Uint8Array; side: number; colors: number } | null>(null);
  const [wrong, setWrong] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* no storage: the ready-made kits are still there */ }
    const list = kitChoices(raw), active = activeKitId(raw);
    setKits(list); setId(list.find((k) => k.id === active)?.id ?? list[0].id); setAll(read(WORDS_KEY, {}));
  }, []);
  const kit = kits.find((k) => k.id === id)?.kit, words = { ...NONE, ...(id ? all[id] : null) };

  useEffect(() => {
    if (!kit || !id) return;
    let gone = false;
    setWrong(false);
    openLogo(kit.logo.src).then((src) => { if (!gone) setLogo({ kit: id, ...fitLogo((side) => logoPixels(src, side)) }); }).catch(() => { if (!gone) setWrong(true); });
    return () => { gone = true; };
  }, [kit, id]);
  const set = (w: Partial<Words>) => { if (!id) return; const next = { ...all, [id]: { ...words, ...w } }; setAll(next); setCopied(false); try { localStorage.setItem(WORDS_KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ } };

  // The page plays the copy of the logo the link carries, so the brand sees what its community will see.
  const pixels = useMemo(() => (logo ? unpackLogo(logo.bytes) : null), [logo]);
  const game = kit && logo?.kit === id ? cleanGame({ name: kit.name, ...words, colors: kit.colors.map((c) => c.value), display: kit.type.display, body: kit.type.text, scene: kit.scene }) : null;
  const link = game && logo ? `${location.origin}/play#${encodeGame(game, logo.bytes)}` : "";
  const badUrl = !!words.url.trim() && !cleanUrl(words.url);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Anyone who opens it can play. No account needed." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the game as a player and copy the address from there." }); }
  }

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      {game && pixels ? <GameStage shared={{ game, logo: pixels }} className="h-[max(34rem,calc(100svh-7rem))] lg:h-[calc(100svh-4rem)]" /> : <div className="grid h-[max(34rem,calc(100svh-7rem))] place-content-center p-6 text-center lg:h-[calc(100svh-4rem)]" role="status">{wrong ? "This kit's logo could not be read. Pick another kit, or add the logo again in Studio." : ""}</div>}
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your brand,<br />as a game</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo flies at a wall, and only the opening cut in its own shape lets it through. The colors, the light and the walls come from your kit.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2"><Label htmlFor="play-title">Title</Label><Input id="play-title" className="h-11" maxLength={LIMITS.title} value={words.title} placeholder={kit?.name} onChange={(e) => set({ title: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="play-message">Message at the end</Label><Input id="play-message" className="h-11" maxLength={LIMITS.message} value={words.message} placeholder="Version 2 is out on Friday" onChange={(e) => set({ message: e.target.value })} /></div>
        <div className="space-y-2">
          <Label htmlFor="play-url">Link at the end</Label>
          <Input id="play-url" className="h-11" inputMode="url" maxLength={LIMITS.url} value={words.url} placeholder="yoursite.com" aria-invalid={badUrl} aria-describedby={badUrl ? "play-url-note" : undefined} onChange={(e) => set({ url: e.target.value })} />
          {badUrl && <p id="play-url-note" className="text-sm text-amber-300">Use a web address that starts with https. Until then the game has no link.</p>}
        </div>
        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the game's link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it as a player</a> : <span>Open it as a player</span>}</Button>
          {logo && <p className="text-[13px] leading-relaxed text-muted-foreground">The whole game is inside the link, {link.length.toLocaleString("en-US")} characters long, and nothing is uploaded. It carries a copy of your logo {logo.side} pixels wide{logo.colors < 16 ? ` in ${logo.colors} colors` : ""}{logo.bytes.length > LOGO_BYTES[0] ? ". This logo is detailed like a photo, so the link is long and some chat apps may cut it; a flat logo gives a shorter one" : ""}.{pixels && pixels.w > pixels.h * 2.5 ? " A wide logo looks small in the game; a kit with only the symbol plays better." : ""}</p>}
        </div>
      </div>
    </main>
  );
}
