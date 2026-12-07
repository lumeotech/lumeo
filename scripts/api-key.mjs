// Makes a new Lumeo API key. Run it yourself: node scripts/api-key.mjs
//
// It prints the key once (give it to whoever will call the API) and its SHA-256 hash. Only the hash goes into
// configuration: add it to LUMEO_API_KEYS (comma-separated) with `npx wrangler secret put LUMEO_API_KEYS`.
// To revoke a key, remove its hash from that list.
import { createHash, randomBytes } from "node:crypto";

const key = `lk_${randomBytes(24).toString("base64url")}`;
const hash = createHash("sha256").update(key).digest("hex");
console.log(`key  (share once, not stored anywhere): ${key}`);
console.log(`hash (put this in LUMEO_API_KEYS):      ${hash}`);
