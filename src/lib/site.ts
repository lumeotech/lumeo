/**
 * Public site facts. The contract address is not published yet: set NEXT_PUBLIC_LUMEO_CA in wrangler.jsonc "vars" and
 * deploy, and the hero, navbar and footer show it with a copy button. Until then they read "Incoming".
 */
export const SITE = {
  name: "Lumeo",
  url: "https://lumeo.technology",
  ticker: "$LUMEO",
  launchpad: "Pons",
  contractAddress: (process.env.NEXT_PUBLIC_LUMEO_CA ?? "").trim() || null,
  xHandle: "@lumeotechnology",
  xUrl: "https://x.com/lumeotechnology",
  // Public source and release feed (linked from the footer so HEY Research reads them as official sources).
  githubUrl: "https://github.com/lumeotech/lumeo",
  releasesUrl: "https://github.com/lumeotech/lumeo/releases",
  email: "[YOUR EMAIL]",
};

export const shortAddress = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
