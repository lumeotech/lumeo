import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Duo from "@/components/duo/Duo";

export const metadata: Metadata = {
  title: "Two in one picture · Lumeo",
  description: "One PNG that shows your logo on a light page and a different picture on a dark one. Made in your browser from a kit, a short message or two pictures of your own.",
};

export default function DuoPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Duo />
      <SiteFooter />
    </div>
  );
}
