/**
 * Number fields of the /design panels, as in professional design tools: a field takes a value or a small sum
 * ("1600/2", "96 + 24"), a field starting with +, * or / changes the current value ("+10", "*2"), and the label can be
 * dragged to scrub the value. Several layers with different values show as "Mixed"; a change applies to each.
 */

/** Evaluates + - * / and brackets over numbers; null for anything else. No eval: a tiny recursive descent parser. */
export function evalSum(src: string): number | null {
  const s = src.replace(/,/g, ".").replace(/\s+/g, "");
  if (!s || s.length > 64 || !/^[\d.+\-*/()]+$/.test(s)) return null;
  let i = 0;
  const num = (): number | null => {
    if (s[i] === "(") { i++; const v = sum(); if (s[i] !== ")") return null; i++; return v; }
    if (s[i] === "-") { i++; const v = num(); return v === null ? null : -v; }
    if (s[i] === "+") { i++; return num(); }
    const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const product = (): number | null => {
    let v = num();
    while (v !== null && (s[i] === "*" || s[i] === "/")) {
      const op = s[i++];
      const r = num();
      if (r === null) return null;
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number | null => {
    let v = product();
    while (v !== null && (s[i] === "+" || s[i] === "-")) {
      const op = s[i++];
      const r = product();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  return v !== null && i === s.length && Number.isFinite(v) ? v : null;
}

/**
 * What a typed field means for a layer whose value is `current`: null when it is not a number. "+10", "*2" and "/2"
 * change the current value; anything else is the new value (so "-5" is minus five, like everywhere else).
 */
export function resolveInput(input: string, current: number): number | null {
  const t = input.trim();
  if (/^[+*/]/.test(t)) {
    const r = evalSum(t.slice(1));
    if (r === null) return null;
    const v = t[0] === "+" ? current + r : t[0] === "*" ? current * r : current / r;
    return Number.isFinite(v) ? v : null;
  }
  return evalSum(t);
}

/** The shared value of several layers, or null when they differ ("Mixed"). */
export function shared(values: number[], tol = 0.005): number | null {
  if (!values.length) return null;
  return values.every((v) => Math.abs(v - values[0]) <= tol) ? values[0] : null;
}

/** A value scrubbed from `start` by dragging `dx` screen pixels: one step per 2 px, ten with Shift, a tenth with Alt. */
export function scrub(start: number, dx: number, step: number, mod: { shift?: boolean; alt?: boolean } = {}): number {
  const k = mod.shift ? 10 : mod.alt ? 0.1 : 1;
  const v = start + Math.round(dx / 2) * step * k;
  const digits = Math.max(0, -Math.floor(Math.log10(step * k)) + 0);
  return Number(v.toFixed(Math.min(4, digits)));
}

export const clamp = (v: number, min?: number, max?: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));

/** How a value reads in a field: at most two decimals, no trailing zeros. */
export const fmtNum = (v: number) => String(Math.round(v * 100) / 100);
