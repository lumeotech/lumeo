/**
 * Holder access: a wallet that holds HOLDER_MIN $LUMEO gets new tools EARLY_DAYS before everyone else, more AI use and one vote in
 * the open poll. Everything that is free stays free. Nothing is locked or moved: the server reads the balance.
 */
export const HOLDER_MIN = 1_000_000;
export const EARLY_DAYS = 7;
/** Holders get this many times the AI limit in Studio and Design (src/server/holders/access.ts). */
export const HOLDER_AI_TIMES = 3;

/** $LUMEO has 18 decimals. */
export const isHolder = (wei: bigint) => wei >= BigInt(HOLDER_MIN) * 10n ** 18n;
export const wholeTokens = (wei: bigint) => Number(wei / 10n ** 18n);

/**
 * Partner tier, the Paparazzi collab: a wallet holding PAPA_MIN $PAPA (0.1% of its 1B supply, 18 decimals) gets
 * PAPA_EXTRA more free GPU renders a day in Studio. It stacks with the $LUMEO tier, which raises the AI limit instead.
 */
export const PAPA_TOKEN = "0x8adb88f79c991d572d82144ae6ca8516df2420fc";
export const PAPA_MIN = 1_000_000;
export const PAPA_EXTRA = 3;
export const isPapaHolder = (wei: bigint) => wei >= BigInt(PAPA_MIN) * 10n ** 18n;

/** True when a tool released at `releasedAt` (ISO) is open to this visitor: holders at once, everyone after EARLY_DAYS. */
export const earlyOpen = (releasedAt: string, holder: boolean, now = Date.now()) =>
  now >= Date.parse(releasedAt) && (holder || now >= Date.parse(releasedAt) + EARLY_DAYS * 86_400_000);

export type Poll = { id: string; question: string; closesAt: string; options: { id: string; label: string; note: string }[] };

// shortcut: the poll lives in code, so a new one needs a deploy; move it to the database if polls change between deploys.
export const POLL: Poll = {
  id: "2026-12-next",
  question: "What should we build next?",
  closesAt: "2026-12-21T15:00:00Z",
  options: [
    { id: "telegram", label: "Telegram bot", note: "Send a sentence or a transaction, get the post back in your kit." },
    { id: "video", label: "Brand videos as MP4", note: "Save the video you see in Studio as a file." },
    { id: "keys", label: "Your own API key", note: "Make a key in the dashboard, with higher limits for bots." },
  ],
};

export type PollView = { id: string; question: string; closesAt: string; closed: boolean; counts: Record<string, number> | null; mine: string | null };
/** `testing`: access given by HOLDER_TEST_WALLETS and not by the balance. */
export type HolderView = { wallet: string | null; tokens: number | null; holder: boolean; testing: boolean; poll: PollView };
