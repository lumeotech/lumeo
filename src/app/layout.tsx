import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import SpotlightTracker from "@/components/motion/SpotlightTracker";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import "./globals.css";

// Brand type from BRIEF.md: Bricolage Grotesque for logo and headings, Instrument Sans for text, JetBrains Mono for labels.
const display = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz"], variable: "--font-display", display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-text", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: "Lumeo",
  description: "Lumeo is a visual studio for brands that post every day. Set your brand once and every visual comes out on-brand.",
  icons: { icon: { url: "/lumeo-icon.svg", type: "image/svg+xml" } },
  // Domain proof for heyresearch.xyz (owner request 2026-12-08); also published as /.well-known/hey-research.txt.
  verification: { other: { "hey-research-verification": "IkSfj-SmoF2sbhUEqEPWl0icNYTToBoo" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(display.variable, text.variable, mono.variable, "dark scroll-smooth")}>
      <body className="bg-background font-sans text-foreground antialiased">
        <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
        <SpotlightTracker />
        <Toaster position="bottom-center" theme="dark" />
      </body>
    </html>
  );
}
