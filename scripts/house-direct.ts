// The director: turns a brief into the house film's props (src/lib/house-film.ts), checked before they are written.
// Usage: node --experimental-strip-types --env-file=.env.local scripts/house-direct.ts <brief.md> [out.json]
// Uses ANTHROPIC_API_KEY (or an `ant auth login` profile when no key is set) and falls back to OPENROUTER_API_KEY.
// Then render: see video/src/index-house.tsx.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { HouseSchema, problemsOf, type House } from "../src/lib/house-film.ts";
import { askOpenRouter, OPENROUTER_MODEL } from "../src/lib/openrouter.ts";

const [briefPath, outPath = briefPath?.replace(/\.md$/, ".json")] = process.argv.slice(2);
if (!briefPath || outPath === briefPath) throw new Error("Usage: scripts/house-direct.ts <brief.md> [out.json]");

const PUBLIC = "video/public";
const assets = (readdirSync(PUBLIC, { recursive: true }) as string[]).map((p) => p.replaceAll("\\", "/")).filter((p) => /\.(png|jpe?g)$/i.test(p));

const SYSTEM = `You direct Lumeo's house film: a 16:9 video of about 20 seconds for X, aimed at US crypto builders. Lumeo is
"Brand in the browser. Pixels on shared GPUs. One brand, every visual." You only write the words and pick from the
options; the look is fixed in code.

The film: an opening with Lumeo's 3D coin and two short lines that state a crypto builder's problem (never the feature's
name), then one to three scenes that show the feature working, then a closing line on a moving scene, then an end card
with the site and the contract address (the code adds it, never write the CA).

Rules:
- American English, plain words. Line two of every pair is the turn and is drawn in the sunset gradient.
- Only facts from the brief. Every figure on a card is copied from the brief with the source the brief gives. With no
  figures, use steps or a shot instead of cards. Never invent numbers, users, partners or dates.
- A shot must be one path from the asset list that the brief says shows the feature.
- No hype words (revolutionary, game-changer, seamless, unlock), no exclamation marks, no "Tech update" label, no emoji.
- Say "GPU nodes", never name another team's network.
- The closing line is a short answer to the opening's problem, not a slogan.
- Each opening should look different from the last: vary the ground and the coin's side.`;

const example = readFileSync("brand/video/house/example.json", "utf8");
const exampleBrief = readFileSync("brand/video/house/example-brief.md", "utf8");
const brief = readFileSync(briefPath, "utf8");
const userOf = (problems: string[]) => `An earlier brief and the film made from it:
<example_brief>
${exampleBrief}</example_brief>
<example_film>
${example}</example_film>

Assets a shot may use:
${assets.join("\n")}

The brief for this film:
<brief>
${brief}</brief>${problems.length ? `\n\nYour last answer did not fit. Fix these and keep the rest:\n- ${problems.join("\n- ")}` : ""}`;

async function ask(problems: string[]): Promise<House> {
  if (!process.env.ANTHROPIC_API_KEY?.trim() && process.env.OPENROUTER_API_KEY?.trim())
    return askOpenRouter<House>(process.env.OPENROUTER_API_KEY.trim(), process.env.OPENROUTER_MODEL?.trim() || OPENROUTER_MODEL, SYSTEM, userOf(problems), HouseSchema);
  const response = await new Anthropic().beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(HouseSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: userOf(problems) }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error(`No film came back (${response.stop_reason}).`);
  return response.parsed_output;
}

// One second try with the problems named; a film that still does not fit is not written.
let film = await ask([]), problems = problemsOf(film, assets);
if (problems.length) { film = await ask(problems); problems = problemsOf(film, assets); }
if (problems.length) throw new Error(`The film still does not fit:\n${problems.join("\n")}`);
writeFileSync(outPath, `${JSON.stringify(film, null, 2)}\n`);
console.log(`${outPath}\nRender from video/: npx remotion render src/index-house.tsx House ../${outPath.replace(/\.json$/, ".mp4")} --props=../${outPath} --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js`);
