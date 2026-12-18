import { FORMATS as ALL_FORMATS } from "./formats.ts";
import { TEXT_VARIANTS } from "./layout.ts";
import { COUNTED } from "./token-link.ts";

/**
 * The shape of an opt-in studio event (POST /api/events): every allowed field has a type and a size, so a stored row
 * is small (MAX_BYTES) and holds only what the layout ranker reads. Pure, so it is tested (tests/events.test.ts).
 */
export const MAX_BYTES = 4_000;
/** Events stored per hour from one client, and in total per day for the whole deployment. */
export const PER_CLIENT_HOUR = 60;
export const DAILY_TOTAL = 5_000;

const KINDS = new Set(["download", "download-all"]);
const FORMATS = new Set<string>(ALL_FORMATS.map((f) => f.id));
const VARIANTS = new Set<string>([...TEXT_VARIANTS, "poster", "mark"]);

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e6;
const list = (v: unknown, max: number, ok: (x: unknown) => boolean) => Array.isArray(v) && v.length <= max && v.every(ok);
const word = (max: number) => (v: unknown) => typeof v === "string" && v.length <= max && /^[\w .-]*$/.test(v);

const CHECKS: Record<string, (v: unknown) => boolean> = {
  v: (v) => v === 1,
  kind: (v) => typeof v === "string" && KINDS.has(v),
  format: (v) => typeof v === "string" && FORMATS.has(v),
  formats: (v) => list(v, FORMATS.size, (f) => typeof f === "string" && FORMATS.has(f)),
  variants: (v) => list(v, 8, (x) => typeof x === "string" && VARIANTS.has(x)),
  shown: (v) => list(v, 8, (f) => list(f, 32, num)),
  chosen: (v) => int(v, -1, 7),
  edited: (v) => typeof v === "boolean",
  edits: (v) => list(v, 8, (e) => !!e && typeof e === "object" && !Array.isArray(e) && Object.keys(e).every((k) => ["kind", "dx", "dy", "k"].includes(k))
    && word(16)((e as Record<string, unknown>).kind) && ["dx", "dy", "k"].every((k) => (e as Record<string, unknown>)[k] === null || num((e as Record<string, unknown>)[k]))),
  fonts: (v) => list(v, 2, word(32)),
  colors: (v) => int(v, 0, 16),
  textLength: (v) => int(v, 0, 5000),
  figures: (v) => int(v, 0, 100),
  /** The chain of the contract address the kit was read from, for the chain trial; left out for every other kit. */
  chain: (v) => typeof v === "string" && [...COUNTED, "other"].includes(v),
};

/** The event as stored, or what is wrong with it. */
export function cleanEvent(e: unknown): Record<string, unknown> | string {
  if (!e || typeof e !== "object" || Array.isArray(e)) return "body must be an object";
  const ev = e as Record<string, unknown>;
  if (ev.v !== 1) return "v must be 1";
  if (!CHECKS.kind(ev.kind)) return "unknown kind";
  for (const [k, v] of Object.entries(ev)) {
    const check = CHECKS[k];
    if (!check) return `field not allowed: ${k}`;
    if (!check(v)) return `field ${k} has the wrong shape`;
  }
  return ev;
}
