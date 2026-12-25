# X scheduler

Lumeo can post to X for the owner. You attach a PNG or MP4 made in Lumeo, write the main post and any replies, then post now or pick a time. A Cloudflare cron sends queued posts every 30 minutes. Nothing goes to X unless the owner puts it in the queue.

- Page: `https://lumeo.technology/x`. It isn't linked anywhere and isn't indexed. The page and every call behind it answer 404 unless the visitor is signed in (wallet sign-in on `/dashboard`) with a wallet listed in `COMMUNITY_ADMINS`, the same owner list that can hide community designs. Writes must also come from a page on lumeo.technology.
- Code: `src/app/x`, `src/components/x/XScheduler.tsx`, `src/app/api/x/*`, `src/server/x/*`, `src/lib/x-text.ts`, `src/lib/x-queue.ts`. Tables: `db/011_x_scheduler.sql`. The tables are also created on first use.
- Cron: the existing trigger in `cloudflare/cron.ts` (`*/30 * * * *`) now also calls `/api/x/tick`. The worker skips that call until `X_CLIENT_ID` is set.

## What the owner sets up

### 1. Create the X app

1. Open the X developer console (developer.x.com), create a Project and an App in it.
2. Under **User authentication settings**, turn on OAuth 2.0:
   - App type: **Web App, Automated App or Bot** (a confidential client, so it gets a client secret).
   - App permissions: **Read and write**.
   - Callback URI / Redirect URL: `https://lumeo.technology/api/x/callback`
   - Website URL: `https://lumeo.technology`
3. Save, then copy the **OAuth 2.0 Client ID** and **Client Secret**. Don't paste them into chat, files or commits. They only go into the Worker secrets in step 3.

Lumeo asks for these scopes: `tweet.read tweet.write users.read media.write offline.access`. `offline.access` gives a refresh token, so the connection doesn't expire after two hours. X's docs now call the media scope `media` and say `media.write` still works.

### 2. Pick the API plan

As read from X's docs on 2026-12-12 (`docs.x.com/x-api/getting-started/pricing`), the X API is **pay per use, with no subscription**. Lumeo's use costs, per request:

| What Lumeo calls | Price |
| --- | --- |
| Create a post (`POST /2/tweets`) | $0.015 |
| Create a post **that contains a URL** | $0.200 |
| Media upload | not listed on the pricing page; check the console |

House rule: the link goes in the first reply, so that reply is the $0.20 one. A day of 3 threads (main post + one reply with the link) costs about 3 × (0.015 + 0.20) = **$0.65**, or roughly $20 a month. Load credit in the developer console before the first post. X's console shows the live price, so check it there before relying on this table.

Rate limits (`docs.x.com/x-api/fundamentals/rate-limits`):

- `POST /2/tweets`: 100 per user per 15 minutes, 10,000 per app per 24 hours.
- Media upload initialize, append and finalize: 1,875 per user per 15 minutes each; status checks 1,000.
- Images up to 5 MB. Video up to 512 MB and 20 minutes (more with Premium). Lumeo keeps up to 48 MB per file, and its own videos are under 30 MB.
- A post is 280 characters unless the account has Premium. The composer counts the way X does (every link counts 23) and warns over 280 without blocking, in case the account has Premium.

### 3. Set the Worker secrets

From the repo folder, run each command and paste the value when wrangler asks. Nothing is echoed or saved in a file:

```powershell
npx wrangler secret put X_CLIENT_ID
```

```powershell
npx wrangler secret put X_CLIENT_SECRET
```

The token encryption key is 32 random bytes in base64. This generates one and pipes it straight into wrangler, so it never shows on screen:

```powershell
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | npx wrangler secret put X_TOKEN_KEY
```

Also needed: `DATABASE_URL` and `CRON_SECRET` (already set), and the var `COMMUNITY_ADMINS` with the owner's wallet address (comma separated if there is more than one). Without that var nobody can open the scheduler.

A secret takes effect without a redeploy. The scheduler code itself goes live with the next deploy, which happens only when the owner says so.

Changing `X_TOKEN_KEY` later makes the stored tokens unreadable. Connect X again after a change.

### 4. Connect

Sign in on `https://lumeo.technology/dashboard` with the owner wallet, open `https://lumeo.technology/x`, press **Connect X** and approve on X. You come back to the page as `@yourhandle`. **Disconnect** revokes both tokens at X and deletes them from Lumeo. If X refuses the revoke, they're still deleted here.

## How it works

**Compose.** The page holds a main post plus replies (up to 10 posts, 4 media each). It warns, without blocking, when the main post has a link or the CA, or when any post has a hashtag or an emoji. Files upload in 4 MB chunks to Neon and wait there until posting time. They're deleted after posting, on cancel, or after 3 days if nothing uses them.

**Schedule.** You type the time in WIB, and the page shows it in Eastern next to it. **Next window slot** suggests the first free hour in 20:00–23:00 WIB (8–11 AM Eastern in winter, 9 AM–12 PM in summer) that keeps the minimum gap from every other post. **Post now** queues the post and runs one tick right away.

**Posting.** Each cron tick posts at most one item:

1. It picks the oldest due item and holds it if the last post was less than the minimum gap ago (default 3 hours; the owner can change it on the page, 0–48 hours).
2. It claims the item in one database update (`queued` → `posting`, with a 10-minute lease), so two ticks never both post it.
3. It refreshes the access token if it ends within 5 minutes. X rotates the refresh token, and the new one is stored encrypted.
4. It uploads each media file with X's chunked upload (`/2/media/upload/initialize`, `/append`, `/finalize`). For video it checks processing status and, if X is still working, leaves the item `posting` and picks it up on a later tick.
5. It posts the main post, then each reply under the one before. Each X id is saved as soon as it lands, so a retry continues the thread and never repeats a post.

**Statuses.** `queued`, `posting`, `posted` (with links to each post), `failed` (with the reason), `canceled`. Rate limits (429), X server errors and network errors before a post goes out are retried after 5, 15, 45 and 135 minutes (or X's `retry-after`, if longer), five tries in all. Two kinds of failure are not retried automatically:

- When `POST /2/tweets` gets no answer or a 5xx, the post may already be up. Check the profile, then press **Retry**, which continues after the last saved post.
- When X refuses the request (4xx), for example a duplicate post or an expired sign-in, retrying would fail the same way. Fix the cause, then edit or retry.

Queued and failed items can be edited or canceled. Once part of a thread is on X, only its time can change.

**Idempotency.** Each compose gets a key in the browser. Sending the same compose twice (a double click, a retried request) files one item.

## Check it locally, with X mocked

```powershell
node scripts/x-local.mjs
```

This starts a fake X API on port 4599 and `next dev` on port 3109, with throwaway local values and everything in memory. It signs in a throwaway wallet as the owner and prints that session's cookie for curl. To use the page in a browser, sign in on `http://localhost:3109/dashboard` with your own wallet and start the script with `X_LOCAL_OWNER` set to that address. The fake X sign-in returns you as `@lumeotech`. Run a tick by hand:

```powershell
curl.exe -X POST -H "authorization: Bearer local-test-only" http://localhost:3109/api/x/tick
```

The posts the fake X received are at `http://localhost:4599/__tweets`. The unit tests (`tests/x-scheduler.test.ts`) use the same fake X and cover PKCE and state, token refresh, the queue state machine, idempotency, the character counter and the house-rule warnings.

## Limits worth knowing

- One X account: connecting again replaces the stored one.
- The cron runs every 30 minutes, so a scheduled post goes out up to 30 minutes after its time, and a video that X is still processing goes out at the next run. Pick times on the hour or half hour.
- On the Workers Free plan a request may make 50 outgoing calls. A 48 MB video uses about 30 of them, which fits, but the Free plan's CPU limit may be tight for large videos. Workers Paid removes both concerns.
