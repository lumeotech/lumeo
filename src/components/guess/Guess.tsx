"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { LuArrowRight, LuCheck, LuCopy, LuForward, LuLoaderCircle, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dailyOrder, dayNumber, guessPool, isRight, liveStreak, MAX_GUESSES, msToNextDay, nextStats, NO_STATS, revealFor, shareText, STEP_NAMES, suggest, type Stats } from "@/lib/guess";
import { mapHref, mapNote, type MapHub } from "@/lib/map";
import { cn } from "@/lib/utils";
import { drawReveal, loadLogo, readLogo, type Logo } from "./draw";

const GAME_KEY = "lumeo-guess-game";
const STATS_KEY = "lumeo-guess-stats";
type Saved = { day: number; slug: string; guesses: string[] };

const read = <T,>(key: string, other: T): T => { try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? other; } catch { return other; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* kept until the page closes */ } };
const logoSrc = (slug: string) => `/api/chain-hub/${slug}/logo`;
const clock = (ms: number) => [Math.floor(ms / 3_600_000), Math.floor(ms / 60_000) % 60, Math.floor(ms / 1000) % 60].map((n) => String(n).padStart(2, "0")).join(":");

export default function Guess({ header, footer }: { header: ReactNode; footer: ReactNode }) {
  const [hubs, setHubs] = useState<MapHub[] | null>(null);
  const [failed, setFailed] = useState("");
  const [answer, setAnswer] = useState<MapHub | null>(null);
  const [logo, setLogo] = useState<Logo | null>(null);
  // The day comes from this browser's clock after mount, so the server's render (its own clock) never disagrees with it.
  const [day, setDay] = useState<number | null>(null);
  useEffect(() => setDay(dayNumber(new Date())), []);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats>(NO_STATS);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const listId = useId();

  // The list (names, kit colors, claimed or not; no market figures), then today's logo: the first in the day's order that loads.
  useEffect(() => {
    if (day === null) return;
    let gone = false;
    (async () => {
      try {
        const r = await fetch("/api/map");
        if (!r.ok) throw new Error();
        const all = ((await r.json()) as { hubs: MapHub[] }).hubs;
        const saved = read<Saved | null>(GAME_KEY, null);
        const order = dailyOrder(guessPool(all), day);
        const kept = saved?.day === day ? order.find((h) => h.slug === saved.slug) : undefined;
        for (const h of kept ? [kept, ...order.slice(0, 8)] : order.slice(0, 8)) {
          try {
            const l = readLogo(await loadLogo(logoSrc(h.slug)), h.slug);
            if (gone) return;
            setHubs(all); setAnswer(h); setLogo(l); setStats(read(STATS_KEY, NO_STATS));
            setGuesses(saved?.day === day && saved.slug === h.slug ? saved.guesses : []);
            return;
          } catch { /* no logo, a wordmark or a bare plate: the next in today's order stands in, the same for everyone */ }
        }
        if (!gone) setFailed(order.length ? "Today's logo could not be loaded. Try again in a minute." : "There are no Hub logos to guess yet.");
      } catch { if (!gone) setFailed("The Hub list is not reachable right now. Try again in a minute."); }
    })();
    return () => { gone = true; };
  }, [day]);

  const won = !!answer && guesses.some((g) => isRight(g, answer));
  const over = won || guesses.length >= MAX_GUESSES;
  const wrong = guesses.length - Number(won);
  const reveal = revealFor(wrong, over);

  useEffect(() => { if (logo && canvas.current) drawReveal(canvas.current, logo, reveal, canvas.current.clientWidth || 320); }, [logo, reveal.stage, reveal.tiles]); // reveal is rebuilt each render; its fields are what change

  useEffect(() => {
    if (!over) return;
    const tick = () => setLeft(msToNextDay(new Date()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [over]);

  const options = useMemo(() => (hubs ? suggest(hubs, query).filter((n) => !guesses.some((g) => g && g.toLowerCase() === n.toLowerCase())) : []), [hubs, query, guesses]);

  function play(name: string) {
    if (!answer || over || day === null) return;
    const next = [...guesses, name];
    setGuesses(next); setQuery(""); setOpen(false); setActive(0);
    write(GAME_KEY, { day, slug: answer.slug, guesses: next } satisfies Saved);
    const done = isRight(name, answer) || next.length >= MAX_GUESSES;
    if (done) { const s = nextStats(read(STATS_KEY, NO_STATS), day, isRight(name, answer)); setStats(s); write(STATS_KEY, s); }
    else if (name) toast(`Not ${name}`, { description: "A little more of the logo shows." });
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter" && options[active]) { e.preventDefault(); play(options[active]); }
  }

  async function share() {
    if (!answer || day === null) return;
    try { await navigator.clipboard.writeText(shareText(day, guesses, answer)); toast.success("Result copied", { description: "The grid only. It never names the logo." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  const streak = day === null ? 0 : liveStreak(stats, day);
  return (
    <>
      {header}
      <main className="mx-auto max-w-6xl px-5 pt-10 pb-20 sm:px-8 sm:pt-14">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">Daily logo{day !== null && ` · #${day}`}</p>
          <h1 className="mt-3 font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-6xl">Whose logo<br />is this?</h1>
          <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            One logo from the Robinhood Chain Hub each day, the same one for everyone. It starts as a bare shape, and every wrong guess shows more: its inks, then blocks of its colors, then real parts. You get six guesses.
          </p>
        </div>

        {failed && <p role="alert" className="mt-10 rounded-2xl bg-secondary/60 p-6 text-sm ring-1 ring-white/10">{failed}</p>}
        {!failed && !logo && <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden className="size-4 animate-spin" />Getting today&apos;s logo…</p>}

        {logo && answer && (
          <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
            <div>
              {/* Chrome bezel around a glossy screen. */}
              <div className="rounded-[30px] bg-[linear-gradient(145deg,#f4f4f2_0%,#8e939b_28%,#e6e7ea_48%,#4f545c_74%,#c7cad0_100%)] p-[7px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]">
                <div className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(160deg,#1d1f24_0%,#0b0c0f_60%,#141519_100%)]">
                  <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.13)_0%,rgba(255,255,255,0.03)_34%,transparent_35%)]" />
                  <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:20%_20%]" />
                  <canvas ref={canvas} role="img" aria-label={over ? `The logo of ${answer.name}` : `Hidden logo, step ${Math.min(wrong + 1, MAX_GUESSES)} of ${MAX_GUESSES}: ${STEP_NAMES[Math.min(wrong, MAX_GUESSES - 1)].toLowerCase()}`} className="relative block aspect-square w-full" />
                </div>
              </div>
              {/* Steps: holo foil on the ones open. */}
              <ol className="mt-4 grid grid-cols-6 gap-1.5" aria-label="Reveal steps">
                {STEP_NAMES.map((n, i) => {
                  const shown = over || i <= wrong;
                  return (
                    <li key={n} className="text-center">
                      <span aria-hidden className={cn("block h-1.5 rounded-full", shown ? "bg-[linear-gradient(90deg,#9ef0ff,#c7a6ff,#ffb3d9,#fff3a8)]" : "bg-white/10")} />
                      <span className={cn("mt-1.5 block truncate text-[11px] leading-tight", shown ? "text-foreground/80" : "text-muted-foreground/60")}>{n}</span>
                    </li>
                  );
                })}
              </ol>
              {reveal.inks && logo.inks.length > 0 && (
                <div className="mt-4 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Its inks</span>
                  {logo.inks.map((c) => <span key={c} title={c} className="size-6 rounded-full ring-1 ring-white/25 shadow-[inset_0_2px_3px_rgba(255,255,255,0.45),inset_0_-3px_4px_rgba(0,0,0,0.35)]" style={{ background: c }} />)}
                </div>
              )}
            </div>

            <div>
              {!over && (
                <div className="relative mb-5">
                  <label htmlFor={`${listId}-in`} className="text-sm font-medium">Your guess</label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id={`${listId}-in`} value={query} autoComplete="off" spellCheck={false}
                      role="combobox" aria-expanded={open && options.length > 0} aria-controls={listId} aria-autocomplete="list"
                      aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
                      placeholder="Type a project name"
                      onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
                      onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={onKey}
                      className="h-11 min-w-0 flex-1 rounded-full bg-secondary/60 px-5 text-[16px] ring-1 ring-white/10 outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button variant="secondary" className="h-11 rounded-full px-4" onClick={() => play("")} title="Skip: show the next step"><LuForward aria-hidden />Skip</Button>
                  </div>
                  {open && options.length > 0 && (
                    <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-2 max-h-72 overflow-auto rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-white/10">
                      {options.map((n, i) => (
                        <li key={n} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                          onMouseDown={(e) => { e.preventDefault(); play(n); }} onMouseEnter={() => setActive(i)}
                          className={cn("flex h-11 cursor-pointer items-center rounded-xl px-3.5 text-sm", i === active && "bg-white/[0.07]")}>{n}</li>
                      ))}
                    </ul>
                  )}
                  {open && query.trim() && !options.length && <p className="mt-2 text-sm text-muted-foreground">No Hub page by that name.</p>}
                  <p className="mt-3 text-xs text-muted-foreground">Pick a name from the list. A wrong guess or a skip opens the next step.</p>
                </div>
              )}

              <ol className="grid gap-2" aria-label="Your guesses">
                {Array.from({ length: MAX_GUESSES }, (_, i) => {
                  const g = guesses[i], right = g !== undefined && isRight(g, answer);
                  return (
                    <li key={i} className={cn("flex h-11 items-center gap-3 rounded-xl sm:h-12 px-4 text-sm ring-1",
                      g === undefined ? "bg-white/[0.02] ring-white/[0.07] text-muted-foreground/50" : right ? "bg-[linear-gradient(90deg,rgba(158,240,255,0.16),rgba(199,166,255,0.16),rgba(255,179,217,0.16))] ring-white/30 font-semibold" : "bg-secondary/50 ring-white/10")}>
                      <span className="w-4 font-mono text-xs text-muted-foreground">{i + 1}</span>
                      {g === undefined ? <span>&nbsp;</span> : (
                        <>
                          {right ? <LuCheck aria-label="Right" className="size-4 text-emerald-300" /> : <LuX aria-label="Wrong" className="size-4 text-rose-300" />}
                          <span className="truncate">{g || <span className="text-muted-foreground">Skipped</span>}</span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ol>

              {over && (
                <div className="mt-6 rounded-2xl bg-secondary/50 p-5 ring-1 ring-white/10 sm:p-6">
                  <p className="font-mono text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{won ? `Solved in ${guesses.length} of ${MAX_GUESSES}` : "Out of guesses"}</p>
                  <p className="mt-2 font-heading text-3xl font-extrabold tracking-[-0.02em]">{won ? answer.name : `It was ${answer.name}`}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {mapNote(answer)}.{!answer.claimed && " Lumeo drew this page from public data; its team can claim it and take over the brand."}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button className="h-11 rounded-full px-5" onClick={() => void share()}><LuCopy aria-hidden />Copy result</Button>
                    <Button asChild variant="secondary" className="h-11 rounded-full px-5"><a href={mapHref(answer)}>Open its Hub page<LuArrowRight aria-hidden /></a></Button>
                  </div>
                  <dl className="mt-6 grid grid-cols-4 gap-2 text-center">
                    {([["Played", stats.played], ["Won", stats.played ? `${Math.round((stats.wins / stats.played) * 100)}%` : "0%"], ["Streak", streak], ["Best", stats.best]] as const).map(([k, v]) => (
                      <div key={k} className="flex flex-col-reverse rounded-xl bg-black/20 py-3 ring-1 ring-white/[0.06]">
                        <dt className="text-[11px] text-muted-foreground">{k}</dt>
                        <dd className="font-heading text-2xl font-bold tabular-nums">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {left !== null && <p className="mt-4 text-sm text-muted-foreground">Next logo in <span className="font-mono tabular-nums text-foreground">{clock(left)}</span> (midnight UTC).</p>}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
      {footer}
    </>
  );
}
