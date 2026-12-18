/**
 * Reads a website or an X profile into kit candidates (update 39). The network is passed in, so it is tested without
 * one; the route (src/app/api/kit/from-link) wires the real fetch. Nothing is stored or logged: the answer goes back
 * to the visitor's browser, which samples pixel colors and saves only the kit the visitor keeps.
 */
import { proposeKit, readColors, readFonts, readManifest, readPage, readXProfile, toneHint, xHandleOf, type FoundColor, type FoundFonts, type LogoRef } from "../lib/link-kit.ts";
import { repoOf, type RepoRead } from "../lib/repo-posts.ts";
import { LinkError, safeFetch, type Resolve } from "../lib/safe-fetch.ts";
import { chainName, contractOf, tokenFromPairs } from "../lib/token-link.ts";
import { readRepo } from "./github.ts";

export type Deps = { fetchImpl?: typeof fetch; resolve?: Resolve; githubToken?: string | null };

export type LinkLogo = { src: string; label: string; aspect: number | null };
export type LinkKit = {
  kind: "site" | "x" | "repo" | "token";
  source: string;
  name: string;
  description: string | null;
  headings: string[];
  tone: string | null;
  logos: LinkLogo[];
  colors: FoundColor[];
  fonts: FoundFonts | null;
  proposal: ReturnType<typeof proposeKit>;
  /** Plain words about what could not be read. */
  notes: string[];
  /** For a GitHub link: the repo, with its newest changes as posts. */
  repo?: RepoRead;
  /** For a contract address: the DEX Screener chain id it was found on. */
  chain?: string;
};

export const LIMITS = { pageBytes: 1_500_000, cssBytes: 400_000, manifestBytes: 100_000, imageBytes: 600_000, stylesheets: 3, images: 6, pageMs: 8000, assetMs: 6000 };

const IMAGE_TYPES = /^image\/(svg\+xml|png|jpeg|jpg|webp|gif|x-icon|vnd\.microsoft\.icon|avif)/;
const td = new TextDecoder();

const b64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** The image type from the bytes themselves (servers often send octet-stream for icons). */
function sniff(b: Uint8Array, declared: string): string | null {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return "image/webp";
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return "image/x-icon";
  const head = td.decode(b.subarray(0, 512)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype svg[^>]*>\s*)?<svg\b/i.test(head)) return "image/svg+xml";
  return IMAGE_TYPES.test(declared) && !/svg/.test(declared) ? declared.split(";")[0] : null;
}

async function image(url: string, label: string, deps: Deps, seen: Map<string, Promise<string[]>>): Promise<LinkLogo | null> {
  if (url.startsWith("data:")) return /^data:image\/(svg\+xml|png|jpeg|webp|gif);base64,/.test(url) && url.length < LIMITS.imageBytes * 1.4 ? { src: url, label, aspect: null } : null;
  try {
    const r = await safeFetch(url, { maxBytes: LIMITS.imageBytes, timeoutMs: LIMITS.assetMs, accept: "image/svg+xml,image/png,image/*;q=0.8", seen, ...deps });
    if (r.status < 200 || r.status >= 300 || r.bytes.length < 40) return null;
    const type = sniff(r.bytes, r.type);
    if (!type) return null;
    if (type === "image/svg+xml" && /<(script|foreignObject)\b/i.test(td.decode(r.bytes))) return null;
    return { src: `data:${type};base64,${b64(r.bytes)}`, label, aspect: null };
  } catch { return null; }
}

async function text(url: string, maxBytes: number, accept: string, deps: Deps, seen: Map<string, Promise<string[]>>): Promise<string | null> {
  try {
    const r = await safeFetch(url, { maxBytes, timeoutMs: LIMITS.assetMs, accept, seen, ...deps });
    return r.status >= 200 && r.status < 300 ? td.decode(r.bytes) : null;
  } catch { return null; }
}

const svgData = (svg: string) => `data:image/svg+xml;base64,${b64(new TextEncoder().encode(svg))}`;

/** Logos in score order, at most LIMITS.images fetched, identical files once. */
async function logosOf(refs: LogoRef[], deps: Deps, seen: Map<string, Promise<string[]>>): Promise<LinkLogo[]> {
  const top = refs.slice(0, LIMITS.images);
  const got = await Promise.all(top.map((r) => ("svg" in r ? Promise.resolve({ src: svgData(r.svg), label: r.label, aspect: r.aspect }) : image(r.url, r.label, deps, seen))));
  const out: LinkLogo[] = [];
  for (const g of got) if (g && !out.some((o) => o.src === g.src)) out.push(g);
  return out;
}

async function readSite(input: string, deps: Deps): Promise<LinkKit> {
  const seen = new Map<string, Promise<string[]>>();
  const page = await safeFetch(input, { maxBytes: LIMITS.pageBytes, timeoutMs: LIMITS.pageMs, accept: "text/html,application/xhtml+xml", seen, ...deps });
  if (page.status === 401 || page.status === 403) throw new LinkError("That site does not let Lumeo read it (it asks for a sign-in or blocks readers). Upload your logo instead.", 422);
  if (page.status < 200 || page.status >= 300) throw new LinkError(`That site answered with an error (${page.status}). Check the link.`, 422);
  const html = td.decode(page.bytes);
  if (page.type && !/html|xml/.test(page.type) && !/^\s*</.test(html)) throw new LinkError("That link is not a web page.", 422);
  const p = readPage(html, page.url);
  // Same-site stylesheets first; a site's own CSS carries its colors, a CDN's rarely does.
  const sheets = [...p.stylesheets].sort((a, b) => Number(new URL(b).hostname === page.url.hostname) - Number(new URL(a).hostname === page.url.hostname)).slice(0, LIMITS.stylesheets);
  const [css, manifestText] = await Promise.all([
    Promise.all(sheets.map((u) => text(u, LIMITS.cssBytes, "text/css", deps, seen))),
    p.manifest ? text(p.manifest, LIMITS.manifestBytes, "application/manifest+json,application/json", deps, seen) : Promise.resolve(null),
  ]);
  const manifest = manifestText ? readManifest(manifestText, page.url) : null;
  const refs = [...p.logos, ...(manifest?.icons ?? [])].sort((a, b) => b.score - a.score);
  const cssTexts = [p.inlineCss, ...css.filter((c): c is string => !!c)];
  const logos = await logosOf(refs, deps, seen);
  const colors = readColors(p, cssTexts, manifest);
  const fonts = readFonts(cssTexts, p.googleFonts);
  const notes: string[] = [];
  if (!logos.length) notes.push("No logo file could be read from the page. Upload yours.");
  if (!colors.some((c) => c.from !== "pixels")) notes.push("The page states no colors in its HTML or CSS; colors will come from the logo's pixels.");
  if (!fonts.families.length) notes.push("No web font found: the page uses system fonts, or loads them with JavaScript.");
  if (css.some((c) => c === null)) notes.push("Some stylesheets could not be read.");
  return {
    kind: "site", source: page.url.hostname.replace(/^www\./, ""), name: p.name, description: p.description, headings: p.headings,
    tone: toneHint([p.description ?? "", ...p.headings].filter(Boolean)), logos, colors, fonts, proposal: proposeKit(colors), notes,
  };
}

async function readX(handle: string, deps: Deps): Promise<LinkKit> {
  const seen = new Map<string, Promise<string[]>>();
  const unread = (why: string): LinkKit => ({
    kind: "x", source: `@${handle}`, name: handle, description: null, headings: [], tone: null, logos: [], colors: [], fonts: null, proposal: proposeKit([]),
    notes: [why, "X shows little without signing in, and Lumeo never signs in for you. Paste your website instead, or upload your logo."],
  });
  let page;
  try { page = await safeFetch(`https://x.com/${handle}`, { maxBytes: LIMITS.pageBytes, timeoutMs: LIMITS.pageMs, accept: "text/html", seen, ...deps }); }
  catch { return unread("X did not answer."); }
  const prof = page.status >= 200 && page.status < 300 ? readXProfile(td.decode(page.bytes)) : null;
  if (!prof) return unread(`X did not show @${handle}'s public profile to Lumeo.`);
  const logos = (await Promise.all([prof.avatar && image(prof.avatar, "Profile picture", deps, seen), prof.banner && image(prof.banner, "Header image", deps, seen)]))
    .filter((l, i, all): l is LinkLogo => !!l && all.findIndex((o) => o && o.src === l.src) === i);
  return {
    kind: "x", source: `@${handle}`, name: (prof.name ?? handle).slice(0, 40), description: prof.bio, headings: [], tone: toneHint(prof.bio ? [prof.bio] : []),
    logos, colors: [], fonts: null, proposal: proposeKit([]),
    notes: [
      "From X: the name, bio, profile picture and header image. Colors come from those pictures' pixels.",
      "X does not show exact brand colors or fonts. Paste your website for those.",
    ],
  };
}

/** A GitHub repo: the look of the website it names, or of its owner's picture, and posts from its newest changes. */
async function readGithub(name: string, deps: Deps): Promise<LinkKit> {
  const { readme: _r, ...repo } = await readRepo(name, { fetch: deps.fetchImpl ?? fetch, githubToken: deps.githubToken });
  const source = `github.com/${repo.repo}`;
  if (repo.homepage && !/(^|\.)github\.com$/i.test(new URL(repo.homepage).hostname)) {
    try {
      const site = await readSite(repo.homepage, deps);
      if (site.logos.length) return { ...site, kind: "repo", source, notes: [`Logo, colors and fonts come from ${site.source}, the website the repo names.`, ...site.notes], repo };
    } catch { /* the owner's picture below */ }
  }
  const picture = await image(`https://github.com/${repo.repo.split("/")[0]}.png?size=400`, "GitHub picture", deps, new Map());
  return {
    kind: "repo", source, name: repo.name, description: repo.description, headings: [], tone: null, logos: picture ? [picture] : [], colors: [], fonts: null, proposal: proposeKit([]),
    notes: ["The logo is the account's picture on GitHub, and the colors come from it. Add your website to the repo's About box, or upload your logo, for the exact ones."], repo,
  };
}

/**
 * A contract address on any chain DEX Screener lists: the token's own website (or X account) read as usual, with the
 * token's picture first among the logos.
 */
async function readToken(address: string, deps: Deps): Promise<LinkKit> {
  let answer: unknown = null;
  try {
    const r = await safeFetch(`https://api.dexscreener.com/latest/dex/tokens/${address}`, { maxBytes: 600_000, timeoutMs: LIMITS.pageMs, accept: "application/json", ...deps });
    if (r.status >= 200 && r.status < 300) answer = JSON.parse(td.decode(r.bytes));
  } catch { /* below */ }
  if (!answer) throw new LinkError("DEX Screener did not answer. Try again in a minute, or paste the project's website.", 502);
  const t = tokenFromPairs(answer, address);
  if (!t) throw new LinkError("No pool lists that contract on DEX Screener yet. Paste the project's website or X handle instead.", 422);
  const on = `${t.symbol ? `$${t.symbol}` : t.name} on ${chainName(t.chain)}`;
  let from: LinkKit | null = null;
  if (t.website) from = await readSite(t.website, deps).catch(() => null);
  if (!from && t.x) from = await readX(t.x, deps);
  const pic = t.image ? await image(t.image, "Token picture", deps, new Map()) : null;
  const logos = [...(pic ? [pic] : []), ...(from?.logos ?? [])].filter((l, i, all) => all.findIndex((o) => o.src === l.src) === i);
  const notes = [
    from ? `Found ${on}. Logo, colors and fonts come from ${from.source}, the link its listing gives.` : pic ? `Found ${on}. Its listing names no website or X account, so the colors come from the token's picture.` : `Found ${on}, but its listing has no picture, website or X account. Upload your logo, or paste the project's website.`,
    // The token picture is a logo, so the page's "no logo" note does not apply.
    ...(from?.notes ?? []).filter((n) => !/^From X:/.test(n) && !(pic && /^No logo/.test(n))),
  ];
  if (!logos.length && from) notes.push("No picture could be read. Upload your logo.");
  return {
    kind: "token", source: on, name: t.name || from?.name || t.symbol, description: from?.description ?? null, headings: from?.headings ?? [], tone: from?.tone ?? null,
    logos, colors: from?.colors ?? [], fonts: from?.fonts ?? null, proposal: from?.proposal ?? proposeKit([]), notes, chain: t.chain,
  };
}

/** A website link, an X handle (@name, x.com/name), a GitHub repo or a contract address into kit candidates. Throws LinkError with a message for the visitor. */
export async function readLink(input: string, deps: Deps = {}): Promise<LinkKit> {
  const s = input.trim().slice(0, 500);
  if (!s) throw new LinkError("Paste your website, like example.com, your X handle, like @name, your GitHub repo or your token's contract address.");
  const contract = contractOf(s);
  if (contract) return readToken(contract, deps);
  const handle = xHandleOf(s);
  if (handle) return readX(handle, deps);
  if (/^@/.test(s)) throw new LinkError("An X handle has 1 to 15 letters, numbers or underscores.");
  if (/^[A-Za-z0-9_]{1,15}$/.test(s)) throw new LinkError(`Add the domain (like ${s.toLowerCase()}.com), or an @ for an X handle.`);
  const repo = repoOf(s);
  if (repo) return readGithub(repo, deps);
  if (/^(https?:\/\/)?(www\.)?github\.com(\/|$)/i.test(s)) throw new LinkError("Add the repo's name to the link, like github.com/you/repo.");
  return readSite(s, deps);
}
