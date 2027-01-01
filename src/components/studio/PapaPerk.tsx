"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { LuWallet } from "react-icons/lu";
import { shortAddress } from "@/lib/account";
import { PAPA_EXTRA, PAPA_MIN } from "@/lib/holders";

const SignIn = dynamic(() => import("../account/Dashboard").then((m) => m.SignIn), { loading: () => <p className="text-xs text-muted-foreground">Looking for a browser wallet…</p> });
const MIN = `${PAPA_MIN / 1e6}M $PAPA`;

/** In Studio's GPU scene panel: a $PAPA holder (the Paparazzi collab) signs in here, without leaving the post. */
export default function PapaPerk({ wallet, extra, onSignedIn }: { wallet: string | null; extra: number; onSignedIn: () => void }) {
  const [open, setOpen] = useState(false);
  if (extra > 0) return <p className="flex w-fit items-center rounded-full bg-orange-400/10 px-2 py-0.5 text-xs font-medium text-orange-200 ring-1 ring-orange-400/30">Paparazzi holder · +{extra} a day</p>;
  if (wallet) return <p role="status" className="text-xs leading-relaxed text-muted-foreground">We did not find {MIN} in {shortAddress(wallet)}. <Link href="/dashboard" className="underline underline-offset-4 hover:text-foreground">Switch wallet</Link></p>;
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center gap-2 rounded-lg bg-white/[0.05] px-3 py-2 text-left text-xs ring-1 ring-white/10 transition hover:bg-white/[0.08]">
      <LuWallet aria-hidden className="size-4 shrink-0 text-orange-300" />
      <span><span className="font-medium">Hold {MIN}?</span> <span className="text-muted-foreground">Connect your wallet for {PAPA_EXTRA} more a day.</span></span>
    </button>
  );
  return (
    <div className="space-y-2 rounded-lg bg-white/[0.05] p-3 ring-1 ring-white/10">
      <SignIn bare title={`Connect the wallet that holds ${MIN}`} onSignedIn={onSignedIn} />
      <p className="text-xs leading-relaxed text-muted-foreground">Signing in also keeps your kits and templates in your account.</p>
    </div>
  );
}
