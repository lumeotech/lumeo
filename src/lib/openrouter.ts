import { z } from "zod";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const OPENROUTER_MODEL = "anthropic/claude-opus-5.5";

/** The answers are a few short JSON fields (six translations at most): 2,000 tokens leaves room without waste. */
export const MAX_TOKENS = 2000;

export class AiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * OpenRouter's chat completions API with a strict JSON schema; the answer is checked against the zod schema. `onCost` gets
 * what OpenRouter charged in US dollars, also for an answer that is then refused here: it was paid for.
 */
export async function askOpenRouter<T>(key: string, model: string, system: string, user: string, schema: z.ZodType, onCost?: (usd: number) => void): Promise<T> {
  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: AbortSignal.timeout(25_000),
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        "HTTP-Referer": "https://lumeo.technology",
        "X-Title": "Lumeo",
      },
      body: JSON.stringify({
        model,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: `${system}

Answer with one JSON object that matches the given schema, and nothing else.` },
          { role: "user", content: user },
        ],
        response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: z.toJSONSchema(schema) } },
        // Only route to providers that honour the schema.
        provider: { require_parameters: true },
      }),
    });
  } catch {
    throw new AiError(504, "The AI took too long. Try again.");
  }
  if (!res.ok) {
    if (res.status === 429) throw new AiError(429, "The AI is busy. Try again in a minute.");
    if (res.status === 401) throw new AiError(401, "OpenRouter did not accept the key. Connect again.");
    if (res.status === 402) throw new AiError(402, "This OpenRouter key has no credit left. Add credit or raise its limit on OpenRouter.");
    throw new AiError(502, "The AI service is unavailable right now.");
  }
  const body = (await res.json().catch(() => null)) as { usage?: { cost?: number }; choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[] } | null;
  if (typeof body?.usage?.cost === "number") onCost?.(body.usage.cost);
  const choice = body?.choices?.[0];
  if (choice?.finish_reason === "content_filter" || choice?.message?.refusal) throw new AiError(422, "The request was declined.");
  const text = (choice?.message?.content ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AiError(502, "The AI answer could not be read. Try again.");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new AiError(502, "The AI answer could not be read. Try again.");
  return parsed.data as T;
}
