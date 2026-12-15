import { z } from "zod";

/**
 * The house film: one video made from data instead of hand-placed scenes. The director (scripts/house-direct.ts) writes
 * these props from a brief, video/src/HouseFilm.tsx draws them. Times come from the scene count, never from the props.
 * The schema stays free of length limits (strict JSON schemas take few); problemsOf checks what keeps words on screen.
 */
export const GROUNDS = ["ink", "ember", "violet", "yellow", "navy"] as const;
export const SHADERS = ["silk:56", "silk:22", "twist:30", "twist:52", "orbit:40", "orbit:64", "glass:12", "glass:49"] as const;

const a = z.string().describe("Line one, ink or cream: the setup");
const b = z.string().describe("Line two, in the sunset gradient: the turn");

export const HouseSchema = z.object({
  open: z.object({
    a, b,
    ground: z.enum(GROUNDS).describe("The opening's flat ground color; the first frame is the X thumbnail"),
    coin: z.enum(["left", "right"]).describe("Which side the 3D Lumeo coin stands on; the words take the other side"),
    claims: z.array(z.string()).describe("0 to 3 short things on screen that lose their color when the problem lands, e.g. '10,000 holders'. Empty list for none"),
  }),
  scenes: z.array(z.object({
    kind: z.enum(["cards", "steps", "shot"]).describe("cards: dark cards with real figures. steps: a list that ticks off. shot: one real screenshot from the asset list"),
    a, b,
    cards: z.array(z.object({
      label: z.string().describe("What the figure is, a few words"),
      value: z.string().describe("The figure exactly as the brief gives it, e.g. '1,204' or '4.2 s'"),
      source: z.string().describe("Where the figure comes from, as the brief names it"),
    })).describe("kind cards: 1 to 3. Otherwise an empty list"),
    steps: z.array(z.string()).describe("kind steps: 2 to 4 short lines. Otherwise an empty list"),
    shot: z.string().nullable().describe("kind shot: one path from the asset list. Otherwise null"),
  })).describe("1 to 3 scenes that show the feature working"),
  said: z.object({ a, b, shader: z.enum(SHADERS).describe("The moving scene behind the closing line") }),
});
export type House = z.infer<typeof HouseSchema>;

/** In thirtieths of a second: the opening, each scene, the closing line. The end card comes after. */
export const OPEN = 62, SCENE = 110, SAID = 54;
export const timesOf = (h: House) => {
  const said = OPEN + h.scenes.length * SCENE;
  return { said, end: said + SAID, wipes: [...h.scenes.map((_, i) => OPEN + i * SCENE), said] };
};

const long = (s: string, max: number, what: string) => (s.length > max ? [`${what} "${s}" is ${s.length} characters; keep it to ${max}`] : []);

/** Counts and lengths the schema cannot state. `assets` are the paths a shot may use. Empty when the film fits. */
export function problemsOf(h: House, assets?: string[]): string[] {
  const out = [...long(h.open.a, 16, "Opening line one"), ...long(h.open.b, 16, "Opening line two"), ...long(`${h.said.a} ${h.said.b}`, 34, "The closing line")];
  if (h.open.claims.length > 3) out.push("Keep the opening to 3 claims at most");
  h.open.claims.forEach((c) => out.push(...long(c, 18, "Claim")));
  if (h.scenes.length < 1 || h.scenes.length > 3) out.push(`Use 1 to 3 scenes, not ${h.scenes.length}`);
  h.scenes.forEach((s, i) => {
    const n = `Scene ${i + 1}`;
    out.push(...long(`${s.a} ${s.b}`, 36, `${n}'s headline`));
    if (s.kind === "cards") {
      if (s.cards.length < 1 || s.cards.length > 3) out.push(`${n}: use 1 to 3 cards`);
      s.cards.forEach((c) => {
        out.push(...long(c.value, 9, `${n}: the value`), ...long(c.label, 24, `${n}: the label`), ...long(c.source, 44, `${n}: the source`));
        if (!c.source.trim()) out.push(`${n}: the card "${c.label}" needs a source`);
      });
    }
    if (s.kind === "steps") {
      if (s.steps.length < 2 || s.steps.length > 4) out.push(`${n}: use 2 to 4 steps`);
      s.steps.forEach((t) => out.push(...long(t, 34, `${n}: the step`)));
    }
    if (s.kind === "shot" && (!s.shot || (assets && !assets.includes(s.shot)))) out.push(`${n}: the shot must be one path from the asset list`);
  });
  return out;
}
