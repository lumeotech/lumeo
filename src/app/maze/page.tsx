import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import LogoMaze from "@/components/maze/LogoMaze";

export const metadata: Metadata = {
  title: "Logo maze · Lumeo",
  description: "A maze with one way through, and the way through is a logo. Solve it to see whose it is, or make one from your own logo and send the link.",
};

export default function MazePage() {
  return <LogoMaze header={<SiteHeader />} footer={<SiteFooter />} />;
}
