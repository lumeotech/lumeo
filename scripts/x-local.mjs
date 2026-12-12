// The X scheduler end to end on this machine, with X mocked: starts a fake X API (tests/helpers/x-mock.ts) on :4599
// and `next dev` on :3109 pointed at it, with throwaway local values (no database: everything lives in memory).
//   node scripts/x-local.mjs
// It signs in a throwaway wallet as the owner (COMMUNITY_ADMINS) and prints that session's cookie for curl. To use
// the page in a browser, sign in on http://localhost:3109/dashboard with your own wallet and start the script with
// X_LOCAL_OWNER=<that address>. The fake X sign-in sends you straight back as @lumeotech. Posts land in the fake X:
// GET http://localhost:4599/__tweets. One cron tick by hand:
//   curl -X POST -H "authorization: Bearer local-test-only" http://localhost:3109/api/x/tick
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { mockX } from "../tests/helpers/x-mock.ts";

const X_PORT = 4599, APP_PORT = 3109;
const APP = `http://localhost:${APP_PORT}`;
const x = mockX({ processingPolls: 2 });
const owner = privateKeyToAccount(generatePrivateKey());
// Matches SIGN_IN_STATEMENT in src/lib/account.ts.
const STATEMENT = "Sign in to Lumeo. This only proves you hold this wallet: no transaction, no approval, no token permission.";

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${X_PORT}`);
  if (url.pathname === "/i/oauth2/authorize") {
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.search = new URLSearchParams({ state: url.searchParams.get("state"), code: "good-code" }).toString();
    res.writeHead(302, { location: back.toString() }).end();
    return;
  }
  if (url.pathname === "/__tweets") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(x.tweets, null, 2));
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
  const body = url.pathname.endsWith("/append") ? await request.formData() : await request.text();
  const out = await x.fetch(url, { method: req.method, headers: req.headers, body: body || undefined });
  res.writeHead(out.status, Object.fromEntries(out.headers)).end(Buffer.from(await out.arrayBuffer()));
  console.log(`[fake X] ${req.method} ${url.pathname} → ${out.status}`);
}).listen(X_PORT, () => console.log(`[fake X] http://localhost:${X_PORT}`));

spawn("npx", ["next", "dev", "-p", String(APP_PORT)], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    DATABASE_URL: "",
    COMMUNITY_ADMINS: [owner.address, process.env.X_LOCAL_OWNER].filter(Boolean).join(","),
    CRON_SECRET: "local-test-only",
    X_CLIENT_ID: "mock-client",
    X_CLIENT_SECRET: "mock-secret",
    X_TOKEN_KEY: randomBytes(32).toString("base64"),
    X_API_BASE: `http://localhost:${X_PORT}`,
    X_AUTHORIZE_URL: `http://localhost:${X_PORT}/i/oauth2/authorize`,
    SITE_URL: APP,
  },
});

// Once the app answers, sign the throwaway owner in, as the dashboard's wallet button would.
const post = (path, body) => fetch(APP + path, { method: "POST", headers: { origin: APP, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
for (let i = 0; i < 120; i++) {
  try {
    const { nonce } = await (await post("/api/auth/nonce")).json();
    const now = Date.now();
    const message = createSiweMessage({ domain: `localhost:${APP_PORT}`, address: owner.address, statement: STATEMENT, uri: APP, version: "1", chainId: 1, nonce, issuedAt: new Date(now), expirationTime: new Date(now + 9 * 60_000) });
    const res = await post("/api/auth/verify", { message, signature: await owner.signMessage({ message }) });
    const cookie = res.headers.get("set-cookie")?.split(";")[0];
    if (!res.ok || !cookie) throw new Error(await res.text());
    console.log(`\n[x-local] owner ${owner.address} signed in. For curl:\n  -H "cookie: ${cookie}" -H "origin: ${APP}"\n`);
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 2000));
  }
}
