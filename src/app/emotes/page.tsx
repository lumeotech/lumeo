import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Emotes from "@/components/emotes/Emotes";

export const metadata: Metadata = {
  title: "Emote pack · Lumeo",
  description: "Twelve community emotes from your logo and kit colors, drawn to read at 28 px and packed for Discord, Twitch and Telegram, each file checked against its size limit. Made in the browser.",
};

export default function EmotesPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Emotes /></main>
      <SiteFooter />
    </div>
  );
}
