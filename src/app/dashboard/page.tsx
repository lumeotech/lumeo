import type { Metadata } from "next";
import Dashboard from "@/components/account/Dashboard";

export const metadata: Metadata = {
  title: "Designs · Lumeo",
  description: "Your designs, brand kits, templates and Hub in one place. Start from one sentence, or open a design where you left it. Sign in with a wallet (one signed message) to keep your kits and templates on every device.",
  robots: { index: false },
};

export default function DashboardPage() {
  return <Dashboard />;
}
