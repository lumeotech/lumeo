"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LuDownload, LuLoaderCircle, LuPause, LuPlay } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { surfaceSrc } from "@/lib/background";
import { PIXEL_LABEL, PIXEL_MIN, PIXEL_SIZE, THUMB, writeThumb, type PixelJob } from "@/lib/pixels";
import { openShader } from "@/lib/shader-scene";
import HubLibrary from "@/components/hub/HubLibrary";
import { PixelEarned } from "./PixelEarned";
import { call, n, SignInBox, Title, Ways } from "./shared";

/**
 * /pixels: a holder's browser draws what group chats ask the Lumeo bot for. Holders lend their GPU: the site's own
 * drawing code runs here and the file goes straight back to the chat. Nothing else on the computer is touched.
 */
type Status = { queued: number; sharers: number; doneToday: number };
const DOING: Record<PixelJob["kind"], string> = { scene: "a square scene", desktop: "a desktop wallpaper", phone: "a phone wallpaper", banner: "an X header", post: "a post image", intro: "a logo intro" };
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved"))), "image/jpeg", 0.92));

/** Draws one job the way /wear and Studio draw it, with an 8 × 8 thumbnail other holders' copies are checked against. */
async function draw(job: PixelJob): Promise<{ file: Blob; thumb: string | null; look: string | null }> {
  const { input } = job;
  if (job.kind === "intro") {
    const { gatherToVideo, introToVideo } = await import("../video"), font = getComputedStyle(document.body).fontFamily;
    if (input.intro === "gather") return { file: (await gatherToVideo(input.logo ?? "", input.scene, input.colors, { w: 1920, h: 1080 }, input.name, font)).blob, thumb: null, look: null };
    const v = await introToVideo(input.logo ?? "", { src: surfaceSrc("chrome"), look: "chrome", back: input.scene }, input.colors, { w: 1920, h: 1080 }, input.name, getComputedStyle(document.body).fontFamily);
    return { file: v.blob, thumb: null, look: null };
  }
  const [w, h] = PIXEL_SIZE[job.kind], s = openShader(input.scene, input.colors, [w, h]);
  try {
    s.draw(1);
    const t = document.createElement("canvas"), look = document.createElement("canvas");
    t.width = t.height = THUMB;
    const tc = t.getContext("2d", { willReadFrequently: true })!;
    tc.imageSmoothingQuality = "high";
    tc.drawImage(s.canvas, 0, 0, THUMB, THUMB);
    const px = tc.getImageData(0, 0, THUMB, THUMB).data, rgb = new Uint8Array(THUMB * THUMB * 3);
    for (let i = 0; i < THUMB * THUMB; i++) rgb.set([px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], i * 3);
    look.width = Math.round((320 * w) / Math.max(w, h)); look.height = Math.round((320 * h) / Math.max(w, h));
    look.getContext("2d")!.drawImage(s.canvas, 0, 0, look.width, look.height);
    return { file: await blobOf(s.canvas), thumb: writeThumb(rgb), look: look.toDataURL("image/jpeg", 0.8) };
  } finally { s.close(); }
}

// This browser's own count for the day (UTC), and whether its holder left drawing on: both stay across reloads.
const DAY_KEY = "lumeo-pixels-day", ON_KEY = "lumeo-pixels-on";
const today = () => new Date().toISOString().slice(0, 10);
/** The counts and the record are read again this often while drawing: each read costs a row per picture. */
const REREAD = 5 * 60_000;
const readDay = (): number => { try { const d = JSON.parse(localStorage.getItem(DAY_KEY) ?? "null"); return d?.date === today() ? Number(d.count) || 0 : 0; } catch { return 0; } };
const keep = (fn: () => void) => { try { fn(); } catch { /* private mode: nothing kept */ } };

type Drawn = { id: string; kind: PixelJob["kind"]; brand: string; check: boolean; status: string; doneAt: string };
const OUTCOME: Record<string, string> = { sent: "Sent to the group", done: "Done", disputed: "Did not match its check, no points", failed: "Not sent" };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

/** The wallet's own record of what its browser drew. */
function Record({ wallet, more }: { wallet: string; more: number }) {
  const [rec, setRec] = useState<{ total: number; rows: Drawn[] } | null>(null);
  useEffect(() => { void call<{ total: number; rows: Drawn[] }>("/api/pixels/mine").then((r) => { if (r.ok) setRec(r.j); }); }, [wallet, more]);
  if (!rec) return null;
  const csv = () => {
    const lines = [["receipt", "picture", "brand", "check", "outcome", "drawn_at_utc"], ...rec.rows.map((d) => [d.id, d.kind, d.brand, d.check ? "yes" : "no", d.status, d.doneAt])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `lumeo-pixels-${wallet.slice(0, 8)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <section aria-labelledby="record" className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="record" className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Your record</h2>
          <p className="mt-2 max-w-xl text-muted-foreground"><span className="text-foreground tabular-nums">{n(rec.total)}</span> pictures drawn by this wallet. Each line is a receipt: the job, the brand, the time and what came of it.</p>
        </div>
        {rec.rows.length > 0 && <Button variant="secondary" className="h-11 rounded-full" onClick={csv}><LuDownload aria-hidden />Download CSV</Button>}
      </div>
      {rec.rows.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Nothing yet. Start drawing and the first picture shows up here.</p> : (
        <div className="mt-6 overflow-x-auto rounded-2xl ring-1 ring-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-white/[0.04] text-xs text-muted-foreground"><tr>{["Drawn", "Picture", "Brand", "Outcome", "Receipt"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rec.rows.slice(0, 20).map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{when(d.doneAt)}</td>
                  <td className="px-4 py-3">{PIXEL_LABEL[d.kind]}{d.check && <span className="ml-2 text-xs text-muted-foreground">(check)</span>}</td>
                  <td className="px-4 py-3">{d.brand}</td>
                  <td className="px-4 py-3 text-muted-foreground">{OUTCOME[d.status] ?? d.status}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground" title={d.id}>{d.id.slice(0, 8)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function Pixels() {
  const [me, setMe] = useState<{ wallet: string | null } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [on, setOn] = useState(false);
  const [now, setNow] = useState<string | null>(null);
  const [made, setMade] = useState<{ count: number; points: number; last: string | null }>({ count: 0, points: 0, last: null });
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const [seen, setSeen] = useState(0);
  const running = useRef(false);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([call<{ wallet: string | null }>("/api/points"), call<Status>("/api/pixels")]);
    setMe(p.ok ? p.j : { wallet: null });
    if (s.ok) setStatus(s.j); else setError(s.error);
  }, []);
  useEffect(() => { void load(); setDay(readDay()); return () => { running.current = false; }; }, [load]);
  // The tab title carries the day's count while drawing, so a holder with many tabs sees which one works.
  useEffect(() => {
    if (!on) return;
    const was = document.title;
    document.title = `(${day}) Drawing · Lumeo`;
    return () => { document.title = was; };
  }, [on, day]);

  async function loop() {
    let read = 0;
    while (running.current) {
      const c = await call<{ job: PixelJob | null } & Partial<Status>>("/api/pixels/claim", { method: "POST" });
      // A failed claim (a dropped connection, a busy server) waits and tries again instead of stopping the tab.
      if (!c.ok) { setError(c.error); setNow(null); await wait(30_000); continue; }
      setError(null);
      if (!c.j.job) {
        if (typeof c.j.queued === "number") setStatus(c.j as Status);
        setNow(null);
        await wait(8000);
        continue;
      }
      const job = c.j.job;
      setNow(`${job.check ? "Checking" : "Drawing"} ${DOING[job.kind]} for ${job.input.name}`);
      try {
        const out = await draw(job);
        const q = new URLSearchParams({ id: job.id, ...(out.thumb ? { thumb: out.thumb } : {}) });
        const d = await call<{ points: number }>(`/api/pixels/done?${q}`, { method: "POST", headers: { "content-type": out.file.type }, body: out.file });
        if (d.ok) {
          setMade((m) => ({ count: m.count + 1, points: m.points + d.j.points, last: out.look ?? m.last }));
          const next = readDay() + 1;
          keep(() => localStorage.setItem(DAY_KEY, JSON.stringify({ date: today(), count: next })));
          setDay(next);
          setStatus((s) => s && { ...s, doneToday: s.doneToday + 1 });
        }
        else setError(d.error);
        if (Date.now() - read > REREAD) {
          read = Date.now(); setSeen((n) => n + 1);
          const s = await call<Status>("/api/pixels");
          if (s.ok) setStatus(s.j);
        }
      } catch (e) { setError((e as Error).message); await wait(4000); }
    }
    running.current = false; setOn(false); setNow(null); setSeen((n) => n + 1);
  }
  function start() { if (running.current) return; setError(null); running.current = true; setOn(true); keep(() => localStorage.setItem(ON_KEY, "1")); void loop(); }
  function toggle() {
    if (running.current) { running.current = false; setOn(false); keep(() => localStorage.removeItem(ON_KEY)); return; }
    start();
  }
  // Left on before a reload or a restart: start again once the wallet is known.
  useEffect(() => {
    if (!me?.wallet) return;
    let wanted = false;
    keep(() => { wanted = localStorage.getItem(ON_KEY) === "1"; });
    if (wanted) start();
    const back = () => { if (document.visibilityState === "visible" && localStorage.getItem(ON_KEY) === "1") start(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.wallet]);

  return (
    <div>
      <Title one="Lend your GPU." two="Draw for brands.">
        <p>Groups ask the Lumeo bot on Telegram for a brand&apos;s scene, a wallpaper or a logo intro. A holder&apos;s browser draws it on its own graphics card, with the site&apos;s own code, and the bot sends the file back.</p>
      </Title>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div className="space-y-6">
          <dl className="grid max-w-lg grid-cols-3 gap-3">
            {([["Waiting", status?.queued], ["Drawing now", status?.sharers], ["Done today", status?.doneToday]] as const).map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 font-heading text-3xl font-extrabold tabular-nums">{v == null ? "–" : n(v)}</dd></div>
            ))}
          </dl>
          {me && !me.wallet ? <SignInBox why={`Sign in with the wallet that holds ${n(PIXEL_MIN)} $LUMEO. What each picture earns goes to it.`} onSignedIn={() => void load()} /> : (
            <div className="space-y-4">
              <Button className="h-12 rounded-full px-6 text-base" disabled={!me} onClick={toggle} aria-pressed={on}>{on ? <LuPause aria-hidden /> : <LuPlay aria-hidden />}{on ? "Stop drawing" : "Start drawing"}</Button>
              <p className="flex min-h-6 items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
                {on && <LuLoaderCircle className="size-4 animate-spin" aria-hidden />}
                {on ? now ?? "Waiting for a job. Keep this tab open." : made.count ? "Stopped." : "Each picture takes your graphics card a second or two. Nothing else on your computer is used."}
              </p>
              {error && <p role="alert" className="max-w-md text-sm text-amber-300">{error}</p>}
              <p className="text-sm text-muted-foreground">Today in this browser: <span className="text-foreground tabular-nums">{n(day)}</span> drawn. This visit: <span className="text-foreground tabular-nums">{n(made.count)}</span> drawn, <span className="text-foreground tabular-nums">{n(made.points)}</span> points.</p>
              {on && <p className="text-xs text-muted-foreground">Left on, it starts again by itself after a reload, and the tab title shows the day&apos;s count.</p>}
            </div>
          )}
        </div>
        <div>
          <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            {made.last ? <img src={made.last} alt="The last picture this browser drew" className="max-h-full max-w-full object-contain" /> : <p className="px-8 text-center text-sm text-muted-foreground">The last picture you draw shows here.</p>}
          </div>
        </div>
      </div>

      {me?.wallet && <PixelEarned wallet={me.wallet} />}
      {me?.wallet && <Record wallet={me.wallet} more={seen} />}

      <section className="mt-20 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">In a Telegram group</h2>
          <ul className="mt-4 space-y-2 text-muted-foreground">
            <li><code className="text-foreground">/scene</code> the brand&apos;s scene, square</li>
            <li><code className="text-foreground">/wall</code> and <code className="text-foreground">/wall phone</code> wallpapers at full size</li>
            <li><code className="text-foreground">/intro</code> a 3-second logo intro</li>
            <li><code className="text-foreground">/kit name</code> picks the brand first, from its Hub</li>
          </ul>
          <p className="mt-4 text-muted-foreground">When no group is asking, your tab draws for the library: scenes, wallpapers, X headers, post images and logo intros for brands on the Hub, or for Lumeo itself, each in a new look and color order. They are kept for anyone to download and count like any other picture.</p>
        </div>
        <div>
          <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Kept honest</h2>
          <p className="mt-4 text-muted-foreground">One picture in four is drawn again by another holder. If the two don&apos;t match, neither gets the points. Each picture is worth 5 points, up to 20 pictures a day. Points are a record of help, not tokens.</p>
        </div>
      </section>
      <div className="mt-20"><HubLibrary slug="lumeo" title="Drawn for the library" note="Lumeo backgrounds that holders’ tabs drew while no group was asking, at full size. Free to download." /></div>
      <Ways here="/pixels" />
    </div>
  );
}
