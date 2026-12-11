/**
 * Fetching a page a visitor names (update 39, "a kit from your link"), without letting the link reach anything private.
 *
 * - http and https only, default ports only, no user or password in the link;
 * - host names that only exist inside a network (localhost, *.local, *.internal…) and private, loopback, link-local,
 *   metadata and other reserved addresses are refused, as a literal and after DNS, for every redirect hop;
 * - at most 3 redirects, followed by hand so each hop is checked again;
 * - a time limit and a size limit on every response, read as a stream so a large body is cut, not buffered;
 * - no cookies and no credentials: the request carries only accept and user-agent, and Set-Cookie is ignored.
 *
 * shortcut: DNS is checked with a lookup before the fetch, and the fetch resolves the name again (a rebinding window).
 * On Cloudflare Workers outbound requests leave from Cloudflare's edge, which cannot reach a private network, so the
 * lookup guards the literal and the obvious cases; move to a resolve-and-pin fetch if this ever runs elsewhere.
 */

export class LinkError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export const MAX_REDIRECTS = 3;
export const USER_AGENT = "LumeoKitReader/1.0 (+https://lumeo.technology/docs#studio)";

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".home.arpa", ".localdomain", ".onion", ".invalid"];
const BLOCKED_HOSTS = new Set(["localhost", "metadata", "metadata.google.internal", "instance-data", "kubernetes.default"]);

/** Dotted IPv4 to a number, or null. Only canonical dotted quads: the URL parser has already turned 0x7f.1 and 2130706433 into these. */
const v4num = (ip: string) => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.some((x) => x > 255) ? null : ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
};
const V4_BLOCKED: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
const inV4 = (n: number, [base, bits]: [string, number]) => bits === 0 || (n >>> (32 - bits)) === (v4num(base)! >>> (32 - bits));

/** The eight 16-bit groups of an IPv6 address (embedded IPv4 allowed), or null. */
function v6groups(ip: string): number[] | null {
  const a = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!/^[0-9a-f:.]+$/.test(a) || !a.includes(":")) return null;
  const halves = a.split("::");
  if (halves.length > 2) return null;
  const part = (s: string) => (s ? s.split(":") : []);
  const head = part(halves[0]), tail = halves.length === 2 ? part(halves[1]) : [];
  const fix = (g: string[]) => {
    const last = g[g.length - 1];
    if (last?.includes(".")) {
      const n = v4num(last);
      if (n === null) return null;
      g.splice(-1, 1, (n >>> 16).toString(16), (n & 0xffff).toString(16));
    }
    return g;
  };
  const h = halves.length === 1 ? fix(head) : head, t = halves.length === 2 ? fix(tail) : tail;
  if (!h || !t) return null;
  const missing = 8 - h.length - t.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...h, ...new Array(halves.length === 2 ? missing : 0).fill("0"), ...t];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

/** True for every address a public website cannot have: private, loopback, link-local, metadata, reserved, multicast. */
export function isPrivateIp(ip: string): boolean {
  const n = v4num(ip);
  if (n !== null) return V4_BLOCKED.some((r) => inV4(n, r));
  const g = v6groups(ip);
  if (!g) return true; // not an address we understand: refuse
  const v4 = (hi: number, lo: number) => isPrivateIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) return v4(g[6], g[7]); // ::ffff:a.b.c.d, ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return v4(g[6], g[7]); // NAT64
  if (g[0] === 0x2002) return v4(g[1], g[2]); // 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link-local, site-local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  if (g[0] === 0x2001 && g[1] < 0x200) return true; // 2001::/23 special purpose (Teredo, benchmarking, ORCHID)
  if (g[0] === 0x0100 && g.slice(1, 4).every((x) => x === 0)) return true; // discard 100::/64
  return false;
}

/**
 * The link a visitor typed, as a URL Lumeo may fetch, or a LinkError that says why not. "example.com" gets https://.
 * Checks everything that can be checked without DNS.
 */
export function checkUrl(input: string | URL): URL {
  let u: URL;
  try {
    const s = String(input).trim();
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw new LinkError("That does not look like a link. Try something like example.com.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new LinkError("Only http and https links can be read.");
  if (u.username || u.password) throw new LinkError("Links with a user name or password are not read.");
  if (u.port && !((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80"))) throw new LinkError("Only links on the usual web ports are read.");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[")) {
    if (isPrivateIp(host)) throw new LinkError("That address is private and cannot be read.");
  } else if (v4num(host) !== null) {
    if (isPrivateIp(host)) throw new LinkError("That address is private and cannot be read.");
  } else {
    if (!host.includes(".") || BLOCKED_HOSTS.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) throw new LinkError("That site is not on the public web.");
  }
  u.hash = "";
  return u;
}

export type Resolve = (host: string) => Promise<string[]>;

/** A and AAAA records over DNS-over-HTTPS (Workers have no DNS API). Empty when the name does not exist. */
export const dohResolve: Resolve = async (host) => {
  const ask = async (type: "A" | "AAAA") => {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new LinkError("Could not look up that site right now.", 502);
    const j = (await r.json()) as { Answer?: { type: number; data: string }[] };
    return (j.Answer ?? []).filter((a) => a.type === 1 || a.type === 28).map((a) => a.data);
  };
  const [a, aaaa] = await Promise.all([ask("A"), ask("AAAA")]);
  return [...a, ...aaaa];
};

/** Checks the URL and, for a host name, every address it resolves to. Results are kept per host for one reading. */
export async function checkHost(u: URL, resolve: Resolve, seen: Map<string, Promise<string[]>>): Promise<void> {
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || v4num(host) !== null) return; // literal, checked in checkUrl
  if (!seen.has(host)) seen.set(host, resolve(host));
  const ips = await seen.get(host)!;
  if (!ips.length) throw new LinkError(`Could not find ${host}. Check the spelling.`, 404);
  if (ips.some(isPrivateIp)) throw new LinkError("That site points to a private address and cannot be read.");
}

export type Fetched = { url: URL; status: number; type: string; bytes: Uint8Array };
export type SafeFetchOptions = {
  maxBytes: number;
  timeoutMs: number;
  accept: string;
  resolve?: Resolve;
  fetchImpl?: typeof fetch;
  /** Shared across the requests of one reading, so a host is looked up once. */
  seen?: Map<string, Promise<string[]>>;
};

/** Reads at most maxBytes of a response; null when the body is larger. */
async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const len = Number(res.headers.get("content-length") ?? NaN);
  if (len > maxBytes) { await res.body?.cancel().catch(() => {}); return null; }
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

/**
 * GET a public URL under the rules above. Throws LinkError with a message fit for the visitor. A non-2xx answer is
 * returned (status set), not thrown, so the caller decides what it means.
 */
export async function safeFetch(input: string | URL, o: SafeFetchOptions): Promise<Fetched> {
  const f = o.fetchImpl ?? fetch, resolve = o.resolve ?? dohResolve, seen = o.seen ?? new Map();
  const signal = AbortSignal.timeout(o.timeoutMs);
  let url = checkUrl(input);
  for (let hop = 0; ; hop++) {
    await checkHost(url, resolve, seen);
    let res: Response;
    try {
      // No credentials option: Workers have no cookie jar (and older runtimes reject the field); only these two headers go out.
      res = await f(url.toString(), { method: "GET", redirect: "manual", headers: { accept: o.accept, "user-agent": USER_AGENT }, signal });
    } catch (e) {
      throw new LinkError((e as Error).name === "TimeoutError" || signal.aborted ? "The site took too long to answer." : "Could not reach that site.", 502);
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel().catch(() => {});
      if (hop >= MAX_REDIRECTS) throw new LinkError("That link redirects too many times.", 502);
      url = checkUrl(new URL(res.headers.get("location")!, url));
      continue;
    }
    let bytes: Uint8Array | null;
    try { bytes = await readCapped(res, o.maxBytes); } catch { throw new LinkError("The site took too long to answer.", 502); }
    if (!bytes) throw new LinkError("That page is too large to read.", 413);
    return { url, status: res.status, type: (res.headers.get("content-type") ?? "").toLowerCase(), bytes };
  }
}
