"use client";

import { mapNote, type MapHub } from "@/lib/map";

/**
 * Words over the city picture (1920×1080) for a post: "<Project> is on the map" with its logo and where its Hub comes from, or
 * the whole map with how many projects stand on it, and the page's address in a light pill.
 */
export async function composePicture(city: HTMLCanvasElement, opts: { hub: MapHub | null; logo: HTMLImageElement | null; count: number }): Promise<Blob> {
  await document.fonts.ready;
  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue("--font-display").trim() || "sans-serif";
  const text = css.getPropertyValue("--font-text").trim() || "sans-serif";
  const mono = css.getPropertyValue("--font-jetbrains").trim() || "monospace";
  const W = 1920, H = 1080, L = 112;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(city, 0, 0);
  // A dark side for the words, ending in a straight fade.
  const shade = g.createLinearGradient(0, 0, W * 0.62, 0);
  shade.addColorStop(0, "rgba(11,10,10,0.92)"); shade.addColorStop(0.6, "rgba(11,10,10,0.6)"); shade.addColorStop(1, "rgba(11,10,10,0)");
  g.fillStyle = shade; g.fillRect(0, 0, W, H);

  g.textBaseline = "alphabetic";
  g.fillStyle = "#ff9a62";
  g.font = `500 26px ${mono}`;
  g.fillText("THE LUMEO MAP", L, 236);

  const sunset = g.createLinearGradient(L, 0, L + 900, 0);
  ["#ffb627", "#ff6b35", "#e0348c", "#7b3fe4"].forEach((s, i) => sunset.addColorStop(i / 3, s));
  const [one, two] = opts.hub ? [opts.hub.name, "is on the map."] : [`${opts.count} ${opts.count === 1 ? "project" : "projects"},`, "one map."];
  let size = 156;
  g.font = `800 ${size}px ${display}`;
  while (size > 72 && g.measureText(one).width > 860) g.font = `800 ${(size -= 6)}px ${display}`;
  g.fillStyle = "#f4f1ea";
  g.fillText(one, L - 6, 236 + size * 1.15);
  g.font = `800 ${size}px ${display}`;
  g.fillStyle = sunset;
  g.fillText(two, L - 6, 236 + size * 2.15);

  g.font = `400 34px ${text}`;
  g.fillStyle = "rgba(244,241,234,0.78)";
  const y = 236 + size * 2.15 + 110;
  if (opts.hub) {
    if (opts.logo) {
      g.save();
      g.fillStyle = opts.hub.colors[0];
      g.beginPath(); g.roundRect(L, y - 52, 84, 84, 20); g.fill();
      const box = 60, a = opts.hub.aspect, w = a >= 1 ? box : box * a, h = a >= 1 ? box / a : box;
      g.drawImage(opts.logo, L + 42 - w / 2, y - 10 - h / 2, w, h);
      g.restore();
    }
    g.fillText(opts.hub.kind === "hub" ? `Official Hub, verified by ${opts.hub.domain}` : mapNote(opts.hub), L + (opts.logo ? 112 : 0), y);
  } else {
    g.fillText("Every Hub on Lumeo, in its own colors.", L, y);
  }

  const url = opts.hub ? `lumeo.technology/map?p=${opts.hub.slug}` : "lumeo.technology/map";
  g.font = `500 30px ${mono}`;
  const pw = g.measureText(url).width + 72;
  g.fillStyle = "#f4f1ea";
  g.beginPath(); g.roundRect(L, H - 168, pw, 72, 36); g.fill();
  g.fillStyle = "#0b0a0a";
  g.fillText(url, L + 36, H - 121);

  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}
