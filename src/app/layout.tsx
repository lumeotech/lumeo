import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import SpotlightTracker from "@/components/motion/SpotlightTracker";
import RegisterSw from "@/components/pwa/RegisterSw";
import AccountSync from "@/components/account/AccountSync";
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
  description: "Lumeo is a brand studio for teams that post every day. Set your logo, colors and type once, and every post, card and story comes out on brand, checked six ways, with proof from Robinhood Chain when the news is onchain.",
  icons: { icon: { url: "/lumeo-icon.svg", type: "image/svg+xml" }, apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" } },
  // Installable as an app (update 25): a static manifest and service worker in public/, no Worker route.
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Lumeo", statusBarStyle: "black-translucent" },
  // Domain proof for heyresearch.xyz (owner request 2026-12-08); also published as /.well-known/hey-research.txt.
  verification: { other: { "hey-research-verification": "IkSfj-SmoF2sbhUEqEPWl0icNYTToBoo" } },
};

export const viewport: Viewport = { themeColor: "#0b0a0a", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(display.variable, text.variable, mono.variable, "dark scroll-smooth")}>
      <body className="bg-background font-sans text-foreground antialiased">
        <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
        <SpotlightTracker />
        <RegisterSw />
        <AccountSync />
        <Toaster position="bottom-center" theme="dark" />
      </body>
    </html>
  );
}
