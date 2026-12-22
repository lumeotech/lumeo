import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_RECORD, type HubContent } from "../src/lib/hub.ts";
import { KIT_PARTS, kitParts, plot, searchHubs, toMapHub, towerHeight, type MapHub } from "../src/lib/map.ts";

const bare: HubContent = {
  name: "Orbit", tagline: "", links: [], posts: [], remix: false, record: { ...NO_RECORD },
  kit: { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA"], useExtra: false, display: "display", body: "text", logo: { src: "data:image/png;base64,AA==", aspect: 2, name: "o.png" } },
};
const full: HubContent = {
  ...bare, tagline: "Lending on Robinhood Chain", remix: true,
  kit: { ...bare.kit, colors: [...bare.kit.colors, "#7B3FE4"] },
  links: ["a", "b", "c"].map((x) => ({ label: x, url: `https://${x}.xyz` })),
  posts: [{ tx: "0x" + "1".repeat(64), text: "100 swaps", format: "x" as never, figure: "100" }],
  record: { ...NO_RECORD, repos: ["orbit/app"] },
};

test("map: a bare Hub has its kit, a full one has every part", () => {
  assert.deepEqual(kitParts(bare), [true, false, false, false, false, false, false, false]);
  assert.equal(kitParts(full).length, KIT_PARTS.length);
  assert.ok(kitParts(full).every(Boolean));
  // A HEY Research link counts as a build record too.
  assert.equal(kitParts({ ...bare, record: { ...NO_RECORD, hey: "https://heyresearch.xyz/p/orbit" } })[6], true);
});

test("map: a Hub on the map carries only what its page shows, never the logo file", () => {
  const h = toMapHub("orbit", "orbit.xyz", full);
  assert.deepEqual(h, { slug: "orbit", domain: "orbit.xyz", name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], aspect: 2, done: 8 });
  // The list reads content without the logo's src.
  const noSrc = { ...bare, kit: { ...bare.kit, logo: { aspect: 2, name: "o.png" } } } as unknown as HubContent;
  assert.equal(toMapHub("orbit", "orbit.xyz", noSrc).done, 1);
  assert.ok(!JSON.stringify(h).includes("data:"));
});

test("map: towers grow with the Hub, within bounds", () => {
  assert.ok(towerHeight(0) > 0.5);
  assert.ok(towerHeight(8) > towerHeight(4) && towerHeight(4) > towerHeight(1));
  assert.equal(towerHeight(99), towerHeight(8));
  assert.equal(towerHeight(-3), towerHeight(0));
});

test("map: plots walk out from the center in rings, each cell once", () => {
  const seen = new Set<string>();
  for (let n = 0; n < 24; n++) {
    const [x, z] = plot(n);
    assert.notDeepEqual([x, z], [0, 0], "the center is Lumeo's");
    assert.ok(!seen.has(`${x},${z}`), `plot ${n} repeats`);
    seen.add(`${x},${z}`);
    assert.equal(Math.max(Math.abs(x), Math.abs(z)), n < 8 ? 1 : 2, `plot ${n} is on its ring`);
  }
  // The first two rings are full: 8 + 16 cells.
  assert.equal(seen.size, 24);
});

test("map: search finds names first, then slugs and domains, and nothing for blank words", () => {
  const hubs: Pick<MapHub, "name" | "slug" | "domain">[] = [
    { name: "Nova Lend", slug: "nova-lend", domain: "novalend.xyz" },
    { name: "Supernova", slug: "supernova", domain: "sn.fi" },
    { name: "Pons", slug: "pons", domain: "pons.family" },
  ];
  assert.deepEqual(searchHubs(hubs, "nova").map((h) => h.slug), ["nova-lend", "supernova"]);
  assert.deepEqual(searchHubs(hubs, "FAMILY").map((h) => h.slug), ["pons"]);
  assert.deepEqual(searchHubs(hubs, "  "), []);
  assert.deepEqual(searchHubs(hubs, "zzz"), []);
});
