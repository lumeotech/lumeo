/**
 * Public site facts. The contract address is not published yet: set NEXT_PUBLIC_LUMEO_CA once $LUMEO is live on
 * Pons and the hero shows it with a copy button. Until then the hero says "Incoming" and nothing can be copied.
 */
export const SITE = {
  name: "Lumeo",
  url: "https://lumeo.technology",
  ticker: "$LUMEO",
  launchpad: "Pons",
  contractAddress: (process.env.NEXT_PUBLIC_LUMEO_CA ?? "").trim() || null,
  xHandle: "@lumeotechnology",
  xUrl: "https://x.com/lumeotechnology",
  email: "[YOUR EMAIL]",
};

export const shortAddress = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
