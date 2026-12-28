import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Floor from "@/components/floor/Floor";

export const metadata: Metadata = {
  title: "Floor illusion · Lumeo",
  description: "Your logo as a floor picture that seems to stand up. Flat on the floor it is a long smear, from one spot it looks solid. Print it at home on plain paper: a PDF at true size with page numbers, a map and the spot to stand on.",
};

export default function FloorPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Floor />
      <SiteFooter />
    </div>
  );
}
