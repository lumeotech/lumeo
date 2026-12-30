import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Latte from "@/components/latte/Latte";

export const metadata: Metadata = {
  title: "Your logo as latte art · Lumeo",
  description: "Pour your logo in milk, stir it with your finger and pour it again. Then print the cocoa stencil at true size and dust it on a real cup.",
};

export default function LattePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Latte />
      <SiteFooter />
    </div>
  );
}
