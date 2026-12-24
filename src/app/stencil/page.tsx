import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Stencil from "@/components/stencil/Stencil";

export const metadata: Metadata = {
  title: "Stencil · Lumeo",
  description: "Your logo as a spray-paint stencil you can cut: bridges added where pieces would fall out, a cut file in mm, an A4 print with crop marks, and a picture of it sprayed on a wall.",
};

export default function StencilPage() {
  return <><SiteHeader /><Stencil /><SiteFooter /></>;
}
