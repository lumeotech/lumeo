import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Guess from "@/components/guess/Guess";

export const metadata: Metadata = {
  title: "Guess the logo · Lumeo",
  description: "One Robinhood Chain Hub logo a day, the same for everyone. It starts as a bare shape and shows more with every wrong guess. Six guesses.",
};

export default function GuessPage() {
  return <Guess header={<SiteHeader />} footer={<SiteFooter />} />;
}
