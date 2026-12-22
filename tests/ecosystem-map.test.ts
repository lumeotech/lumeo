import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_RECORD, type HubContent } from "../src/lib/hub.ts";
import type { ListItem } from "../src/lib/chain-hub.ts";
import { chainToMapHub, KIT_PARTS, kitParts, mapHref, mapLogo, mapNote, mapOrder, plot, searchHubs, toMapHub, towerHeight, type MapHub } from "../src/lib/map.ts";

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
  assert.deepEqual(h, { kind: "hub", slug: "orbit", domain: "orbit.xyz", name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], aspect: 2, done: 8, claimed: true, logo: true });
  assert.equal(mapHref(h), "/b/orbit");
  assert.equal(mapLogo(h), "/api/hub/orbit/logo");
  assert.equal(mapNote(h), "Hub verified by orbit.xyz");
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

const row = (o: Partial<ListItem> & { token: string }): ListItem => ({
  name: "Pons", symbol: "PONS", claimed: false, hasLogo: true, colors: ["#F5F5F7", "#00C805", "#0C1500", ""], face: "display", x: null, listedAt: "2026-12-12T08:00:00.000Z",
  market: { pair: "0xp", dex: "uniswap", url: "https://dexscreener.com/robinhood/0xp", liquidityUsd: 99_000, volume24hUsd: 5_000, trades24h: 300, pairCreatedAt: 0, checkedAt: "" }, ...o,
});
const T = (n: number) => "0x" + String(n).repeat(40).slice(0, 40);

test("map: a Robinhood Chain Hub page stands as a tower with no market figures", () => {
  const h = chainToMapHub(row({ token: T(1) }))!;
  assert.deepEqual(h, { kind: "chain", slug: T(1), name: "Pons", domain: "", colors: ["#F5F5F7", "#00C805", "#0C1500"], aspect: 1, claimed: false, logo: true, done: 1 });
  assert.ok(!/liquidity|volume|trades|dexscreener|99000/i.test(JSON.stringify(h)));
  assert.equal(mapHref(h), `/hub/robinhood/${T(1)}`);
  assert.equal(mapLogo(h), `/api/chain-hub/${T(1)}/logo`);
  assert.equal(mapNote(h), "Robinhood Chain Hub, not claimed yet");
  // A page with no logo and no colors found still stands, in neutral colors with its letter.
  const bare = chainToMapHub(row({ token: T(2), hasLogo: false, colors: [] }))!;
  assert.equal(bare.colors.length, 3);
  assert.ok(bare.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)));
  assert.equal(mapLogo(bare), null);
  assert.equal(bare.done, 0);
  // Tokenized stocks and ETFs are not projects.
  assert.equal(chainToMapHub(row({ token: T(3), name: "Apple Tokenized Stock" })), null);
});

test("map: official Hubs stand nearest the coin, then claimed pages, then the rest by when they were listed, never by pool size", () => {
  const hub = toMapHub("orbit", "orbit.xyz", bare);
  const rows = [
    row({ token: T(4), name: "Deep", listedAt: "2026-12-14T00:00:00.000Z" }),
    row({ token: T(5), name: "Early", listedAt: "2026-12-10T00:00:00.000Z", market: null }),
    row({ token: T(6), name: "Claimed", claimed: true, listedAt: "2026-12-15T00:00:00.000Z" }),
  ];
  assert.deepEqual(mapOrder([hub], rows).map((h) => h.name), ["Orbit", "Claimed", "Early", "Deep"]);
});
