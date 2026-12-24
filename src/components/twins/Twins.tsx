"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuCopy, LuDownload, LuLink, LuMail, LuSearch, LuSquare } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KIND_NAME, lookAlikes, lookUpAll, readDomain, STATE_NAME, twinsCsv, twinsLink, type Domain, type Found, type State, type Twin } from "@/lib/twins";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";

type Filter = "all" | "exists" | "mail";
const LAMP: Record<State, string> = { exists: "bg-[#ffb35c]", none: "bg-white/25", unknown: "bg-sky-300" };
const RANK: Record<State, number> = { exists: 0, unknown: 1, none: 2 };

const EXAMPLE = lookAlikes({ name: "yourbrand", ending: "com", full: "yourbrand.com" }).filter((t, i, l) => l.findIndex((x) => x.kind === t.kind) === i);

/** /twins: look-alikes of a domain, looked up in public DNS from the visitor's own browser once they press the button. */
export default function Twins() {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<{ domain: Domain; twins: Twin[] } | null>(null);
  const [found, setFound] = useState<Record<string, Found>>({});
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null), board = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = new URLSearchParams(location.search).get("d");
    if (d) { const r = readDomain(d); if ("full" in r) setTyped(r.full); }
    return () => stop.current?.abort();
  }, []);

  const domain = useMemo(() => { const r = readDomain(typed); return "full" in r ? r : null; }, [typed]);
  const planned = useMemo(() => (domain ? lookAlikes(domain) : null), [domain]);

  async function check() {
    const r = readDomain(typed);
    if ("error" in r) return setError(r.error);
    stop.current?.abort();
    const mine = (stop.current = new AbortController()), twins = lookAlikes(r);
    setError(null); setRun({ domain: r, twins }); setFound({}); setFilter("all"); setBusy(true); setCopied(null);
    if (matchMedia("(max-width: 1023px)").matches) board.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    await lookUpAll(twins.map((t) => t.domain), (n, f) => setFound((all) => ({ ...all, [n]: f })), { signal: mine.signal });
    if (stop.current === mine) setBusy(false);
  }

  const rows = useMemo(() => (run?.twins ?? []).map((t) => ({ ...t, ...found[t.domain] })), [run, found]);
  const count = (s: State) => rows.filter((r) => r.state === s).length, done = Object.keys(found).length, exists = count("exists"), mail = rows.filter((r) => r.mail).length;
  // While names are being looked up the board keeps its order; once done, what exists comes first, closest first.
  const shown = useMemo(() => {
    const l = rows.filter((r) => filter === "all" || (filter === "exists" ? r.state === "exists" : r.mail));
    return busy ? l : [...l].sort((a, b) => (a.state ? RANK[a.state] : 3) - (b.state ? RANK[b.state] : 3) || a.far - b.far);
  }, [rows, filter, busy]);

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(text); toast.success(what); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const total = run?.twins.length ?? 0;

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="order-2 space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Who else has<br />a domain like yours?</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Type your domain. Lumeo writes out the names people mistake for it, such as rn for m, a missing letter or an added &ldquo;claim&rdquo;, and shows which ones already exist.</p>
        </div>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void check(); }}>
          <Label htmlFor="twins-domain">Your domain</Label>
          <Input id="twins-domain" className="h-11" value={typed} placeholder="yourbrand.com" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} aria-describedby="twins-note twins-error" onChange={(e) => { setTyped(e.target.value); setError(null); }} />
          <p id="twins-error" role="alert" className="text-[13px] text-red-300 empty:hidden">{error}</p>
          <p id="twins-note" className="rounded-xl bg-white/[0.04] p-3 text-[13px] leading-relaxed text-foreground/85">When you press the button, your browser sends {planned ? `these ${planned.length} names` : "the look-alike names"} to Cloudflare&apos;s public DNS resolver (cloudflare-dns.com), and to Google&apos;s (dns.google) when Cloudflare gives no clear answer. They see the names and your IP address. Lumeo&apos;s server sees neither.</p>
          {busy
            ? <Button type="button" variant="secondary" className="h-12 w-full rounded-full text-base" onClick={() => { stop.current?.abort(); setBusy(false); }}><LuSquare aria-hidden />Stop</Button>
            : <Button type="submit" className="h-12 w-full rounded-full text-base"><LuSearch aria-hidden />{planned ? `Look up ${planned.length} names` : "Look them up"}</Button>}
        </form>
        {run && (
          <div className="space-y-3">
            <p className="text-[15px] leading-relaxed" aria-live="polite">{busy ? `Looking up names close to ${run.domain.full}.` : <>Of {total} names close to {run.domain.full}, {exists ? <><span className="font-semibold text-[#ffb35c]">{exists} {exists === 1 ? "exists" : "exist"}</span> and {mail} of those {mail === 1 ? "is" : "are"} set up for mail.</> : "none showed up."} {count("none")} were not found in DNS{count("unknown") ? `, and ${count("unknown")} couldn't be checked` : ""}{done < total ? `. ${total - done} were not looked up` : ""}.</>}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-11 rounded-full" disabled={busy || !done} onClick={() => void deliver(new Blob([twinsCsv(rows)], { type: "text/csv" }), `${run.domain.full}-look-alikes.csv`)}><LuDownload aria-hidden />Save CSV</Button>
              <Button variant="secondary" className="h-11 rounded-full" onClick={() => void copy(twinsLink(location.origin, run.domain.full), "Link copied")}><LuLink aria-hidden />Copy link</Button>
            </div>
          </div>
        )}
        <div className="space-y-2 border-t border-white/10 pt-6 text-[13px] leading-relaxed text-muted-foreground">
          <p className="text-sm font-medium text-foreground">How to read it</p>
          <p>A name that exists belongs to somebody, and many of those people have every right to it. This page can&apos;t tell who they are or what they want.</p>
          <p>Mail set up means the name lists a mail server, so its owner can probably receive mail there.</p>
          <p>Not found in DNS doesn&apos;t mean free: a name can be registered and still not show up. Ask a registrar.</p>
          <p>It looks at up to 150 names, so there are look-alikes it does not try.</p>
        </div>
      </div>

      <section ref={board} aria-label="Look-alike domains" className="scroll-mt-16 bg-[#0b0c0e] px-3 py-5 sm:px-6 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto">
        <div className="mx-auto max-w-4xl">
          <div className="sticky top-16 z-10 -mx-1 flex flex-wrap items-center gap-3 bg-[#0b0c0e] px-1 pt-1 pb-3 lg:-top-5">
            <p className="mr-auto font-mono text-sm tabular-nums">{run ? `${done} of ${total} looked up` : planned ? `${planned.length} names to look up` : "An example, for yourbrand.com"}</p>
            {run && (
              <div role="radiogroup" aria-label="Show" className="flex h-11 rounded-full bg-secondary p-1">
                {([["all", "All"], ["exists", `Exist ${exists}`], ["mail", `Mail ${mail}`]] as const).map(([v, text]) => (
                  <button key={v} type="button" role="radio" aria-checked={v === filter} onClick={() => setFilter(v)}
                    className={cn("min-w-11 rounded-full px-3 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === filter ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
                ))}
              </div>
            )}
          </div>
          <ul className="space-y-1 [perspective:900px]">
            {(run ? shown : (planned ?? EXAMPLE).map((t): Twin & Partial<Found> => t)).map((r) => (
              // A new key when the answer comes, so the row turns over like a flap.
              <li key={`${r.domain}${r.state ?? ""}`} className={cn("flap flex min-h-14 items-center gap-3 rounded-md px-3 py-1.5 sm:px-4", r.state && "flap-turn")}>
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", r.state ? LAMP[r.state] : "bg-white/10")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-mono text-[15px] break-all sm:text-[17px]", r.state === "none" ? "text-white/60" : "text-white")}>{r.shown}</span>
                  <span className="block text-[12px] leading-snug text-white/60">{KIND_NAME[r.kind]}</span>
                  {r.shown !== r.domain && <span className="block font-mono text-[12px] leading-snug break-all text-white/60">{r.domain}</span>}
                </span>
                {r.mail && <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-[#ffb35c]"><LuMail className="size-4" aria-hidden /><span className="sr-only sm:not-sr-only">Mail set up</span></span>}
                <span className={cn("w-[4.6rem] shrink-0 text-right text-[13px] leading-tight sm:w-32", r.state === "exists" ? "font-semibold text-[#ffb35c]" : "text-white/70")}>{r.state ? STATE_NAME[r.state] : run ? (busy ? "Waiting" : "Not looked up") : ""}</span>
                <button type="button" onClick={() => void copy(r.domain, `${r.domain} copied`)} aria-label={`Copy ${r.domain}`} className="grid size-11 shrink-0 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none">{copied === r.domain ? <LuCheck className="size-4" aria-hidden /> : <LuCopy className="size-4" aria-hidden />}</button>
              </li>
            ))}
          </ul>
          {run && !shown.length && <p className="py-16 text-center text-muted-foreground">{busy ? "Nothing yet." : filter === "mail" ? "None of them has mail set up." : "None of them was found."}</p>}
        </div>
      </section>
    </main>
  );
}
