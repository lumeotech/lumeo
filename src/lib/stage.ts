import { SCENES as LOOKS, type SceneId } from "../components/live/shaders.ts";
import { cleanWords } from "./game/link.ts";

/**
 * /stage: a brand stage for live streams, made to be an OBS or Streamlabs browser source. Everything it shows is in the
 * link's query, so the copy pasted into OBS shows the same thing with no sign-in. Pure, so all of it is tested.
 *
 * - `kit`: a ready-made kit's id (or the Lumeo sample); `pack`: an own kit, packed as /play packs one (logo as a small picture);
 * - `scene`: soon, live, brb or end; `look`: one of the five /live scenes;
 * - `name` and `topic`: the lower third; `at`: when the stream starts, HH:MM on the clock of the machine showing it;
 * - `bg=clear`: no background, to sit over a camera; `hear=mic`: the live scene listens to the microphone.
 */

export const STAGE_SCENES = [
  { id: "soon", name: "Starting soon", title: ["Starting", "soon"] },
  { id: "live", name: "Live", title: [] },
  { id: "brb", name: "Be right back", title: ["Be right", "back"] },
  { id: "end", name: "Ending", title: ["Thanks for", "watching"] },
] as const;
export type StageScene = (typeof STAGE_SCENES)[number]["id"];

export const STAGE_LIMITS = { name: 40, topic: 80 } as const;

export type Setup = { kit: string; pack: string | null; scene: StageScene; look: SceneId; name: string; topic: string; at: string; clear: boolean; hear: "beat" | "mic" };

export const DEFAULT_SETUP: Setup = { kit: "kit_sample", pack: null, scene: "soon", look: "chrome", name: "", topic: "", at: "", clear: false, hear: "beat" };

const KIT_ID = /^(kit_sample|starter_[a-z]+)$/, PACK = /^1\.[\w-]+\.[\w-]+$/, CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A setup from a link's query (with or without the ?). Anything off falls back to the default, never to an error. */
export function readSetup(search: string): Setup {
  const q = new URLSearchParams(search), get = (k: string) => q.get(k) ?? "";
  const pack = get("pack");
  return {
    kit: KIT_ID.test(get("kit")) ? get("kit") : DEFAULT_SETUP.kit,
    pack: pack.length <= 6000 && PACK.test(pack) ? pack : null,
    scene: STAGE_SCENES.find((s) => s.id === get("scene"))?.id ?? DEFAULT_SETUP.scene,
    look: LOOKS.find((s) => s.id === get("look"))?.id ?? DEFAULT_SETUP.look,
    name: cleanWords(get("name"), STAGE_LIMITS.name),
    topic: cleanWords(get("topic"), STAGE_LIMITS.topic),
    at: CLOCK.test(get("at")) ? get("at") : "",
    clear: get("bg") === "clear",
    hear: get("hear") === "mic" ? "mic" : "beat",
  };
}

/** The query that gives back this setup, defaults left out so a link stays short. */
export function setupQuery(s: Setup): string {
  const q = new URLSearchParams();
  if (s.pack) q.set("pack", s.pack); else if (s.kit !== DEFAULT_SETUP.kit) q.set("kit", s.kit);
  if (s.scene !== DEFAULT_SETUP.scene) q.set("scene", s.scene);
  if (s.look !== DEFAULT_SETUP.look) q.set("look", s.look);
  if (s.name) q.set("name", s.name);
  if (s.topic) q.set("topic", s.topic);
  if (s.at) q.set("at", s.at);
  if (s.clear) q.set("bg", "clear");
  if (s.hear !== DEFAULT_SETUP.hear) q.set("hear", s.hear);
  return q.toString();
}

/**
 * Seconds from `now` to the next `at` (HH:MM, local time), or null with no time set. A time up to 12 hours behind has
 * passed and gives 0; one further back is tomorrow's, so 00:10 seen at 23:50 is 20 minutes away.
 */
export function secondsUntil(at: string, now: Date): number | null {
  if (!CLOCK.test(at)) return null;
  const [h, m] = at.split(":").map(Number), day = 86400;
  const left = (h * 3600 + m * 60 - (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) + day) % day;
  return left > day / 2 ? 0 : left;
}

/** 4:05, or 1:04:05 past an hour. */
export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** The scene a key picks on the stage: 1 to 4, in the order of STAGE_SCENES. */
export const sceneForKey = (key: string): StageScene | null => STAGE_SCENES[Number(key) - 1]?.id ?? null;
