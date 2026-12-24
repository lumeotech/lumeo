import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Hidden from "@/components/hidden/Hidden";

export const metadata: Metadata = {
  title: "Hidden logo · Lumeo",
  description: "A picture with a logo hidden in it that only shows up when you relax your eyes. Made from a brand kit's own colors, with a link to send as a puzzle.",
};

export default function HiddenPage() {
  return <><SiteHeader /><Hidden /><SiteFooter /></>;
}
