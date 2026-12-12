import "server-only";
import type { NextRequest } from "next/server";
import { HOLDER_AI_TIMES } from "@/lib/holders";
import { allow, clientIp } from "@/lib/rate";
import { withSession } from "@/server/account/http";
import { extraUse, testWallets } from "./service";
import { lumeoBalances } from "./store";

const AI_WINDOW = 10 * 60_000;
const read = new Map<string, { at: number; wei: bigint }>();

/** A balance, read from the chain at most once in ten minutes per wallet: only the extra AI use relies on it. */
async function balances([wallet]: string[]): Promise<bigint[]> {
  const hit = read.get(wallet);
  if (hit && Date.now() - hit.at < AI_WINDOW) return [hit.wei];
  const [wei] = await lumeoBalances([wallet]);
  if (read.size > 1000) read.clear();
  read.set(wallet, { at: Date.now(), wei });
  return [wei];
}

/** The AI limit: `max` calls in ten minutes per address, and for a signed-in holder HOLDER_AI_TIMES as many. */
export async function allowAi(req: NextRequest, name: string, max: number): Promise<boolean> {
  if (allow(`${name}:${clientIp(req.headers)}`, max, AI_WINDOW)) return true;
  const wallet = (await withSession(req).catch(() => null))?.session?.wallet ?? null;
  const take = () => allow(`${name}:holder:${wallet}`, max * (HOLDER_AI_TIMES - 1), AI_WINDOW);
  return wallet && testWallets(process.env.HOLDER_TEST_WALLETS).has(wallet) ? take() : extraUse(wallet, balances, take);
}
