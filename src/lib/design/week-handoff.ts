import type { FormatId } from "../formats.ts";

/** Studio's Batch hands its lines to /design's week planner (update 21) through this session-storage key. */
export const WEEK_HANDOFF_KEY = "lumeo.design.week";
export type WeekHandoff = { lines: string; format: FormatId };
