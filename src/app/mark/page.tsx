import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Mark from "@/components/mark/Mark";

export const metadata: Metadata = {
  title: "Invisible mark · Lumeo",
  description: "Hide your handle inside a picture before you post it, then drop any copy of it back on the page to read it. It all runs in your browser.",
};

export default function MarkPage() {
  return <><SiteHeader /><Mark /><SiteFooter /></>;
}
