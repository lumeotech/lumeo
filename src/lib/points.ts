/**
 * Holder points: a count of the help a wallet gave Lumeo (drawing pixels for brands, catching copycats, judging
 * designs). Points are not money and never turn into tokens; what they unlock is put to a holder vote.
 */
export const POINTS = { pixel: 5, watch: 50, taste: 1 } as const;
export type PointKind = keyof typeof POINTS;
export const KIND_LABEL: Record<PointKind, string> = { pixel: "Pixels drawn", watch: "Copycats caught", taste: "Taste votes" };
/** At most this many taste votes and pixel jobs a wallet a day earn points, so nobody farms them. */
export const TASTE_A_DAY = 30;
export const PIXELS_A_DAY = 20;
export type Standing = { wallet: string; total: number; pixel: number; watch: number; taste: number };
export const noStanding = (wallet: string): Standing => ({ wallet, total: 0, pixel: 0, watch: 0, taste: 0 });
