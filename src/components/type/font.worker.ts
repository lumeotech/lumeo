import { buildFont } from "@/lib/type/font-file";
import type { TypeSpec } from "@/lib/type/spec";

/** Draws fonts off the page's thread, so a slider never waits for one. One answer for each question, in order. */
self.onmessage = ({ data }: MessageEvent<{ spec: TypeSpec; name: string }>) => {
  const file = buildFont(data.spec, data.name);
  self.postMessage(file, { transfer: [file.buffer] });
};
