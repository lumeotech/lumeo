import "server-only";
import type { NextRequest } from "next/server";
import { HOLDER_AI_TIMES, isHolder } from "@/lib/holders";
import { PIXEL_MIN } from "@/lib/pixels";
import { allow, clientIp } from "@/lib/rate";
import { withSession } from "@/server/account/http";
import { extraUse, papaExtra, testWallets } from "./service";
import { lumeoBalances, papaBalances } from "./store";

const AI_WINDOW = 10 * 60_000;
type Read = Map<string, { at: number; wei: bigint }>;

/** A balance, read from the chain at most once in ten minutes per wallet: only the extra use relies on it. */
const cached = (read: Read, from: (w: string[]) => Promise<bigint[]>) => async ([wallet]: string[]): Promise<bigint[]> => {
  const hit = read.get(wallet);
  if (hit && Date.now() - hit.at < AI_WINDOW) return [hit.wei];
  const [wei] = await from([wallet]);
  if (read.size > 1000) read.clear();
  read.set(wallet, { at: Date.now(), wei });
  return [wei];
};
const balances = cached(new Map(), lumeoBalances);
const papa = cached(new Map(), papaBalances);

/** Extra free renders a day for the signed-in wallet's partner tier ($PAPA); 0 when there is none. */
export const partnerRenders = (wallet: string | null | undefined) => papaExtra(wallet ?? null, papa);

/** The AI limit: `max` calls in ten minutes per address, and for a signed-in holder HOLDER_AI_TIMES as many. */
export async function allowAi(req: NextRequest, name: string, max: number): Promise<boolean> {
  if (allow(`${name}:${clientIp(req.headers)}`, max, AI_WINDOW)) return true;
  const wallet = (await withSession(req).catch(() => null))?.session?.wallet ?? null;
  const take = () => allow(`${name}:holder:${wallet}`, max * (HOLDER_AI_TIMES - 1), AI_WINDOW);
  return wallet && testWallets(process.env.HOLDER_TEST_WALLETS).has(wallet) ? take() : extraUse(wallet, balances, take);
}

/** Holder access for a signed-in wallet (1M $LUMEO, or a test wallet), with the balance read at most once in ten minutes. False when the chain can't be read. */
export async function hasAccess(wallet: string | null | undefined): Promise<boolean> {
  if (!wallet) return false;
  if (testWallets(process.env.HOLDER_TEST_WALLETS).has(wallet)) return true;
  try { return isHolder((await balances([wallet]))[0]); } catch { return false; }
}

/** A wallet on the Pixel share team list (secret PIXEL_TEAM). */
export const isTeam = (wallet: string) => (process.env.PIXEL_TEAM ?? "").toLowerCase().split(",").map((a) => a.trim()).includes(wallet.toLowerCase());

/** Pixel share: PIXEL_MIN $LUMEO, a team wallet (secret PIXEL_TEAM) or a test wallet. False when the chain can't be read. */
export async function canDraw(wallet: string | null | undefined): Promise<boolean> {
  if (!wallet) return false;
  if (isTeam(wallet) || testWallets(process.env.HOLDER_TEST_WALLETS).has(wallet)) return true;
  try { return (await balances([wallet]))[0] >= BigInt(PIXEL_MIN) * 10n ** 18n; } catch { return false; }
}
