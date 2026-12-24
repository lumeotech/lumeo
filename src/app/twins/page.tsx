import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Twins from "@/components/twins/Twins";

export const metadata: Metadata = {
  title: "Look-alike domains · Lumeo",
  description: "Type your domain and see which look-alikes of it already exist in DNS, and which of those are set up to take mail.",
};

export default function TwinsPage() {
  return <><SiteHeader /><Twins /><SiteFooter /></>;
}
