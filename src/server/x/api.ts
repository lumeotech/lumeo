import type { Tokens, XConfig } from "./oauth.ts";

/**
 * The few X API v2 calls the scheduler makes (docs.x.com): OAuth token, refresh and revoke; /2/users/me; chunked
 * media upload (initialize, append, finalize, status); POST /2/tweets. `fetch` is passed in so tests mock X.
 */
type Fetch = typeof fetch;

export class XError extends Error {
  /** `unsafe`: the post may have gone out (no answer from X), so retrying could post twice. */
  readonly status: number;
  readonly retryAfterMs: number;
  readonly unsafe: boolean;
  constructor(message: string, status: number, retryAfterMs = 0, unsafe = false) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.unsafe = unsafe;
  }
  /** 429 and 5xx are worth another try; a 4xx is the request's fault and will fail the same way. */
  get retryable() {
    return !this.unsafe && (this.status === 0 || this.status === 429 || this.status >= 500);
  }
}

async function read(res: Response, what: string) {
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch { /* not JSON: keep the text for the message */ }
  if (!res.ok) {
    const detail = (body.detail ?? body.error_description ?? body.title ?? body.error ?? text.slice(0, 200)) || res.statusText;
    const retryAfter = Number(res.headers.get("retry-after"));
    const reset = Number(res.headers.get("x-rate-limit-reset"));
    const wait = retryAfter > 0 ? retryAfter * 1000 : reset > 0 ? Math.max(0, reset * 1000 - Date.now()) : 0;
    throw new XError(`${what}: ${res.status} ${String(detail)}`, res.status, wait);
  }
  return body;
}

export function xApi(cfg: Pick<XConfig, "clientId" | "clientSecret" | "apiBase">, fetchFn: Fetch = fetch) {
  const base = cfg.apiBase;
  const basic = `Basic ${btoa(`${cfg.clientId}:${cfg.clientSecret}`)}`;

  async function call(what: string, url: string, init: RequestInit, unsafe = false) {
    let res: Response;
    try {
      res = await fetchFn(url, init);
    } catch (e) {
      throw new XError(`${what}: ${(e as Error).message}`, 0, 0, unsafe);
    }
    // A 5xx on a post leaves its outcome unknown: X may have made it.
    if (unsafe && res.status >= 500) {
      throw new XError(`${what}: ${res.status} from X, the post may or may not be up`, res.status, 0, true);
    }
    return read(res, what);
  }

  async function tokenCall(form: Record<string, string>, what: string): Promise<Tokens> {
    const body = await call(what, `${base}/2/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: basic },
      body: new URLSearchParams(form),
    });
    if (typeof body.access_token !== "string") throw new XError(`${what}: no access_token in X's answer`, 502);
    return {
      access: body.access_token,
      refresh: typeof body.refresh_token === "string" ? body.refresh_token : null,
      expiresAt: Date.now() + (Number(body.expires_in) || 7200) * 1000,
    };
  }

  const auth = (token: string, json = false) => ({ authorization: `Bearer ${token}`, ...(json ? { "content-type": "application/json" } : {}) });

  return {
    exchangeCode: (code: string, verifier: string, redirectUri: string) =>
      tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier, client_id: cfg.clientId }, "token"),

    refresh: (refreshToken: string) => tokenCall({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: cfg.clientId }, "refresh"),

    async revoke(token: string, hint: "access_token" | "refresh_token") {
      await call("revoke", `${base}/2/oauth2/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", authorization: basic },
        body: new URLSearchParams({ token, token_type_hint: hint, client_id: cfg.clientId }),
      });
    },

    async me(token: string) {
      const body = await call("users/me", `${base}/2/users/me`, { headers: auth(token) });
      const d = body.data as { id?: string; username?: string; name?: string } | undefined;
      if (!d?.id || !d.username) throw new XError("users/me: no user in X's answer", 502);
      return { id: d.id, username: d.username, name: d.name ?? d.username };
    },

    async mediaInit(token: string, mediaType: string, totalBytes: number, category: string) {
      const body = await call("media initialize", `${base}/2/media/upload/initialize`, {
        method: "POST", headers: auth(token, true), body: JSON.stringify({ media_type: mediaType, total_bytes: totalBytes, media_category: category }),
      });
      const id = (body.data as { id?: string } | undefined)?.id;
      if (!id) throw new XError("media initialize: no id in X's answer", 502);
      return id;
    },

    async mediaAppend(token: string, id: string, index: number, bytes: Uint8Array, mediaType: string) {
      const form = new FormData();
      form.set("segment_index", String(index));
      form.set("media", new Blob([bytes as BlobPart], { type: mediaType }), "chunk");
      await call("media append", `${base}/2/media/upload/${encodeURIComponent(id)}/append`, { method: "POST", headers: auth(token), body: form });
    },

    async mediaFinalize(token: string, id: string) {
      const body = await call("media finalize", `${base}/2/media/upload/${encodeURIComponent(id)}/finalize`, { method: "POST", headers: auth(token) });
      return processing(body);
    },

    async mediaStatus(token: string, id: string) {
      const body = await call("media status", `${base}/2/media/upload?command=STATUS&media_id=${encodeURIComponent(id)}`, { headers: auth(token) });
      return processing(body);
    },

    async tweet(token: string, text: string, mediaIds: string[], replyTo: string | null) {
      const payload: Record<string, unknown> = text.trim() ? { text } : {};
      if (mediaIds.length) payload.media = { media_ids: mediaIds };
      if (replyTo) payload.reply = { in_reply_to_tweet_id: replyTo };
      const body = await call("post", `${base}/2/tweets`, { method: "POST", headers: auth(token, true), body: JSON.stringify(payload) }, true);
      const id = (body.data as { id?: string } | undefined)?.id;
      if (!id) throw new XError("post: X answered without a post id, the post may or may not be up", 502, 0, true);
      return id;
    },
  };
}

export type XApi = ReturnType<typeof xApi>;

/** processing_info → done, still working (with X's suggested wait) or failed. */
function processing(body: Record<string, unknown>): { state: "done" | "wait" | "failed"; waitMs: number; error?: string } {
  const info = (body.data as { processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } } } | undefined)?.processing_info;
  if (!info || info.state === "succeeded") return { state: "done", waitMs: 0 };
  if (info.state === "failed") return { state: "failed", waitMs: 0, error: info.error?.message ?? "X could not process the media" };
  return { state: "wait", waitMs: (info.check_after_secs ?? 5) * 1000 };
}
