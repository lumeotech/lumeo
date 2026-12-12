"use client";

import type { CardSpec, CardType } from "@/lib/cards";
import { CountdownForm, LeaderboardForm, MilestoneForm, PartnershipForm, RecapForm, StatsForm, WrappedForm } from "./DataForms";
import PnlForm from "./PnlForm";

/** The card types Studio and Design offer today, in picker order (Announcement is Studio's own sentence flow). */
export const READY_CARDS: CardType[] = ["announcement", "pnl", "wrapped", "milestone", "stats", "recap", "leaderboard", "countdown", "partnership"];

/** The inputs for one card type; reports the card it describes (or null while it is incomplete). */
/** markColor: the kit's text color, for the example partner mark shown until a real logo is added. */
export default function CardForm({ type, onSpec, compact, startTyped, markColor = "#888888" }: { type: CardType; onSpec: (s: CardSpec | null) => void; compact?: boolean; startTyped?: boolean; markColor?: string }) {
  switch (type) {
    case "pnl": return <PnlForm onSpec={onSpec} compact={compact} startTyped={startTyped} />;
    case "milestone": return <MilestoneForm onSpec={onSpec} />;
    case "stats": return <StatsForm onSpec={onSpec} />;
    case "recap": return <RecapForm onSpec={onSpec} />;
    case "leaderboard": return <LeaderboardForm onSpec={onSpec} />;
    case "countdown": return <CountdownForm onSpec={onSpec} />;
    case "partnership": return <PartnershipForm onSpec={onSpec} markColor={markColor} />;
    case "wrapped": return <WrappedForm onSpec={onSpec} />;
    default: return null;
  }
}
