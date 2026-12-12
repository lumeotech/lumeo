/**
 * Hub publishing and editing (update 27), with storage, the network and chain reads passed in, so it is tested
 * without any of them. The route (src/app/api/hub) wires the real ones.
 */
import { cleanContent, cleanDomain, hashKey, metaHas, OWNER_KEY, ownerRecord, postFigure, siteOf, slugProblem, txtHas, txtName, type Hub, type HubContent, type HubPost } from "../../lib/hub.ts";

export type StoredHub = Hub & { keyHash: string };
export type HubStore = {
  bySlug(slug: string): Promise<StoredHub | null>;
  /** The Hub on a registrable domain (siteOf): on the site itself or on any of its subdomains. */
  byDomain(site: string): Promise<StoredHub | null>;
  save(h: StoredHub): Promise<void>;
  remove(slug: string): Promise<void>;
};
export type Deps = { store: HubStore; fetch: typeof fetch; events: (tx: string) => Promise<{ exact: string }[]>; now?: () => Date };
export type Result = { ok: true; hub: Hub; via?: "dns" | "meta" } | { ok: false; status: number; error: string };

const fail = (status: number, error: string): Result => ({ ok: false, status, error });
const MAX_NEW_POSTS = 4;

/** Reads the owner record: DNS TXT at _lumeo.<domain> (DNS over HTTPS), else the meta tag on https://<domain>/. */
export function domainProof(domain: string, slug: string, keyHash: string, f: typeof fetch, deployer: string | null = null): Promise<"dns" | "meta" | null> {
  return recordProof(domain, "lumeo-hub", ownerRecord(slug, keyHash, deployer), f);
}

/** Looks for `want` as a TXT record at _lumeo.<domain>, else as <meta name="<metaName>" content="<want>"> on https://<domain>/. */
export async function recordProof(domain: string, metaName: string, want: string, f: typeof fetch): Promise<"dns" | "meta" | null> {
  try {
    const r = await f(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(txtName(domain))}&type=TXT`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = (await r.json()) as { Answer?: { type: number; data: string }[] };
      if (txtHas((j.Answer ?? []).filter((a) => a.type === 16).map((a) => a.data), want)) return "dns";
    }
  } catch { /* try the meta tag */ }
  try {
    const r = await f(`https://${domain}/`, { headers: { accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(6000) });
    if (r.ok && r.body) {
      // Only the start of the page: the tag belongs in <head>.
      const reader = r.body.getReader();
      let html = "";
      const dec = new TextDecoder();
      while (html.length < 200_000) {
        const { value, done } = await reader.read();
        if (done) break;
        html += dec.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      void reader.cancel().catch(() => {});
      if (metaHas(html, metaName, want)) return "meta";
    }
  } catch { /* not reachable */ }
  return null;
}

/**
 * New or changed posts are checked against the chain; posts already on the Hub keep their checked figure and the day
 * they were added. A new post is dated now, by the server (the owner cannot set the date): the trust panel's trend.
 */
async function checkPosts(next: HubPost[], prev: HubPost[], events: Deps["events"], now: string): Promise<HubPost[] | string> {
  const fresh = next.filter((p) => !prev.some((q) => q.tx === p.tx && q.text === p.text && q.figure));
  if (fresh.length > MAX_NEW_POSTS) return `add at most ${MAX_NEW_POSTS} new posts at a time`;
  const out: HubPost[] = [];
  for (const p of next) {
    const old = prev.find((q) => q.tx === p.tx && q.text === p.text && q.figure);
    if (old) { const { added: _a, ...q } = p; out.push(old.added ? { ...q, figure: old.figure, added: old.added } : { ...q, figure: old.figure }); continue; }
    let evs: { exact: string }[];
    try { evs = await events(p.tx); } catch { return `could not read ${p.tx.slice(0, 10)}… on Robinhood Chain right now: try again in a minute`; }
    const figure = postFigure(p.text, evs);
    if (!figure) return `"${p.text.slice(0, 50)}" does not carry the exact figure of its transaction (${p.tx.slice(0, 10)}…)`;
    const { added: _a, ...q } = p;
    out.push({ ...q, figure, added: now });
  }
  return out;
}

/** Publish (or take back) a Hub: the domain must name this slug and this key. */
export async function publish(input: { slug: string; domain: string; key: string; content: unknown }, d: Deps): Promise<Result> {
  const slug = input.slug;
  const sp = slugProblem(slug);
  if (sp) return fail(400, `name: ${sp}`);
  const domain = cleanDomain(input.domain);
  if (!domain) return fail(400, "domain: the project's own domain, like orbit.xyz");
  if (!OWNER_KEY.test(input.key)) return fail(400, "the owner key is missing or damaged");
  const content = cleanContent(input.content);
  if (typeof content === "string") return fail(400, content);
  const site = siteOf(domain);
  const [bySlug, byDomain] = await Promise.all([d.store.bySlug(slug), d.store.byDomain(site)]);
  if (bySlug && bySlug.domain !== domain) return fail(409, `/b/${slug} belongs to another domain. Pick another name.`);
  if (byDomain && byDomain.slug !== slug) return fail(409, `${byDomain.domain === domain ? domain : `${site} (through ${byDomain.domain})`} already has a Hub at /b/${byDomain.slug}. One Hub per domain, subdomains included.`);
  const keyHash = await hashKey(input.key);
  const via = await domainProof(domain, slug, keyHash, d.fetch, content.record.deployer);
  if (!via) return fail(403, `No owner record found. Add the TXT record at _lumeo.${domain} or the meta tag on https://${domain}/${content.record.deployer ? " (with the deployer in it)" : ""}, wait a minute, then verify again.`);
  const now = (d.now?.() ?? new Date()).toISOString();
  const posts = await checkPosts(content.posts, bySlug?.posts ?? [], d.events, now);
  if (typeof posts === "string") return fail(422, posts);
  const hub: StoredHub = { ...content, posts, slug, domain, keyHash, verifiedAt: now, updatedAt: now };
  await d.store.save(hub);
  const { keyHash: _k, ...pub } = hub;
  return { ok: true, hub: pub, via };
}

/** Edit a published Hub with its owner key. */
export async function update(input: { slug: string; key: string; content: unknown }, d: Deps): Promise<Result> {
  const cur = await d.store.bySlug(input.slug);
  if (!cur) return fail(404, "No Hub with that name.");
  if (!OWNER_KEY.test(input.key) || (await hashKey(input.key)) !== cur.keyHash) return fail(403, "That owner key does not open this Hub.");
  const content = cleanContent(input.content);
  if (typeof content === "string") return fail(400, content);
  if (content.record.deployer && content.record.deployer !== cur.record?.deployer) return fail(403, "To add or change the deployer, put it in the domain's owner record and use Verify and publish again.");
  const now = (d.now?.() ?? new Date()).toISOString();
  const posts = await checkPosts(content.posts, cur.posts, d.events, now);
  if (typeof posts === "string") return fail(422, posts);
  const hub: StoredHub = { ...cur, ...(content as HubContent), posts, updatedAt: now };
  await d.store.save(hub);
  const { keyHash: _k, ...pub } = hub;
  return { ok: true, hub: pub };
}

/** Take a Hub down with its owner key. */
export async function remove(input: { slug: string; key: string }, d: Deps): Promise<Result | { ok: true; removed: true }> {
  const cur = await d.store.bySlug(input.slug);
  if (!cur) return fail(404, "No Hub with that name.");
  if (!OWNER_KEY.test(input.key) || (await hashKey(input.key)) !== cur.keyHash) return fail(403, "That owner key does not open this Hub.");
  await d.store.remove(cur.slug);
  return { ok: true, removed: true };
}
