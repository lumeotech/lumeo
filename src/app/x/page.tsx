import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import XScheduler from "@/components/x/XScheduler";
import { SESSION_COOKIE } from "@/lib/account";
import { SITE } from "@/lib/site";
import { sessionOf } from "@/server/account/service";
import { accountStore } from "@/server/account/store";
import { isAdmin } from "@/server/community/service";

// The owner's X scheduler: a 404 for everyone but the owner (signed in on /dashboard with a wallet in
// COMMUNITY_ADMINS). Not linked anywhere, not indexed; its API checks the same (src/server/x/owner.ts).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "X scheduler · Lumeo", robots: { index: false, follow: false } };

async function owner() {
  const store = accountStore();
  if (!store) return false;
  try {
    return isAdmin((await sessionOf(store, (await cookies()).get(SESSION_COOKIE)?.value))?.wallet);
  } catch {
    return false;
  }
}

export default async function XPage() {
  if (!(await owner())) notFound();
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="x" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">Owner only</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">X scheduler</h1>
          <p className="text-muted-foreground">Attach a visual or video you made in Lumeo, write the post and its replies, then post now or pick a time. Nothing posts unless you queue it here.</p>
        </div>
        <XScheduler ca={SITE.contractAddress} />
      </main>
      <SiteFooter />
    </div>
  );
}
