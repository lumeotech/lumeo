import { simulate, type Drop, type Look } from "@/lib/marbles";

/** Works a drop out off the page's own thread, and tells how far it is on the way. */
export type MarblesAnswer = { part: number } | { drop: Drop };
const post = postMessage as unknown as (message: MarblesAnswer, transfer?: Transferable[]) => void;

onmessage = ({ data }: MessageEvent<Look>) => {
  const drop = simulate(data, (part) => post({ part }));
  post({ drop }, [drop.track.buffer]);
};
