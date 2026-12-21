// The soundtrack of the /live film: 13 bars of the page's own demo track (src/lib/live/demo.ts), from bar 6 to the end
// and round its loop into bar 2, as a WAV. The film's picture reads the same samples, so nothing is lined up by hand.
// Usage: node --experimental-strip-types scripts/live-logo-music.mjs
import { writeFileSync } from "node:fs";
import { demoTrack, DEMO_BPM, DEMO_SECONDS } from "../../src/lib/live/demo.ts";

const SR = 44100, BAR = 240 / DEMO_BPM, [L, R] = demoTrack(SR), from = Math.round(6 * BAR * SR), n = Math.round(13 * BAR * SR), out = Buffer.alloc(44 + n * 4);
out.write("RIFF", 0); out.writeUInt32LE(36 + n * 4, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  // 5 ms in, and out over the last 0.6 s
  const g = Math.min(1, i / (0.005 * SR), (n - i) / (0.6 * SR)), k = (from + i) % L.length;
  out.writeInt16LE(Math.round(L[k] * g * 32000), 44 + i * 4); out.writeInt16LE(Math.round(R[k] * g * 32000), 46 + i * 4);
}
writeFileSync(new URL("../public/audio/lumeo-live-logo.wav", import.meta.url), out);
console.log((n / SR).toFixed(3), "s of", DEMO_SECONDS.toFixed(3));
