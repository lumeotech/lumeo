import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiDailyLimit, memoryCounter, neonCounter, takeAiCall } from "./ai-budget";
import { AgentWriteSchema, AssistSchema, BriefSchema, EditSchema, SlotDraftSchema, type Assist, type Brief, type EditPlan } from "./ai-guard";
import { CaptionSchema, type CaptionAnswer } from "./caption";
import { TranslateSchema, type TranslateAnswer } from "./translate";

/**
 * Server-side calls to Claude for the studio's AI features. Keys come from the environment and never reach the
 * browser. Requests carry only the words and measurements the feature needs: never the logo file.
 *
 * Two routes to the same model family:
 * - ANTHROPIC_API_KEY: the Anthropic API directly (claude-opus-5-5, low effort, server-side fallback on refusal).
 * - OPENROUTER_API_KEY: OpenRouter, for now (OPENROUTER_MODEL, default anthropic/claude-opus-5.5), with a strict JSON
 *   schema and only providers that support it.
 * When both are set, the Anthropic API is used. Either way the answer is validated against the same zod schema.
 */

const MODEL = "claude-opus-5-5";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_DEFAULT_MODEL = "anthropic/claude-opus-5.5";

type Provider = "anthropic" | "openrouter";
export const aiProvider = (): Provider | null =>
  process.env.ANTHROPIC_API_KEY?.trim() ? "anthropic" : process.env.OPENROUTER_API_KEY?.trim() ? "openrouter" : null;
export const aiConfigured = () => aiProvider() !== null;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 }));

export class AiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Schema = Parameters<typeof betaZodOutputFormat>[0];

/** The answers are a few short JSON fields (six translations at most): 2,000 tokens leaves room without waste. */
const MAX_TOKENS = 2000;
const localBudget = memoryCounter();

async function ask<T>(system: string, user: string, schema: Schema): Promise<T> {
  if (!(await takeAiCall(neonCounter(), localBudget, aiDailyLimit()))) throw new AiError(503, "The AI has reached today's limit on this deployment. Try again tomorrow.");
  return aiProvider() === "openrouter" ? askOpenRouter<T>(system, user, schema) : askAnthropic<T>(system, user, schema);
}

async function askAnthropic<T>(system: string, user: string, schema: Schema): Promise<T> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: MAX_TOKENS,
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

/** OpenRouter's chat completions API with a strict JSON schema; the answer is checked against the zod schema. */
async function askOpenRouter<T>(system: string, user: string, schema: Schema): Promise<T> {
  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: AbortSignal.timeout(25_000),
      headers: {
        authorization: `Bearer ${process.env.OPENROUTER_API_KEY?.trim()}`,
        "content-type": "application/json",
        "HTTP-Referer": "https://lumeo.technology",
        "X-Title": "Lumeo",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL?.trim() || OPENROUTER_DEFAULT_MODEL,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: `${system}

Answer with one JSON object that matches the given schema, and nothing else.` },
          { role: "user", content: user },
        ],
        response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: z.toJSONSchema(schema as z.ZodType) } },
        // Only route to providers that honour the schema.
        provider: { require_parameters: true },
      }),
    });
  } catch {
    throw new AiError(504, "The AI took too long. Try again.");
  }
  if (!res.ok) {
    if (res.status === 429) throw new AiError(429, "The AI is busy. Try again in a minute.");
    if (res.status === 402) throw new AiError(503, "The AI is paused on this deployment. Try again later.");
    throw new AiError(502, "The AI service is unavailable right now.");
  }
  const body = (await res.json().catch(() => null)) as { choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[] } | null;
  const choice = body?.choices?.[0];
  if (choice?.finish_reason === "content_filter" || choice?.message?.refusal) throw new AiError(422, "The request was declined.");
  const text = (choice?.message?.content ?? "").trim().replace(/^```(?:json)?s*|s*```$/g, "");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AiError(502, "The AI answer could not be read. Try again.");
  }
  const parsed = (schema as z.ZodType).safeParse(data);
  if (!parsed.success) throw new AiError(502, "The AI answer could not be read. Try again.");
  return parsed.data as T;
}

const BRIEF_SYSTEM = `You are the art director inside Lumeo, a studio that turns one announcement into on-brand visuals.
Given a rough announcement, propose exactly three distinct creative directions for one visual.
Rules:
- Write in English, in a confident and plain brand voice. No emoji, no hashtags, no exclamation marks.
- Keep every number, version, date, amount and ticker exactly as the person wrote it. Never invent a number.
- The headline must fit the character limit given. The supporting line is optional and short.
- Directions must differ in angle (for example: the news itself, the benefit, the invitation), not just in wording.
- variant: "stack" for punchy news, "center" for calm or premium moments, "panel" when the text needs to stand apart from a busy scene, "float" for events and recaps, "badge" for releases and short news with a label, "quote" for a line someone said, "stat" only when the sentence has a number worth showing very large.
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
Use the fewest operations that do what was asked. Keep layers inside the safe area.
When textZone is given, the headline and supporting line must stay inside it: it is their scrim, where contrast is guaranteed. Size and move text so it still fits there.`;

export type LayoutSummary = { format: string; width: number; height: number; safe: { x: number; y: number; w: number; h: number }; textZone?: { x: number; y: number; w: number; h: number } | null; items: { kind: string; rect: { x: number; y: number; w: number; h: number } }[] };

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
  "- When the layout has a textZone, the headline and supporting line must stay inside it (it is their scrim, where contrast is guaranteed). Make text bigger only as far as it still fits there.",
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

const AGENT_SYSTEM = [
  "You write announcements for a crypto project's own account, inside Lumeo's agent. The input is one on-chain event that really happened.",
  "Write exactly three options, each a different angle (for example: the plain fact, what it means for holders, a short invitation to verify it on the explorer).",
  "Each option has a headline for the visual, an optional short supporting line, and a post text for X.",
  "Rules:",
  "- The figure is given exactly. Copy it character for character into the headline and the post. Never round it, shorten it (no 91M, no 91.4 million), convert it or add any other number, date, percentage, price or ticker with a $ sign.",
  "- Say only what the event shows: a burn sent tokens to the burn address so they can never move again; a mint created new supply. No claims about price, value, supply share or future plans. Do not say who sent the tokens (no \"we burned\"): the chain shows what happened, not who decided it.",
  "- Plain, confident English. No emoji, no hashtags, no exclamation marks, no links (Lumeo adds the explorer link).",
  "- The headline must fit the character limit given.",
].join("\n");

export type AgentEventInput = { kind: "burn" | "mint"; figure: string; symbol: string; tokenName: string; chain: string };

export async function agentWrite(e: AgentEventInput, format: { name: string; maxChars: number }) {
  const user = [
    `Event: ${e.kind}`,
    `Figure (copy exactly): ${e.figure}`,
    `Token: ${e.tokenName} (symbol ${e.symbol}) on ${e.chain}`,
    `Format: ${format.name}. Headline limit: ${format.maxChars} characters.`,
  ].join("\n");
  return ask<z.infer<typeof AgentWriteSchema>>(AGENT_SYSTEM, user, AgentWriteSchema);
}

const SLOTS_SYSTEM = [
  "You fill the slots of one video in a brand's locked video series, inside Lumeo. The layout is fixed; you only write the words.",
  "Slots: a short kicker, a two-line headline (line 2 is the payoff), 3 or 4 proof rows (a label and a figure), and one takeaway sentence.",
  "Rules:",
  "- Every row value must be copied character for character from the sentence: never round, convert, shorten or invent one. One row per figure; if the sentence has fewer than 3 figures, give only those.",
  "- The kicker, headline and takeaway may only use figures the sentence has.",
  "- Plain, confident American English. No emoji, no hashtags, no exclamation marks.",
  "- Keep to the limits given in each field: the layout cannot grow.",
].join("\n");

export async function draftSlotsAi(sentence: string, brand?: string | null) {
  const user = [`Sentence: ${JSON.stringify(sentence)}`, brand ? `Brand name: ${brand}` : null].filter(Boolean).join("\n");
  return ask<z.infer<typeof SlotDraftSchema>>(SLOTS_SYSTEM, user, SlotDraftSchema);
}

const CAPTION_SYSTEM = [
  "You write the post that goes with a finished brand visual, inside Lumeo. You get the words printed on the visual.",
  "Write exactly three captions for X, each a different angle (for example: the news itself, why it matters, an invitation), and one alt text for the image.",
  "Rules:",
  "- Every number, version, date, amount, percentage and ticker in a caption must be copied character for character from the words on the visual. Never round, shorten (no 91M), convert or add one.",
  "- Say only what the visual says; add no claims, prices, dates or promises it does not make.",
  "- Plain, confident English. No emoji, no hashtags, no exclamation marks, no links (the person adds their own).",
  "- Each caption at most 240 characters.",
  "- Alt text: one or two plain sentences for someone who cannot see the image: what kind of visual it is, the brand, and every word printed on it, exactly. No opinion, at most 400 characters.",
].join("\n");

export type CaptionInput = { headline: string; support: string | null; format: string; brand?: string | null; proof?: boolean };

export async function captions(input: CaptionInput): Promise<CaptionAnswer> {
  const user = [
    `Words on the visual: ${JSON.stringify({ headline: input.headline, support: input.support })}`,
    `Format: ${input.format}.`,
    input.brand ? `Brand name: ${input.brand}` : null,
    input.proof ? "The visual also carries a small proof line and a QR code that link to the transaction on the explorer." : null,
  ].filter(Boolean).join("\n");
  return ask<CaptionAnswer>(CAPTION_SYSTEM, user, CaptionSchema);
}

const TRANSLATE_SYSTEM = [
  "You translate the words printed on a social media visual for a brand, so the same visual can be posted in other languages.",
  "Rules:",
  "- Natural, plain marketing copy a native speaker would print, not a word-for-word rendering. Same meaning, same tone.",
  "- Copy every number, version, date, time, amount, percentage, ticker, product name, brand name and URL exactly as written, character for character. Never add a number or drop one.",
  "- Keep figures in Western digits (0-9) with the original's separators and signs, also in Arabic, Hindi, Thai, Chinese and Japanese: never Eastern Arabic or Devanagari digits, never full-width digits.",
  "- Write each language in its own script (Japanese in kana and kanji, Chinese in simplified characters, Korean in Hangul, Hindi in Devanagari, Thai in Thai, Arabic in Arabic); keep Latin names and versions such as v2 as they are.",
  "- Keep it as short as the original or shorter: the headline must fit the character limit given; text on an image must stay readable.",
  "- No emoji, no hashtags, no exclamation marks that the original does not have.",
  "- One entry per language asked for, with its language code. If the original has no supporting line, support is null.",
].join("\n");

export type TranslateInput = { headline: string; support: string | null; langs: { id: string; name: string }[]; maxChars: number; brand?: string | null };

export async function translate(input: TranslateInput): Promise<TranslateAnswer> {
  const user = [
    `Words on the visual: ${JSON.stringify({ headline: input.headline, support: input.support })}`,
    `Translate into: ${input.langs.map((l) => `${l.name} (${l.id})`).join(", ")}.`,
    `Headline limit: ${input.maxChars} characters.`,
    input.brand ? `Brand name (never translated): ${input.brand}` : null,
  ].filter(Boolean).join("\n");
  return ask<TranslateAnswer>(TRANSLATE_SYSTEM, user, TranslateSchema);
}
