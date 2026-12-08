import type { Metadata } from "next";
import DesignLoader from "@/components/design/DesignLoader";

export const metadata: Metadata = {
  title: "Lumeo Design",
  description: "A canvas editor locked to your brand kit: frames, layers and auto layout, six brand checks live on every frame with Auto-fix, figures from the chain with a proof QR, and one design in every format.",
};

export default function DesignPage() {
  return <DesignLoader />;
}
