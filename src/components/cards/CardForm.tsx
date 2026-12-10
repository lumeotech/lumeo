"use client";

import type { CardSpec, CardType } from "@/lib/cards";
import { CountdownForm, LeaderboardForm, MilestoneForm, PartnershipForm, RecapForm, StatsForm } from "./DataForms";
import PnlForm from "./PnlForm";

/** The card types Studio and Design offer today, in picker order (Announcement is Studio's own sentence flow). */
export const READY_CARDS: CardType[] = ["announcement", "pnl", "milestone", "stats", "recap", "leaderboard", "countdown", "partnership"];

/** The inputs for one card type; reports the card it describes (or null while it is incomplete). */
export default function CardForm({ type, onSpec, compact, startTyped }: { type: CardType; onSpec: (s: CardSpec | null) => void; compact?: boolean; startTyped?: boolean }) {
  switch (type) {
    case "pnl": return <PnlForm onSpec={onSpec} compact={compact} startTyped={startTyped} />;
    case "milestone": return <MilestoneForm onSpec={onSpec} />;
    case "stats": return <StatsForm onSpec={onSpec} />;
    case "recap": return <RecapForm onSpec={onSpec} />;
    case "leaderboard": return <LeaderboardForm onSpec={onSpec} />;
    case "countdown": return <CountdownForm onSpec={onSpec} />;
    case "partnership": return <PartnershipForm onSpec={onSpec} />;
    default: return null;
  }
}
