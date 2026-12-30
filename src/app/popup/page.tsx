import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Popup from "@/components/popup/Popup";

export const metadata: Metadata = {
  title: "Your logo as a pop-up card · Lumeo",
  description: "Your logo becomes a real pop-up card, cut from one sheet of paper. Open it on screen, then save the print file with every line to cut and fold, for US Letter or A4.",
};

export default function PopupPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Popup />
      <SiteFooter />
    </div>
  );
}
