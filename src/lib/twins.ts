/**
 * /twins: which look-alikes of a domain already exist. The look-alikes are made here (letters swapped, dropped and
 * doubled, keys next door, characters that look the same, words added, other endings) and looked up in public DNS over
 * HTTPS, straight from the visitor's browser. A name in DNS says somebody holds it, nothing about who or why, so
 * nothing here calls a domain fake. Pure but for the lookups, whose fetch can be handed in.
 */

/** How many names one check looks up at most. */
export const MAX_NAMES = 150;

/** Second-level endings people register under (co.uk, com.au, web.id); a short list, so `example.co.uk` keeps its name. */
const TWO_PART = /^(ac|biz|co|com|desa|edu|go|gob|gov|gv|ltd|me|mil|my|ne|net|nom|or|org|plc|sch|web)\.[a-z]{2}$/;

export type Domain = { /** The part people read as the name, in ASCII. */ name: string; ending: string; /** name.ending */ full: string };

const asciiHost = (host: string): string | null => { try { return new URL(`http://${host}`).hostname; } catch { return null; } };
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** The registrable domain in whatever was typed or pasted (an address, an email, an IDN), or why it is not one. */
export function readDomain(input: string): Domain | { error: string } {
  const no = { error: "Type a domain, like yourbrand.com." };
  const raw = input.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^[^/?#]*@/, "").split(/[/?#\s]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (!raw || raw.length > 253) return no;
  const host = asciiHost(raw), labels = host?.split(".") ?? [];
  if (!host || labels.length < 2 || !labels.every((l) => LABEL.test(l)) || /^\d+$/.test(labels.at(-1)!)) return no;
  const n = labels.length >= 2 && TWO_PART.test(labels.slice(-2).join(".")) ? 2 : 1;
  if (labels.length <= n) return { error: "That is an ending on its own. Type the whole domain, like yourbrand.com." };
  const name = labels[labels.length - n - 1], ending = labels.slice(-n).join(".");
  return { name, ending, full: `${name}.${ending}` };
}

export type Kind = "looks" | "script" | "swapped" | "doubled" | "dropped" | "typo" | "hyphen" | "plural" | "ending" | "word";
export const KIND_NAME: Record<Kind, string> = {
  looks: "Characters that look alike", script: "Letters from another alphabet", swapped: "Two letters swapped", doubled: "A letter doubled", dropped: "A letter missing",
  typo: "The key next door", hyphen: "A hyphen added or gone", plural: "An s added or gone", ending: "Another ending", word: "A word added",
};

export type Twin = { /** What DNS is asked for, in ASCII. */ domain: string; /** As a person sees it; differs from `domain` when it has other letters. */ shown: string; kind: Kind; /** Lower looks closer. */ far: number };

/** ASCII characters and pairs that pass for another at a glance. */
const LOOKS: [string, string][] = [["m", "rn"], ["rn", "m"], ["l", "i"], ["i", "l"], ["l", "1"], ["i", "1"], ["1", "l"], ["o", "0"], ["0", "o"], ["w", "vv"], ["vv", "w"], ["d", "cl"], ["cl", "d"], ["n", "r"], ["e", "3"], ["s", "5"], ["5", "s"], ["b", "8"], ["g", "q"], ["q", "g"], ["u", "v"], ["v", "u"], ["a", "4"], ["z", "2"]];
/** How far those are: rn for m can't be told apart in many fonts, 4 for a can. */
const FAR_LOOKS: Record<string, number> = { "m>rn": 0, "rn>m": 0, "l>i": 0, "i>l": 0, "l>1": 0, "i>1": 0.2, "1>l": 0, "o>0": 0.1, "0>o": 0.1, "w>vv": 0.1, "vv>w": 0.1, "d>cl": 0.2, "cl>d": 0.2 };
/** Cyrillic letters drawn like Latin ones. */
const CYRILLIC: Record<string, string> = { a: "а", c: "с", d: "ԁ", e: "е", h: "һ", i: "і", j: "ј", l: "ӏ", o: "о", p: "р", q: "ԛ", s: "ѕ", w: "ԝ", x: "х", y: "у" };
/** Latin letters with a small mark. */
const MARKED: Record<string, string> = { a: "á", c: "ç", e: "é", g: "ġ", i: "í", l: "ł", m: "ṃ", n: "ņ", o: "ó", r: "ŗ", s: "ş", t: "ţ", u: "ú", y: "ý", z: "ż" };
const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
/** The keys left and right of one. */
const beside = (c: string) => { const row = ROWS.find((r) => r.includes(c)); if (!row) return []; const i = row.indexOf(c); return [row[i - 1], row[i + 1]].filter((k): k is string => !!k); };
const ENDINGS = ["com", "net", "org", "io", "co", "app", "xyz", "ai", "dev", "info", "online", "site", "shop", "store", "tech", "finance", "network", "pro", "live", "me", "cc", "us", "biz", "top"];
const WORDS = ["app", "claim", "airdrop", "support", "help", "login", "official", "token", "wallet", "get", "my", "mail", "secure", "team"];
/** Words that read better in front. */
const FRONT = new Set(["get", "my"]);

/** Most names a kind may take of the MAX_NAMES, so one long list of typos does not push the rest out. */
const ROOM: Record<Kind, number> = { looks: 24, script: 16, swapped: 14, doubled: 14, dropped: 14, typo: 18, hyphen: 8, plural: 1, ending: 23, word: 28 };

/** The look-alikes of a domain, closest first, at most MAX_NAMES. The same list every time. */
export function lookAlikes(d: Domain): Twin[] {
  const { name, ending } = d, seen = new Set([d.full]), out: Twin[] = [], full = { ...ROOM };
  const made: Twin[] = [];
  // A change in the first letter is seen sooner than one further in.
  const add = (label: string, kind: Kind, far: number, at = 1, end = ending) => {
    const shown = `${label}.${end}`, domain = asciiHost(shown);
    if (domain && domain.split(".").every((l) => LABEL.test(l))) made.push({ domain, shown: domain === shown ? domain : shown, kind, far: far + (at === 0 ? 0.5 : 0) });
  };
  const idn = name.startsWith("xn--");
  if (!idn) {
    for (const [a, b] of LOOKS) for (let i = name.indexOf(a); i >= 0; i = name.indexOf(a, i + 1)) add(name.slice(0, i) + b + name.slice(i + a.length), "looks", FAR_LOOKS[`${a}>${b}`] ?? 0.8, i);
    // A name whose every letter has a Cyrillic double can be written wholly in that alphabet, which more registries allow.
    if ([...name].every((c) => CYRILLIC[c] || c === "-" || /\d/.test(c)) && /[a-z]/.test(name)) add([...name].map((c) => CYRILLIC[c] ?? c).join(""), "script", 0);
    [...name].forEach((c, i) => {
      if (CYRILLIC[c]) add(name.slice(0, i) + CYRILLIC[c] + name.slice(i + 1), "script", 0.1);
      if (MARKED[c]) add(name.slice(0, i) + MARKED[c] + name.slice(i + 1), "script", 0.6);
    });
    for (let i = 0; i < name.length; i++) {
      if (i + 1 < name.length && name[i] !== name[i + 1]) add(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2), "swapped", 1.2, i);
      if (name[i] !== "-") add(name.slice(0, i) + name[i] + name.slice(i), "doubled", 1.3, i);
      if (name.length > 2) add(name.slice(0, i) + name.slice(i + 1), name[i] === "-" ? "hyphen" : "dropped", 1.5, i);
      if (i > 0 && name.length > 4) add(`${name.slice(0, i)}-${name.slice(i)}`, "hyphen", 1.8);
      for (const k of beside(name[i])) add(name.slice(0, i) + k + name.slice(i + 1), "typo", 2, i);
    }
    add(name.endsWith("s") && name.length > 3 ? name.slice(0, -1) : `${name}s`, "plural", 1.4);
  }
  ENDINGS.forEach((e, i) => add(name, "ending", 1 + i * 0.05, 1, e));
  if (!idn) WORDS.forEach((w, i) => { const f = FRONT.has(w); add(f ? w + name : name + w, "word", 1.6 + i * 0.05); add(f ? `${w}-${name}` : `${name}-${w}`, "word", 1.7 + i * 0.05); });
  made.sort((a, b) => a.far - b.far);
  for (const t of made) if (out.length < MAX_NAMES && !seen.has(t.domain) && full[t.kind]-- > 0) { seen.add(t.domain); out.push(t); }
  return out;
}

// ---- Looking names up -----------------------------------------------------------------------------------------------

export const RESOLVERS = [
  { name: "Cloudflare", host: "cloudflare-dns.com", url: (n: string, t: string) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(n)}&type=${t}` },
  { name: "Google", host: "dns.google", url: (n: string, t: string) => `https://dns.google/resolve?name=${encodeURIComponent(n)}&type=${t}` },
] as const;

/** `none` is "not found in DNS", which does not prove nobody holds it; `unknown` is "couldn't check", never "free". */
export type State = "exists" | "none" | "unknown";
export type Found = { state: State; /** Has an address, so something may answer there. */ web?: boolean; /** Names a mail server, so it can take mail. */ mail?: boolean };

type Answer = { found: string[] } | { missing: true } | null;
const TYPE = { NS: 2, A: 1, MX: 15 } as const;
const nap = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** One question to the public resolvers, the second only when the first gives no clear answer. null: neither did. */
async function ask(name: string, type: keyof typeof TYPE, get: typeof fetch, signal?: AbortSignal, wait = 400): Promise<Answer> {
  for (const [i, r] of RESOLVERS.entries()) {
    if (i) await nap(wait);
    if (signal?.aborted) return null;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 7000), off = () => stop.abort();
    signal?.addEventListener("abort", off);
    try {
      const res = await get(r.url(name, type), { headers: { accept: "application/dns-json" }, signal: stop.signal, referrerPolicy: "no-referrer", credentials: "omit" });
      if (!res.ok) continue;
      const j = (await res.json()) as { Status?: number; Answer?: { type?: number; data?: string }[] };
      if (j.Status === 3) return { missing: true };
      // Anything but a clean yes or no (a server failure, a refusal) goes to the other resolver.
      if (j.Status !== 0) continue;
      return { found: (Array.isArray(j.Answer) ? j.Answer : []).filter((a) => a.type === TYPE[type]).map((a) => String(a.data ?? "")) };
    } catch { /* offline, blocked or too slow: ask the other one */ } finally { clearTimeout(timer); signal?.removeEventListener("abort", off); }
  }
  return null;
}

/** Whether a name is in DNS, and if so whether it has an address and takes mail. */
export async function lookUp(name: string, get: typeof fetch = fetch, signal?: AbortSignal, wait?: number): Promise<Found> {
  const ns = await ask(name, "NS", get, signal, wait);
  if (!ns) return { state: "unknown" };
  if ("missing" in ns) return { state: "none" };
  const [a, mx] = await Promise.all([ask(name, "A", get, signal, wait), ask(name, "MX", get, signal, wait)]);
  const web = a && "found" in a ? a.found.length > 0 : undefined;
  // "0 ." is how a domain says it takes no mail (RFC 7505).
  const mail = mx && "found" in mx ? mx.found.some((m) => !/^\d+\s+\.?$/.test(m.trim())) : undefined;
  // In DNS but with no name servers, address or mail of its own: not a clear yes.
  return ns.found.length || web || mail ? { state: "exists", web, mail } : { state: "unknown" };
}

/** Looks every name up, a few at a time, and hands each answer over as it comes. */
export async function lookUpAll(names: string[], onFound: (name: string, f: Found) => void, { get = fetch as typeof fetch, signal, atOnce = 6, wait }: { get?: typeof fetch; signal?: AbortSignal; atOnce?: number; wait?: number } = {}): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < names.length && !signal?.aborted) { const n = names[next++], f = await lookUp(n, get, signal, wait); if (!signal?.aborted) onFound(n, f); }
  }));
}

export const STATE_NAME: Record<State, string> = { exists: "Exists", none: "Not found in DNS", unknown: "Couldn't check" };
const yes = (v: boolean | undefined) => (v === undefined ? "" : v ? "yes" : "no");

/** The results as a CSV file, one line per name. */
export function twinsCsv(rows: (Twin & Partial<Found>)[]): string {
  const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return ["domain,shown_as,how_it_differs,result,mail_set_up,has_address", ...rows.map((r) => [r.domain, r.shown, KIND_NAME[r.kind], r.state ? STATE_NAME[r.state] : "Not checked", yes(r.mail), yes(r.web)].map(cell).join(","))].join("\r\n") + "\r\n";
}

/** The page's link with the domain filled in; opening it looks nothing up until the button is pressed. */
export const twinsLink = (origin: string, full: string) => `${origin}/twins?d=${encodeURIComponent(full)}`;
