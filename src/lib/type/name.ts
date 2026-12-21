/** What the page needs to know about a font without the code that draws one. */
export const CHARACTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?¡¿'\"‘’‚“”-–—_()[]{}/\\|+=<>×*^~`°•·…#$%&@€£¥"];

/** A family name every system accepts: plain letters and digits, at most 31 characters (the Windows limit). */
export const fontName = (s: string) => s.normalize("NFKD").replace(/[^A-Za-z0-9 -]/g, "").replace(/\s+/g, " ").trim().slice(0, 31).trim() || "Brand Display";
