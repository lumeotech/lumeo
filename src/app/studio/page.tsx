import type { Metadata } from "next";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "Lumeo Studio preview",
  description: "Try the Lumeo layout engine in your browser: set a brand kit, pick a format, write one sentence and download on-brand PNGs.",
};

export default function StudioPage() {
  return <Studio />;
}
