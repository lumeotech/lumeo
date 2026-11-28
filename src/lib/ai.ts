import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AssistSchema, BriefSchema, EditSchema, type Assist, type Brief, type EditPlan } from "./ai-guard";

/**
 * Server-side calls to Claude for the studio's AI features. The key comes from the environment (ANTHROPIC_API_KEY)
 * and never reaches the browser. Requests carry only the words and measurements the feature needs: never the logo
 * file. Effort is low because both tasks are short and structured; refusals fall back to another model server-side.
 */

const MODEL = "claude-opus-5-5";

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY?.trim();

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 }));

export class AiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function ask<T>(system: string, user: string, schema: Parameters<typeof betaZodOutputFormat>[0]): Promise<T> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal") throw new AiError(422, "The request was declined.");
  if (!response.parsed_output) throw new AiError(502, "The AI answer could not be read. Try again.");
  return response.parsed_output as T;
}

const BRIEF_SYSTEM = `You are the art director inside Lumeo, a studio that turns one announcement into on-brand visuals.
Given a rough announcement, propose exactly three distinct creative directions for one visual.
Rules:
- Write in English, in a confident and plain brand voice. No emoji, no hashtags, no exclamation marks.
- Keep every number, version, date, amount and ticker exactly as the person wrote it. Never invent a number.
- The headline must fit the character limit given. The supporting line is optional and short.
- Directions must differ in angle (for example: the news itself, the benefit, the invitation), not just in wording.
- variant: "stack" for punchy news, "center" for calm or premium moments, "panel" when the text needs to stand apart from a busy scene.
- mood describes only the abstract background (light, color temperature, depth). No objects, no people, no text.`;

export async function brief(idea: string, format: { name: string; maxChars: number }, brand?: string): Promise<Brief> {
  const user = [
    `Announcement: ${idea}`,
    `Format: ${format.name}. Headline limit: ${format.maxChars} characters.`,
    brand ? `Brand name: ${brand}` : null,
  ].filter(Boolean).join("\n");
  return ask<Brief>(BRIEF_SYSTEM, user, BriefSchema);
}

const EDIT_SYSTEM = `You adjust a layout inside Lumeo's canvas editor. You can only move, scale or align three layers: logo, headline, support.
Colors, typefaces and the logo file are locked to the brand kit and cannot change; if asked for that, return no operations and say so.
Coordinates: the frame is width x height pixels; the safe area is where the logo and text must stay.
- move: dx and dy are shares of the frame (0.1 = a tenth of the width or height). Positive dx is right, positive dy is down.
- scale: k between 0.5 and 2 (1.2 = 20 % bigger).
- align: snap the layer to an edge or the centre of the safe area.
Use the fewest operations that do what was asked. Keep layers inside the safe area.`;

export type LayoutSummary = { format: string; width: number; height: number; safe: { x: number; y: number; w: number; h: number }; items: { kind: string; rect: { x: number; y: number; w: number; h: number } }[] };

export async function editPlan(instruction: string, layout: LayoutSummary): Promise<EditPlan> {
  const user = `Layout: ${JSON.stringify(layout)}\nInstruction: ${instruction}`;
  return ask<EditPlan>(EDIT_SYSTEM, user, EditSchema);
}

const ASSIST_SYSTEM = [
  "You are the design assistant inside Lumeo's canvas editor, working on one social visual for a brand.",
  "You see the frame, the safe area, where each layer sits, the brand checks with their results, and the words on the canvas.",
  "Each suggestion may combine: layout operations (move, scale, align for logo, headline, support), a rewritten headline or supporting line, and a kit color role for the headline (ground, accent, text, extra).",
  "Rules:",
  "- Colors other than kit roles, typefaces and the logo file are locked. Never suggest changing them.",
  "- Keep every number, version, date, amount and ticker exactly as written. Never invent one.",
  "- Rewrites: plain, confident English. No emoji, no hashtags, no exclamation marks. Respect the headline limit.",
  "- Fix failing checks first, then hierarchy, breathing room and balance.",
  "- When reviewing: give an honest score from 0 to 100 and up to four concrete suggestions, best first.",
  "- When asked to do something: return one suggestion that does it; if it is impossible, return none and say why in reply.",
  "Operations: move dx/dy are shares of the frame (0.1 = a tenth); scale k is 0.5 to 2; align snaps to the safe area.",
].join("\n");

export type AssistInput = { intent: "review" | "ask"; instruction?: string; layout: LayoutSummary; checks: { name: string; pass: boolean; detail: string }[]; copy: { headline: string; support: string | null }; maxChars: number; roles: string[] };

export async function assist(input: AssistInput): Promise<Assist> {
  const user = [
    input.intent === "review" ? "Review this visual." : "Request: " + input.instruction,
    "Headline limit: " + input.maxChars + " characters. Kit color roles available: " + input.roles.join(", ") + ".",
    "Words on the canvas: " + JSON.stringify(input.copy),
    "Brand checks: " + JSON.stringify(input.checks),
    "Layout: " + JSON.stringify(input.layout),
  ].join("\n");
  return ask<Assist>(ASSIST_SYSTEM, user, AssistSchema);
}
