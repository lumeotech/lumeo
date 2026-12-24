import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import StringArt from "@/components/thread/StringArt";

export const metadata: Metadata = {
  title: "String art · Lumeo",
  description: "Your logo wound in thread around a ring of nails: watch it wind, then make it for real with a nail template at full size and every step in order.",
};

export default function ThreadPage() {
  return <><SiteHeader /><StringArt /><SiteFooter /></>;
}
