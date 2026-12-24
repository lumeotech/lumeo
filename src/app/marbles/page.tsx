import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Marbles from "@/components/marbles/Marbles";

export const metadata: Metadata = {
  title: "Marble drop · Lumeo",
  description: "Pour thousands of glossy marbles into a glass cabinet and watch them settle into your logo. Save the drop as a video and the finished logo as a picture, all in your browser.",
};

export default function MarblesPage() {
  return <><SiteHeader /><Marbles /><SiteFooter /></>;
}
