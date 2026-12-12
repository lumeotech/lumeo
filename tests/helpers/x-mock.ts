/**
 * A fake X API for the scheduler tests (and scripts/x-mock.mjs follows the same answers): OAuth token, refresh and
 * revoke, /2/users/me, chunked media upload with processing, POST /2/tweets. `fail` lets a test break one call.
 */
export type Call = { method: string; path: string; body: string; auth: string };

export function mockX(opts: { processingPolls?: number } = {}) {
  const calls: Call[] = [];
  const tweets: { id: string; text?: string; media?: string[]; replyTo?: string }[] = [];
  const fail: Record<string, { status: number; times: number; body?: string; throws?: boolean }> = {};
  let n = 0, polls = 0, refreshes = 0;
  const revoked: string[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  const fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    const body = init.body instanceof FormData ? `form:${init.body.get("segment_index")}` : String(init.body ?? "");
    const auth = new Headers(init.headers).get("authorization") ?? "";
    const key = `${method} ${url.pathname}`;
    calls.push({ method, path: url.pathname + url.search, body, auth });
    const f = Object.entries(fail).find(([k]) => key.startsWith(k));
    if (f && f[1].times > 0) {
      f[1].times--;
      if (f[1].throws) throw new TypeError("network down");
      return new Response(f[1].body ?? JSON.stringify({ detail: "mock failure" }), { status: f[1].status, headers: { "retry-after": "0" } });
    }
    if (key === "POST /2/oauth2/token") {
      const form = new URLSearchParams(body);
      if (form.get("grant_type") === "authorization_code") {
        if (form.get("code") !== "good-code" || !form.get("code_verifier")) return json({ error: "invalid_request" }, 400);
        return json({ token_type: "bearer", expires_in: 7200, access_token: "access-1", refresh_token: "refresh-1", scope: "tweet.write" });
      }
      if (form.get("refresh_token")?.startsWith("refresh-")) {
        refreshes++;
        return json({ expires_in: 7200, access_token: `access-${refreshes + 1}`, refresh_token: `refresh-${refreshes + 1}` });
      }
      return json({ error: "invalid_grant" }, 400);
    }
    if (key === "POST /2/oauth2/revoke") { revoked.push(new URLSearchParams(body).get("token")!); return json({ revoked: true }); }
    if (key === "GET /2/users/me") return json({ data: { id: "42", username: "lumeotech", name: "Lumeo" } });
    if (key === "POST /2/media/upload/initialize") {
      const m = JSON.parse(body);
      return json({ data: { id: `m${++n}`, media_key: `7_${n}`, expires_after_secs: 86400, category: m.media_category } });
    }
    if (/^POST \/2\/media\/upload\/[^/]+\/append$/.test(key)) return new Response(null, { status: 204 });
    if (/^POST \/2\/media\/upload\/[^/]+\/finalize$/.test(key)) {
      const video = calls.some((c) => c.path === "/2/media/upload/initialize" && c.body.includes("tweet_video"));
      return json({ data: { id: url.pathname.split("/")[4], ...(video ? { processing_info: { state: "pending", check_after_secs: 1 } } : {}) } });
    }
    if (key === "GET /2/media/upload") {
      polls++;
      const done = polls > (opts.processingPolls ?? 1);
      return json({ data: { id: url.searchParams.get("media_id"), processing_info: done ? { state: "succeeded" } : { state: "in_progress", check_after_secs: 1 } } });
    }
    if (key === "POST /2/tweets") {
      const b = JSON.parse(body);
      const id = String(1000 + tweets.length);
      tweets.push({ id, text: b.text, media: b.media?.media_ids, replyTo: b.reply?.in_reply_to_tweet_id });
      return json({ data: { id, text: b.text } }, 201);
    }
    return json({ title: "Not Found" }, 404);
  };

  return { fetch: fetch as typeof globalThis.fetch, calls, tweets, fail, revoked, get refreshes() { return refreshes; } };
}
