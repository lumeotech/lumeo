import type { Metadata } from "next";
import Link from "next/link";
import FinishConnect from "@/components/FinishConnect";

export const metadata: Metadata = { title: "Connecting OpenRouter · Lumeo", robots: { index: false } };

/** Where OpenRouter sends a visitor back to after they approve a key. */
export default function ConnectPage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-4 px-6">
      <h1 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.04em]">Connecting OpenRouter</h1>
      <FinishConnect />
      <Link href="/studio" className="underline underline-offset-4">Back to Studio</Link>
    </main>
  );
}
