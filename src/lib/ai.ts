import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { aiDailyLimit, memoryCounter, neonCounter, takeAiCall } from "./ai-budget";
import { AiError, askOpenRouter, MAX_TOKENS, OPENROUTER_MODEL } from "./openrouter";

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

type Provider = "anthropic" | "openrouter";
export const aiProvider = (): Provider | null =>
  process.env.ANTHROPIC_API_KEY?.trim() ? "anthropic" : process.env.OPENROUTER_API_KEY?.trim() ? "openrouter" : null;
export const aiConfigured = () => aiProvider() !== null;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 }));

type Schema = Parameters<typeof betaZodOutputFormat>[0];

const localBudget = memoryCounter();

export async function ask<T>(system: string, user: string, schema: z.ZodType): Promise<T> {
  if (!(await takeAiCall(neonCounter(), localBudget, aiDailyLimit()))) throw new AiError(503, "The AI has reached today's limit on this deployment. Try again tomorrow.");
  if (aiProvider() === "anthropic") return askAnthropic<T>(system, user, schema as Schema);
  try {
    return await askOpenRouter<T>(process.env.OPENROUTER_API_KEY!.trim(), process.env.OPENROUTER_MODEL?.trim() || OPENROUTER_MODEL, system, user, schema);
  } catch (e) {
    // Lumeo's own key or credit: nothing the visitor can fix.
    if (e instanceof AiError && (e.status === 401 || e.status === 402)) throw new AiError(503, "The AI is paused on this deployment. Try again later.");
    throw e;
  }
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
