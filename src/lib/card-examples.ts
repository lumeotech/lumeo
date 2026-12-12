import type { CardSpec, CardType } from "./cards.ts";
import { COUNTDOWN_EXAMPLE, countdownSpec, exampleMark, PARTNERSHIP_EXAMPLE, partnershipSpec, MILESTONE_EXAMPLE, milestoneSpec, RECAP_EXAMPLE, recapSpec } from "./data-cards.ts";
import { manualWords, PNL_EXAMPLE, pnlSpec } from "./pnl-card.ts";

/** Shown on example cards whose real version comes from the chain: these figures are made up. */
export const EXAMPLE_LINE = "Example figures: yours are read from the chain, with a proof QR";

/** Each card type's example (for /use-cases), with a made-up project. Null for Announcement. */
export function cardExample(card: CardType, now = new Date(), markColor = "#F4EDE4"): CardSpec | null {
  const ok = (s: CardSpec | { error: string }) => ("error" in s ? null : s);
  switch (card) {
    case "pnl": { const w = manualWords(PNL_EXAMPLE); return "error" in w ? null : pnlSpec(w); }
    case "milestone": return ok(milestoneSpec(MILESTONE_EXAMPLE));
    case "recap": return ok(recapSpec(RECAP_EXAMPLE));
    case "countdown": return ok(countdownSpec({ ...COUNTDOWN_EXAMPLE(now), event: "AMA with the team", people: [{ src: null, name: "Mira Okafor", role: "Founder" }, { src: null, name: "Jun Park", role: "Lead engineer" }] }, now));
    case "partnership": return ok(partnershipSpec(PARTNERSHIP_EXAMPLE, exampleMark("Northwind", markColor)));
    case "stats": return {
      kicker: "ORBIT · Volume · last 1 hour", hero: "48,210.5", sub: "ORBIT moved · +12.4% in the second half", subSignal: "gain",
      chart: { kind: "bars", series: [0.42, 0.55, 0.38, 0.61, 0.7, 0.52, 0.66, 0.8, 0.74, 0.9, 0.85, 1] }, footer: "17:00–18:00 UTC", proof: { line: EXAMPLE_LINE, qr: null },
    };
    case "leaderboard": return {
      kicker: "ORBIT · Top receivers · last 1 hour", hero: "Top 5", sub: "wallets that received the most ORBIT",
      rows: [["0x3f2a…91c4", "12,480"], ["0x8b10…07de", "9,215.5"], ["0xc4e7…5a20", "7,002"], ["0x19d3…e8b1", "4,860.25"], ["0x7a55…2f09", "3,111"]].map(([who, value], i) => ({ rank: String(i + 1), who, value })),
      footer: "17:00–18:00 UTC", proof: { line: EXAMPLE_LINE, qr: null },
    };
    case "wrapped": return {
      kicker: "2026 on Robinhood Chain · Wrapped", hero: "412", sub: "swaps · most traded: ORBIT, 88x",
      chart: { kind: "bars", series: [0, 4, 21, 38, 52, 61, 77, 94, 65] },
      tiles: [{ label: "Tokens traded", value: "37" }, { label: "Volume", value: "$48,210" }, { label: "Days trading", value: "63" }, { label: "Best: ORBIT", value: "+$1,204", signal: "gain" }],
      footer: "0x3f2a…91c4 · first swap May 14, 2026", proof: { line: EXAMPLE_LINE, qr: null },
    };
    default: return null;
  }
}
