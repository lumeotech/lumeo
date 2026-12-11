import "server-only";
import { hashKey, OWNER_KEY } from "@/lib/hub";
import { hubDb } from "@/server/hub/store";
import type { Deps } from "./service";
import { communityStore } from "./store";

export const OFF = "The community gallery is not switched on here yet.";
export const DOWN = "Storage is not reachable right now. Try again in a minute.";

/** The gallery's storage and the Hub owner check, or null when there is no database. */
export function deps(): Deps | null {
  const store = communityStore();
  if (!store) return null;
  return {
    store,
    ownsHub: async (slug, key) => {
      const hub = OWNER_KEY.test(key) ? await hubDb()?.bySlug(slug) : null;
      return !!hub && (await hashKey(key)) === hub.keyHash;
    },
  };
}
