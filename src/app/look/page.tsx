import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Look from "@/components/look/Look";

export const metadata: Metadata = {
  title: "First look · Lumeo",
  description: "See which part of your post people are likely to see first, and in what order, before you post it. A model of attention, not eye tracking, run in your browser.",
};

export default function LookPage() {
  return <Look header={<SiteHeader />} footer={<SiteFooter />} />;
}
