import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { zlibSync } from "fflate";
import { dhash, distance, grayOfPng, handleOf, logoUrl, mostCopied, radarAsk, readPonsLaunch, samePicture, verdictOf, type Checked, type Evidence, type Launch, type Verdict } from "../src/lib/radar.ts";
import { radarTick, PONS_LAUNCHES } from "../src/server/radar/service.ts";
import type { RadarStore } from "../src/server/radar/store.ts";

/** A 9 x 8 grayscale PNG, filter 0 on every row. */
function png(gray: number[]): Uint8Array {
  const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (kind: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer);
    v.setUint32(0, data.length); out.set([...kind].map((c) => c.charCodeAt(0)), 4); out.set(data, 8); v.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer);
  v.setUint32(0, 9); v.setUint32(4, 8); ihdr[8] = 8; ihdr[9] = 0;
  const raw = new Uint8Array(8 * 10);
  for (let y = 0; y < 8; y++) raw.set(gray.slice(y * 9, y * 9 + 9), y * 10 + 1);
  return Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...chunk("IHDR", ihdr), ...chunk("IDAT", zlibSync(raw)), ...chunk("IEND", new Uint8Array())]);
}
/** A busy 9 x 8 picture (a smooth ramp has no edges, so no fingerprint). */
const ramp = (k: number) => [...Array(72)].map((_, i) => Math.round(127 + 100 * Math.sin((i % 9) * 1.3 + Math.floor(i / 9) * k)));

test("radar: a Pons launch is read with its logo, X account and site", () => {
  const l = readPonsLaunch({ address: "0xAA07A0E9209E16AC99708C3EC70159C6EF3128A3", name: "Orbio.so", symbol: "ORBIO", artwork: "ipfs://bafkreifhknj2xaehgsplnqgqgv7e2bhxoesby6gsqmv3s5rbw5m7yvdl4y", deployer: "0x15D24B87794B22C283138149560136FCE2E0ACA1", createdAt: 1797347000, socials: { twitter: "https://x.com/OrbioSo/status/123", website: "https://orbio.so" } })!;
  assert.equal(l.token, "0xaa07a0e9209e16ac99708c3ec70159c6ef3128a3");
  assert.equal(l.x, "orbioso");
  assert.equal(l.site, "https://orbio.so");
  assert.equal(l.deployer, "0x15d24b87794b22c283138149560136fce2e0aca1");
  assert.match(l.logo!, /^https:\/\/dbk-vercel\.vercel\.app\/api\/ipfs\/content\/bafkrei/);
  assert.equal(readPonsLaunch({ address: "nope" }), null);
  assert.equal(handleOf("https://x.com/i/communities/1"), null);
  assert.equal(logoUrl("javascript:alert(1)"), null);
  assert.equal(logoUrl("https://gateway.pinata.cloud/ipfs/bafkreifjqjmgnwrjyumrjrfiw5krkjulo3morikoxgzpukx5ncfvabhzta"), logoUrl("ipfs://bafkreifjqjmgnwrjyumrjrfiw5krkjulo3morikoxgzpukx5ncfvabhzta"));
  assert.equal(logoUrl("https://rariva.xyz/media/a.jpg"), "https://rariva.xyz/media/a.jpg");
});

test("radar: the fingerprint survives a re-save and tells different pictures apart", () => {
  const a = dhash(grayOfPng(png(ramp(7)))!)!, b = dhash(grayOfPng(png(ramp(7).map((x) => Math.min(255, x + 3))))!)!, c = dhash(grayOfPng(png(ramp(7).map((x) => 255 - x)))!)!;
  assert.equal(distance(a, b), 0);
  assert.ok(distance(a, c) > 8);
  assert.equal(dhash(grayOfPng(png(Array(72).fill(128)))!), null, "a flat picture has no fingerprint");
  assert.equal(grayOfPng(new Uint8Array([1, 2, 3])), null);
});

// Live Pons logos as the image proxy gave them on 2026-12-18 (tests/fixtures/radar: 9 x 8 and 16 x 16), each pair later
// launch first. The 64-bit hash puts every pair within SAME_LOGO; only the copies are the same picture.
const LIVE = [
  { a: { token: "0x0044e1e68c54d68547bc1b12525b16fa5b95cd36", symbol: "HUNTER", art: "ipfs://bafkreia5pjnsd7wmjanhvfmtibdpbjrr4dafqx3hpkr3oyhr6cj4dd4pji", at: 1797578826 },
    b: { token: "0xf9e4b0c1e28c44c1309556dca9513933d692c192", symbol: "BRAINS", art: "ipfs://bafkreic2m45ntiammhbu55b4hthvba2c7uwefcea7ufly3b5cu4iut32be", at: 1797538417 }, copy: false },
  { a: { token: "0x61b553972c446d311585e075f5fd66dacc7fc08b", symbol: "POCHA", art: "ipfs://bafybeihdyvfvek3zes6ehr5qnnn37u7l3vl2exqm27kogf4gowkfp34mqu", at: 1797580131 },
    b: { token: "0x77f41b8b0635eab15b5caef8386c280bb9f67730", symbol: "RILO", art: "ipfs://bafkreiadie6rpuqhknbmxa35mq55x6nnnv5l2cbdnqqtrygtgmck5dadha", at: 1797354321 }, copy: false },
  { a: { token: "0x3254ac7bf7bdc02a2011c254dbde8c48a3024d23", symbol: "FURLVO", art: "ipfs://bafkreieagr4puketjxli5jf4edv4gkghd3qvcgtsv2jwcs5ideqhzcml5y", at: 1797576190 },
    b: { token: "0x19be633ac4645e39c6a0bdf06f35cd5518ae721d", symbol: "FLOAT", art: "ipfs://Qmap3ZmvaQ8cFofE5ZvP7boiDdmhyMoETMPjSR825QWvW5", at: 1797396346 }, copy: false },
  { a: { token: "0x1b4ff35a8beddfbab2f4484204b17f74bd29b7cc", symbol: "DIAL", art: "ipfs://bafkreibm7b6fg5ettwqnu7xczqj5ftb4swtyzuyqbcir65c5kfjj2q6tym", at: 1797578668 },
    b: { token: "0x312c57a1f3f64d5063ef84d836a93ff1a8390427", symbol: "Ebbdial", art: "ipfs://bafybeigeiqdtdfjsftl6nt3xmtcdeulnn3wb6gmafnzecuhg6uhv3wmbl4", at: 1797558152 }, copy: true },
  { a: { token: "0x61efec35437ffb39a045002fa993b6099774ef41", symbol: "KICK", art: "https://gateway.pinata.cloud/ipfs/bafkreifjqjmgnwrjyumrjrfiw5krkjulo3morikoxgzpukx5ncfvabhzta", at: 1797576998 },
    b: { token: "0xd8e37918550d474685e6b5a87f0f6ad7882db024", symbol: "Kickpad", art: "ipfs://bafybeighep24ocf5rojyv5l2ed3hhl43lwp2bigtcaj4mdrh6duu4oqau4", at: 1797451442 }, copy: true },
  // A wordmark on black: close on average (9.2 levels), but the letters do not line up.
  { a: { token: "0x65f1cf95a41353c824bb116417f581de6a4fb824", symbol: "BROKBTC", art: "https://gateway.pinata.cloud/ipfs/bafkreieybwroryu2wrgfbut24ub56htqzyayofhdna7vgxpi2ky5ya23su", at: 1797458029 },
    b: { token: "0x49e3b0c681346cab420bc60eef7990de48352406", symbol: "HAMX", art: "https://gmgn.ai/external-res/f5a5dabfc33f437d686fe9b440ef35f1_v2.webp", at: 1797285923 }, copy: false },
];
const fixture = (token: string, w: 9 | 16) => new Uint8Array(readFileSync(new URL(`./fixtures/radar/${token.slice(0, 10)}-${w}.png`, import.meta.url)));

test("radar: a logo within 8 bits is the same logo only when the 16 x 16 pictures agree", () => {
  for (const { a, b, copy } of LIVE) {
    assert.ok(distance(dhash(grayOfPng(fixture(a.token, 9))!)!, dhash(grayOfPng(fixture(b.token, 9))!)!) <= 8, `${a.symbol} and ${b.symbol} are shortlisted`);
    assert.equal(samePicture(grayOfPng(fixture(a.token, 16))!.gray, grayOfPng(fixture(b.token, 16))!.gray), copy, `${a.symbol} and ${b.symbol}`);
  }
  assert.equal(samePicture(new Uint8Array(256), new Uint8Array(64)), false);
});

test("radar: a tick calls the copies copycats and leaves the look-alikes alone", async () => {
  const store = memStore(), launches = LIVE.flatMap((p) => [p.a, p.b]), byLogo = new Map(launches.map((l) => [logoUrl(l.art), l.token]));
  const fake = (async (u: string | URL | Request) => {
    const url = new URL(String(u));
    if (String(u) === PONS_LAUNCHES) return Response.json({ items: launches.map((l, i) => ({ address: l.token, name: l.symbol, symbol: l.symbol, artwork: l.art, deployer: "0x" + i.toString(16).repeat(40), createdAt: l.at, socials: {} })) });
    const token = url.hostname === "wsrv.nl" ? byLogo.get(url.searchParams.get("url")) : undefined;
    if (token) return new Response(new Blob([fixture(token, url.searchParams.get("w") === "16" ? 16 : 9)]), { headers: { "content-type": "image/png" } });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const chain = { brands: async () => [], brandLive: async () => null, saveProjects: async () => {}, projects: async () => [], saveFigures: async () => {} };
  while ([...store.rows.values()].some((l) => !l.checkedAt) || !store.rows.size) await radarTick({ store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-18T12:00:00Z") });
  for (const { a, b, copy } of LIVE) {
    const v = store.rows.get(a.token)!.verdict!;
    assert.equal(v.call, copy ? "copycat" : "unclear", a.symbol);
    assert.equal(v.twin, copy ? b.token : undefined, a.symbol);
  }
});

// Lystra's logo (gold lines on a dark ground, 64-bit hash 0f0f0f0f0f0f0f0f: just "bright in the middle") and the 14
// launches the radar said wore it on 2026-12-18: 1-9 bits away, 31-85 levels apart at 16 x 16.
const LYSTRA = "0x992c8cd7025bdb519ce81e9594d6e090e9647655";
const LOOKALIKES: [string, string, string, number][] = [
  ["0x1a33e1ac3598e27e093231d8c9a7a2d745adc677", "AURUM", "https://gateway.pinata.cloud/ipfs/QmVwk96A2mFyhHcRQckLSLo5nCQAktPc7f5PfQqp91fjzJ", 1797604655],
  ["0x08dc9b5d0d7a060df843a51141c559e656e3ccc7", "DORIC", "ipfs://bafkreicnpamlgljpkzhvot7vrt3vhjr4s7gdqv7oyxri56wam7sg4g7ute", 1797601239],
  ["0x8fb5f286580e29b67f19d97e079b0253a13e213d", "AURUMNET", "ipfs://bafkreic7jyfjmo3g7dtzrshji6urlw6d2kpnw2kzub5acu5m4lk3vtiruq", 1797577620],
  ["0x3bb26ceb69906277f7af62301a36e433e0e39855", "DORIC", "ipfs://bafkreicnpamlgljpkzhvot7vrt3vhjr4s7gdqv7oyxri56wam7sg4g7ute", 1797573029],
  ["0xd8d9627ee791ff29a55a9938317e30bde46c85b8", "GWEI", "https://beeimg.com/images/f78975065523.jpg", 1797503167],
  ["0xaff22963032e7f77387bfeb6d500ffa678b9dad9", "NMB", "ipfs://bafkreidly5o2v6lw67zm6ts6k5nnwtsbsydl3ora2sfxfjmyupcz7fj2o4", 1797423219],
  ["0x1a8e0eb0de1c12177d43a11aca68e7c5597dd49f", "RUNE4663", "https://gmgn.ai/external-res/178685f1fde8026cbca3bf11f7bdc14b_v2.webp", 1797393509],
  ["0x0b60b792037c1f1788004489b2dd6825ba7a2b66", "RUNE4663", "ipfs://bafybeidou4t42ac5ljob5p3f463kmjvbnzyvn4yyqdzxwj5nfz6bf4y6qu", 1797388116],
  ["0x14a3de8e5a3ece493e7262c62784c97f2a60076f", "GWEIHOOD", "ipfs://bafkreiczku4p6l4tnqll5vsupbag3yignydol3hnrurlwdtghquazv4ehu", 1797509439],
  ["0x265b406681bdff4737419a28fcd0273ce9fd5df2", "GWEI", "ipfs://bafkreicmirukuycxylyq3armbmwmtqmaguklgvmaxknrx5lvkwaxgkhngi", 1797502473],
  ["0x6b77f2ec98ec53222350136b9ea69fd702aa53cc", "COAL", "ipfs://bafkreicnurtgtgqqpqxwiwvwgmjpwbkpd3gxrrnrjio4rsott7wau5kzti", 1797420745],
  ["0x79a3d8a8152ef5a297b4f3db33603d9accca255e", "GWEI", "ipfs://bafkreiazo5ymnchsgnsq5atmdgdywlx4mfydgeyelt665rwgeay6agsfom", 1797530351],
  ["0xebe22a9c5762b6e215f7adb5b3b1ae7065f00e42", "GWEI", "ipfs://bafkreiazo5ymnchsgnsq5atmdgdywlx4mfydgeyelt665rwgeay6agsfom", 1797531146],
  ["0xff63183cf396cea779789e9aeb1f80368c86838d", "HOODCITY", "ipfs://bafkreib3ffzsmkuiurr6wg5tcoqa5l6i7s4cnilxxop3fsyatqcguwlqnq", 1797591799],
];
// Copies that must stay flagged, each later launch first.
const COPIES: [string, string, string, number][] = [
  ["0x940f0e88b5212b509a8f8a868cd64214fc2198ba", "FRNT", "ipfs://bafybeifh3eulbauduhvh6xwxtur2zro5pcijip72cqsu4pogrn3qr7m4am", 1797606109],
  ["0xca521ca281e4d4d847fb664a1ac2c73574a5a994", "FRNT", "ipfs://bafkreieopjd6b56cruc42b54v5nioe6mzp7347gdramjnplychkq5kw7zy", 1797352812],
  ["0x6f46a28b787fa9e1fc78ae23d73b83aa81dad809", "LIMEN", "ipfs://bafkreif3bstsg36tvjuvg3y7bqd3lnrwzjezwlvjp2sqt4dpmnwfp557ne", 1797610358],
  ["0xdb2a29e07f808f44fc0b6bf4bdcb932648c9e650", "LIMEN", "ipfs://bafkreiergz3ybz6jnrqnkpgoc7tl5hvqeyoducsro3nq5sguj2227fakti", 1797586199],
  ["0x3b28b8a8071e1dc09d462362d64d8c7fedeebe65", "SIETCH", "https://gateway.pinata.cloud/ipfs/QmY3g2wX9GjiSZaqxhoXyd2rSGwZ61Dv8JJsJsYXAWamdX", 1797610246],
  ["0x134936265dbc6d1ce461258acbc82aab55a28f1a", "SIETCH", "https://beeimg.com/images/z32567885984.jpg", 1797606975],
];
const LYSTRA_ART: [string, string, string, number] = ["0x992c8cd7025bdb519ce81e9594d6e090e9647655", "LYSTRA", "ipfs://bafkreihwmlr4e3t3qrgbgribwepwkyrbg7myi2oysdehsrcubjhhl6x2dm", 1797359426];
const EBBDIAL: [string, string, string, number] = ["0x312c57a1f3f64d5063ef84d836a93ff1a8390427", "Ebbdial", "ipfs://bafybeigeiqdtdfjsftl6nt3xmtcdeulnn3wb6gmafnzecuhg6uhv3wmbl4", 1797558152];

test("radar: a picture that only shares a bright middle with a Hub brand's picture or an earlier logo is not called a copy", async () => {
  const store = memStore(), all = [LYSTRA_ART, ...LOOKALIKES, ...COPIES, EBBDIAL];
  const hash9 = (t: string) => dhash(grayOfPng(fixture(t, 9))!)!, gray16 = (t: string) => grayOfPng(fixture(t, 16))!.gray;
  assert.equal(hash9(LYSTRA), "0f0f0f0f0f0f0f0f");
  assert.ok(LOOKALIKES.filter(([t]) => distance(hash9(t), hash9(LYSTRA)) <= 8).length >= 11, "most are shortlisted by the 64-bit hash");
  // @rhiablo's X picture is Lystra's logo; @doricfake shows it too, beside another contract; @ebbdialrn shows Ebbdial's own logo.
  const LYSTRA_PIC = "https://pbs.twimg.com/profile_images/1/lystra_400x400.jpg", EBB_PIC = "https://pbs.twimg.com/profile_images/2/ebb_400x400.jpg";
  const byPicture = new Map<string, string>([...all.map(([t, , art]) => [logoUrl(art)!, t] as [string, string]), [LYSTRA_PIC, LYSTRA], [EBB_PIC, EBBDIAL[0]]]);
  const x = (handle: string, pic: string, bio: string) => new Response(`<meta property="og:title" content="${handle} (@${handle}) / X"><meta property="og:image" content="${pic}"><meta property="og:description" content="${bio}">`, { headers: { "content-type": "text/html" } });
  const lists = (t: string) => (t === EBBDIAL[0] ? "https://x.com/ebbdialrn" : t === "0x08dc9b5d0d7a060df843a51141c559e656e3ccc7" ? "https://x.com/doricfake" : undefined);
  const fake = (async (u: string | URL | Request) => {
    const s = String(u), url = new URL(s);
    if (s === PONS_LAUNCHES) return Response.json({ items: all.map(([address, symbol, artwork, createdAt], i) => ({ address, name: symbol, symbol, artwork, deployer: "0x" + (i + 1).toString(16).padStart(40, "0"), createdAt, socials: { twitter: lists(address) } })) });
    const token = url.hostname === "wsrv.nl" ? byPicture.get(url.searchParams.get("url")!) : undefined;
    if (token) return new Response(new Blob([fixture(token, url.searchParams.get("w") === "16" ? 16 : 9)]), { headers: { "content-type": "image/png" } });
    if (s.startsWith("https://x.com/rhiablo")) return x("rhiablo", LYSTRA_PIC, "gm");
    if (s.startsWith("https://x.com/doricfake")) return x("doricfake", LYSTRA_PIC, `CA: 0x${"7".repeat(40)}`);
    if (s.startsWith("https://x.com/ebbdialrn")) return x("ebbdialrn", EBB_PIC, `CA: 0x${"8".repeat(40)}`);
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const chain = { brands: async () => [{ token: LYSTRA, names: ["Lystra"], symbol: "LYSTRA", links: { website: null, x: "rhiablo" }, removed: false }], brandLive: async () => null, saveProjects: async () => {}, projects: async () => [], saveFigures: async () => {} };
  while ([...store.rows.values()].some((l) => !l.checkedAt) || !store.rows.size) await radarTick({ store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-18T12:00:00Z") });
  const v = (t: string) => store.rows.get(t)!.verdict!;
  for (const [t, symbol] of LOOKALIKES) {
    assert.notEqual(v(t).handle, "rhiablo", `${symbol} does not wear @rhiablo's picture`);
    assert.notEqual(v(t).twin, LYSTRA, `${symbol} is no copy of $LYSTRA`);
    // Two of them are the same file launched twice (DORIC, GWEI): those copies stand.
    if (v(t).twin) assert.ok(samePicture(gray16(t), gray16(v(t).twin!)), `${symbol}'s twin is the same picture`);
  }
  assert.equal(v("0x08dc9b5d0d7a060df843a51141c559e656e3ccc7").call, "copycat", "DORIC's file was launched before; its X picture (Lystra's) is not its logo");
  assert.match(v("0x08dc9b5d0d7a060df843a51141c559e656e3ccc7").text, /^Same logo as \$DORIC/);
  for (let i = 0; i < COPIES.length; i += 2) {
    assert.equal(v(COPIES[i][0]).call, "copycat", COPIES[i][1]);
    assert.equal(v(COPIES[i][0]).twin, COPIES[i + 1][0], COPIES[i][1]);
  }
  assert.equal(v(EBBDIAL[0]).call, "lifted", "Ebbdial wears @ebbdialrn's picture, and @ebbdialrn shows another contract");
  assert.equal(v(EBBDIAL[0]).handle, "ebbdialrn");
});

const L: Launch = { token: "0x" + "1".repeat(40), name: "Orbit", symbol: "ORB", logo: "https://x/l.png", x: "orbit", site: null, deployer: "0x" + "d".repeat(40), at: "2026-12-15T10:00:00.000Z", via: "pons" };
const E: Evidence = { logo: "f0f0f0f0f0f0f0f0", linked: { handle: "orbit", avatar: null, shows: false }, site: null, marks: [], brand: null, twin: null };

test("radar: the call", () => {
  assert.equal(verdictOf(L, { ...E, linked: { handle: "orbit", avatar: null, shows: true } }).call, "official");
  const ownPicture = verdictOf(L, { ...E, linked: { handle: "orbit", avatar: "f0f0f0f0f0f0f0f1", shows: false } });
  assert.equal(ownPicture.call, "unclear", "a team using its own picture, before it posts the contract");
  assert.match(ownPicture.text, /@orbit's profile picture, and @orbit has not posted this contract yet: the team's own launch, or a copy/);
  const lifted = verdictOf(L, { ...E, linked: { handle: "orbit", avatar: "f0f0f0f0f0f0f0f1", shows: false, other: true } });
  assert.equal(lifted.call, "lifted");
  assert.match(lifted.text, /but @orbit shows a different contract/);
  assert.equal(verdictOf(L, { ...E, linked: null, marks: [{ handle: "bigbrand", hash: "f0f0f0f0f0f0f0f0" }] }).handle, "bigbrand");
  const twin = verdictOf(L, { ...E, twin: { token: "0x" + "2".repeat(40), symbol: "ORB", sameDeployer: false } });
  assert.equal(twin.call, "copycat");
  assert.match(twin.text, /^Same logo as \$ORB \(0x2222…2222\), launched earlier by another wallet\./);
  assert.match(verdictOf(L, { ...E, twin: { token: "0x" + "2".repeat(40), symbol: "ORB", sameDeployer: true } }).text, /A relaunch: the same wallet made \$ORB/);
  assert.equal(verdictOf(L, { ...E, brand: { token: "0x" + "3".repeat(40), name: "Orbit", liveOn: "orbit.xyz" } }).call, "copycat");
  assert.equal(verdictOf(L, E).call, "unclear");
  assert.equal(verdictOf(L, E).logo, E.logo, "the fingerprint is kept for later launches");
});

function memStore(): RadarStore & { rows: Map<string, Checked> } {
  const rows = new Map<string, Checked>(), m = new Map<string, { hash: string | null; avatar: string | null }>();
  const all = () => [...rows.values()].sort((a, b) => b.at.localeCompare(a.at));
  return {
    rows,
    add: async (ls) => { let n = 0; for (const l of ls) if (!rows.has(l.token)) { rows.set(l.token, { ...l, verdict: null, checkedAt: null }); n++; } return n; },
    due: async (n) => all().filter((l) => !l.checkedAt).reverse().slice(0, n),
    checked: async (t, v: Verdict, now) => { Object.assign(rows.get(t)!, { verdict: v, checkedAt: now.toISOString() }); },
    recent: async (n, calls) => all().filter((l) => !calls || (!!l.verdict && calls.includes(l.verdict.call))).slice(0, n),
    find: async () => [],
    lookup: async (ts) => ts.flatMap((t) => (rows.has(t) ? [rows.get(t)!] : [])),
    checkedAfter: async () => [],
    newestCheck: async () => null,
    byHandle: async (h) => [...rows.values()].filter((l) => l.verdict && l.x === h).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null,
    byTokens: async (ts) => ts.flatMap((t) => (rows.has(t) ? [rows.get(t)!] : [])),
    counts: async () => ({ official: 0, lifted: 0, copycat: 0, unclear: 0 }),
    logos: async (before, n) => all().filter((l) => l.at < before && l.verdict?.logo).slice(0, n).map((l) => ({ token: l.token, symbol: l.symbol, deployer: l.deployer, hash: l.verdict!.logo!, logo: l.logo })),
    marks: async () => [...m].flatMap(([handle, k]) => (k.hash ? [{ handle, hash: k.hash, avatar: k.avatar }] : [])),
    marksDue: async (hs, n) => hs.filter((h) => !m.has(h)).slice(0, n),
    setMark: async (h, hash, _now, avatar = null) => { m.set(h, { hash, avatar }); },
  };
}

test("radar: a page of only new launches is followed by the second page, in place of one check", async () => {
  const store = memStore(), asked: string[] = [];
  const item = (n: number) => ({ address: "0x" + String(n).repeat(40), name: `N${n}`, symbol: `N${n}`, artwork: null, deployer: "0x" + "a".repeat(40), createdAt: 1797340000 + n * 60, socials: {} });
  const fake = (async (u: string | URL | Request) => {
    const url = String(u);
    if (!url.startsWith(PONS_LAUNCHES)) return new Response("no", { status: 404 });
    asked.push(url);
    return Response.json(url.includes("&cursor=") ? { items: [item(2), item(1)], nextCursor: "c2" } : { items: [item(4), item(3)], nextCursor: "17.0x3" });
  }) as typeof fetch;
  const chain = { brands: async () => [], brandLive: async () => null, saveProjects: async () => {}, projects: async () => [], saveFigures: async () => {} };
  const d = { store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:00:00Z") };
  const first = await radarTick(d);
  assert.deepEqual([first.added, first.checked], [4, 2]);
  assert.deepEqual(asked, [PONS_LAUNCHES, `${PONS_LAUNCHES}&cursor=17.0x3`]);
  assert.deepEqual([...store.rows.values()].filter((l) => l.verdict).map((l) => l.symbol).sort(), ["N1", "N2"], "the oldest first, from the second page");
  const second = await radarTick(d);
  assert.deepEqual([second.added, second.checked, asked.length], [0, 2, 3], "nothing new: one page is enough");
});

test("radar: a tick reads the launches, checks the oldest first and finds the copy of an earlier logo", async () => {
  const store = memStore(), logo = png(ramp(7)), other = png(ramp(7).map((x) => 255 - x));
  const item = (n: number, symbol: string, art: string, deployer: string, twitter?: string) => ({ address: "0x" + String(n).repeat(40), name: symbol, symbol, artwork: art, deployer: "0x" + deployer.repeat(40), createdAt: 1797340000 + n * 60, socials: { twitter } });
  const fake = (async (u: string | URL | Request) => {
    const url = String(u);
    if (url === PONS_LAUNCHES) return Response.json({ items: [item(3, "LEPO", "https://img.test/a.png", "b"), item(2, "LEPO", "https://img.test/a.png", "a", "https://x.com/lepo"), item(1, "MOON", "https://img.test/b.png", "c"), item(4, "OWN", "https://img.test/b.png", "e", "https://x.com/own")] });
    if (url.startsWith("https://wsrv.nl/")) return new Response(new URL(url).searchParams.get("url")!.endsWith("a.png") ? new Blob([new Uint8Array(logo)]) : new Blob([new Uint8Array(other)]), { headers: { "content-type": "image/png" } });
    if (url.startsWith("https://x.com/own")) return new Response(`<meta property="og:title" content="Own (@own) / X"><meta property="og:description" content="CA: 0x${"4".repeat(40)}">`, { headers: { "content-type": "text/html" } });
    if (url.startsWith("https://x.com/lepo")) return new Response(`<meta property="og:title" content="Lepo (@lepo) / X"><meta property="og:description" content="just vibes">`, { headers: { "content-type": "text/html" } });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const pages: string[] = [], chain = { brands: async () => [], brandLive: async () => null, saveProjects: async (ps: { token: string }[]) => { pages.push(...ps.map((p) => p.token)); },
    projects: async () => [], saveFigures: async () => {} };
  const r = await radarTick({ store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:00:00Z") });
  assert.deepEqual(r, { added: 4, marks: 0, checked: 3, opened: 0, told: 0 });
  assert.deepEqual(pages, [], "no Official launch, no Hub page");
  const v = (n: number) => store.rows.get("0x" + String(n).repeat(40))!.verdict!;
  assert.equal(v(2).call, "unclear");
  assert.match(v(2).text, /@lepo has not posted this contract/);
  assert.equal(v(3).call, "copycat", "same logo as the earlier LEPO, from another wallet");
  assert.equal(v(3).twin, "0x" + "2".repeat(40));
  assert.equal(v(1).call, "unclear");
  // The next call checks the newest one: its X bio shows its contract, so it gets a Hub page to claim.
  assert.deepEqual(await radarTick({ store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:05:00Z") }), { added: 0, marks: 0, checked: 1, opened: 1, told: 0 });
  assert.equal(v(4).call, "official");
  assert.deepEqual(pages, ["0x" + "4".repeat(40)]);
  // A page that exists is not opened twice.
  const hubNow = { ...chain, brands: async () => pages.map((token) => ({ token, names: ["Own"], symbol: "OWN", links: { website: null, x: "own" }, removed: false })) };
  // A page whose links were wiped gets the launch's X account back.
  const fixed: unknown[] = [], wiped = { ...chain, brands: async () => [{ token: pages[0], names: ["Own"], symbol: "OWN", links: { website: null, x: null }, removed: false }],
    projects: async (ts: string[]) => ts.map((token) => ({ token, links: { website: null, x: null } })), saveFigures: async (ps: unknown[]) => { fixed.push(...ps); } };
  await radarTick({ store, chain: wiped as never, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:08:00Z") });
  assert.deepEqual(fixed, [{ token: pages[0], links: { website: null, x: "own" } }]);
  assert.equal((await radarTick({ store, chain: hubNow, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:10:00Z") })).opened, 0);
});

test("radar: a launch wearing a Hub brand's X picture is told to that brand's Telegram group", async () => {
  const store = memStore(), brand = "0x" + "9".repeat(40);
  const fake = (async (u: string | URL | Request) => {
    const url = String(u);
    if (url === PONS_LAUNCHES) return Response.json({ items: [{ address: "0x" + "5".repeat(40), name: "Fake Co", symbol: "FAKE", artwork: "https://img.test/a.png", deployer: "0x" + "e".repeat(40), createdAt: 1797340000, socials: {} }] });
    if (url.startsWith("https://wsrv.nl/")) return new Response(new Blob([fixture("0xdb2a29e07f808f44fc0b6bf4bdcb932648c9e650", new URL(url).searchParams.get("w") === "16" ? 16 : 9)]), { headers: { "content-type": "image/png" } });
    if (url.startsWith("https://x.com/brandco")) return new Response(`<meta property="og:title" content="Brand Co (@brandco) / X"><meta property="og:image" content="https://pbs.twimg.com/profile_images/1/a.png"><meta property="og:description" content="gm">`, { headers: { "content-type": "text/html" } });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const told: [string, string][] = [];
  const chain = { brands: async () => [{ token: brand, names: ["Brand Co"], symbol: "BCO", links: { website: null, x: "brandco" }, removed: false }], brandLive: async () => null, saveProjects: async () => {}, projects: async () => [], saveFigures: async () => {} };
  const r = await radarTick({ store, chain, fetch: fake, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-15T12:00:00Z"), tell: async (b, text) => { told.push([b, text]); } });
  assert.equal(store.rows.get("0x" + "5".repeat(40))!.verdict!.call, "lifted");
  assert.equal(r.told, 1);
  assert.equal(told[0][0], brand);
  assert.match(told[0][1], /<b>Brand Co<\/b>: a new launch on Robinhood Chain uses your X profile picture/);
  assert.match(told[0][1], /radar\?q=0x5{40}/);
});

test("mostCopied counts copies of a Hub brand's name and borrowed X pictures, most first, since the given time", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 16, h)).toISOString();
  const row = (token: string, h: number, verdict: Verdict): Checked => ({ token, name: "x", symbol: "X", logo: null, x: null, site: null, deployer: null, at: at(h), via: "pons", verdict, checkedAt: at(h) });
  const sotto = { token: "0x" + "6".repeat(40), name: "Sotto Market" };
  const rows = [
    row("0x" + "1".repeat(40), 10, { call: "copycat", text: "", brand: sotto }),
    row("0x" + "2".repeat(40), 11, { call: "copycat", text: "", brand: sotto }),
    row("0x" + "3".repeat(40), 12, { call: "lifted", text: "", handle: "orbit" }),
    row("0x" + "4".repeat(40), 12, { call: "copycat", text: "" }), // same logo as an earlier launch: no brand to name
    row("0x" + "5".repeat(40), 12, { call: "official", text: "", handle: "sottomarketxyz" }),
    row("0x" + "7".repeat(40), 1, { call: "copycat", text: "", brand: sotto }), // before the window
  ];
  assert.deepEqual(mostCopied(rows, at(5)), [
    { name: "Sotto Market", token: sotto.token, handle: null, copies: 2, last: at(11) },
    { name: "@orbit", token: null, handle: "orbit", copies: 1, last: at(12) },
  ]);
  assert.deepEqual(mostCopied(rows, at(5), 1).map((c) => c.name), ["Sotto Market"]);
});

test("radar: a contract, name or ticker is looked up here; an account, a site or a post goes to the brand check", () => {
  for (const q of ["0x" + "a".repeat(40), "Orbit", "$ORB", " orbit "]) assert.equal(radarAsk(q), "radar", q);
  for (const q of ["@orbit", "orbit.xyz", "https://x.com/orbit/status/1", "x.com/orbit"]) assert.equal(radarAsk(q), "check", q);
});
