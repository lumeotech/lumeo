"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** What the help pages (/pixels, /taste, /watch, /points) share: the sign-in box, the title and the links between them. */
const SignIn = dynamic(() => import("../account/Dashboard").then((m) => m.SignIn), { loading: () => <p className="text-sm text-muted-foreground">Looking for a browser wallet…</p> });

export const short = (w: string) => `${w.slice(0, 6)}…${w.slice(-4)}`;
export const n = (v: number) => v.toLocaleString("en-US");

export async function call<T>(url: string, init?: RequestInit): Promise<{ ok: true; j: T } | { ok: false; error: string }> {
  try {
    const r = await fetch(url, init), j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, j: j as T } : { ok: false, error: (j as { error?: string }).error ?? "That did not work. Try again in a minute." };
  } catch { return { ok: false, error: "Lumeo could not be reached. Check your connection." }; }
}
export const post = (body: unknown, method = "POST") => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export function Title({ one, two, children }: { one: string; two: string; children: React.ReactNode }) {
  return (
    <header className="max-w-3xl">
      <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-7xl">{one}<br /><span className="text-sunset-live">{two}</span></h1>
      <div className="mt-5 max-w-xl text-lg text-muted-foreground">{children}</div>
    </header>
  );
}

export function SignInBox({ why, onSignedIn }: { why: string; onSignedIn: () => void }) {
  return (
    <div className="max-w-md rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
      <p className="mb-4 text-sm text-muted-foreground">{why}</p>
      <SignIn bare onSignedIn={onSignedIn} />
    </div>
  );
}

const WAYS = [
  { href: "/pixels", name: "Pixel share", text: "Lend your browser's GPU to draw scenes and wallpapers groups ask the bot for." },
  { href: "/watch", name: "Brand watch", text: "Report an account, site or contract that copies a brand." },
  { href: "/taste", name: "Taste", text: "Pick the better of two community designs." },
  { href: "/points", name: "Points", text: "Who helped most, and your own count." },
] as const;

export function Ways({ here }: { here: string }) {
  return (
    <nav aria-label="Ways to help" className="mt-24 grid gap-3 border-t border-white/10 pt-8 sm:grid-cols-3">
      {WAYS.filter((w) => w.href !== here).map((w) => (
        <Link key={w.href} href={w.href} className={cn("group rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10 transition hover:bg-white/[0.06] focus-visible:ring-orange-400/60 focus-visible:outline-none")}>
          <p className="font-heading text-xl font-extrabold tracking-[-0.02em] group-hover:text-orange-200">{w.name}</p>
          <p className="mt-1.5 text-sm text-muted-foreground">{w.text}</p>
        </Link>
      ))}
    </nav>
  );
}
