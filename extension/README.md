# Lumeo Copycat radar for Chrome and Edge

A small browser extension that says whether a project looks like a copy of someone else, and of whom. On x.com it pins a card under a project's bio and under its posts. On the trading terminals that list Robinhood Chain tokens (GMGN, Dexscreener, Pons) it shows the same card in the corner of a token's page.

It does not do its own detection. It asks the [Copycat radar](https://lumeo.technology/radar) for the newest launch on Robinhood Chain that lists the account you are viewing, and shows the radar's call in the radar's own words: Official, Borrowed logo, Copycat or Not confirmed, the one-line reason, and when it is a copy, both logos side by side with "Looks like $TICKER" or "Looks like @account". The headline reads "Copy of $TICKER" for a copy. A link goes to the case file on the radar, and flagged launches also link to the Report page. The card has no prices, no charts and no trade buttons, and ends with "A call is not proof or advice. Check before acting."

When the radar has no launch on record for the account, the card says "Not checked yet". It never guesses.

## Where it shows up

| Site | Page | How the token is found | Supported |
| --- | --- | --- | --- |
| x.com, twitter.com | profile, post | the account in the address | yes |
| gmgn.ai | `/robinhood/token/<contract>` | the contract is in the address | yes |
| ponsfamily.com | `/launchpad/<contract>` | the contract is in the address | yes |
| dexscreener.com | `/robinhood/<pool>` | the address names the pool, so the contract is read from the page's own explorer and swap links, and only when the page shows this pool's explorer link | yes |
| dextools.io | `/app/robinhood/pair-explorer/<pool>` | lists Robinhood Chain, but the page shows the pool and no contract (checked in the page's links and text) | no |
| birdeye.so | `/token/<contract>?chain=robinhood` | answers 404 for a Robinhood Chain token | no |
| axiom.trade | | the site is behind a bot check that stopped the browser used here, and no official page says it lists Robinhood Chain | not checked, not built |

Checked read-only on 2026-12-19. A site is added only after its page is seen to list these tokens and to show the contract.

On a terminal the card is a small floating card in the bottom left corner, not part of the site's layout: those pages are dense and their markup changes often, and the extension must not touch a trading screen. "Hide" drops it for that token, "Turn off" for good.

## What "looks like" means in v1

The radar compares logos and names: the launch's logo against earlier launches and against the profile pictures of Hub brands, and the launch's name against Hub brands. So "looks like" means a similar logo or name. It does not compare code or contracts. See "Follow-ups" below.

## Privacy

- The only thing sent to lumeo.technology is the X account name from the address of the page you are on (for example `lumeotech`), or on a token page the token's contract address. Nothing else: no page content, no wallet, no session, no cookies, no X login, no browsing history. It never injects anything into a trading screen, never reads your wallet or its balances, and has no buy or sell button.
- One request per page, answered from a 5 minute cache after that. No polling.
- No analytics, no tracking, no account with Lumeo, no X API key.
- The last ten results are kept in the browser's extension storage on your device so the toolbar popup can list them. "Clear list" in the popup removes them.
- The extension has one site permission, `https://lumeo.technology/*`, and runs only on `x.com`, `twitter.com`, `gmgn.ai`, `dexscreener.com` and `ponsfamily.com`.

## Load it unpacked (Chrome or Edge)

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Switch on Developer mode.
3. Choose Load unpacked and pick this `extension/` folder.
4. Open an account on x.com, for example a project's profile. The card appears under the bio.

The card needs the radar endpoints from `src/app/api/radar/widget/` to be live on lumeo.technology. Until they are deployed the extension shows nothing.

## Off switch

Click the toolbar icon and switch off "Show cards on x.com and token pages", or press "Turn off" on any card. Both set the same setting. Cards disappear right away.

## Pack it for a store

There is no build step. Zip the files the browser needs, with `manifest.json` at the top of the zip:

```powershell
tar -a -c -f lumeo-copycat-radar-0.2.0.zip -C extension manifest.json shared.js card.js content.js terminals.js background.js popup.html popup.css popup.js icons
```

This uses the `tar` that ships with Windows 10 and later. Avoid `Compress-Archive` in Windows PowerShell 5.1: it writes backslashes into the zip paths, which the stores reject. The README and `package.json` stay out of the zip. Then upload the zip in the Chrome Web Store developer dashboard (one-time registration fee) or the Edge Add-ons partner center, which takes the same file. Raise `version` in `manifest.json` for every upload. The privacy form asks about data use: the answer is the single handle above, used only to look up the radar, not stored, not sold, not tracked.

## How it works

| File | Job |
| --- | --- |
| `shared.js` | Reads the account out of an x.com address (`parseXUrl`) and the token out of a terminal address (`parseTerminalUrl`, `tokenFromLinks`), turns the radar's answer into what the card shows (`view`, `tokenView`), and holds the colors. Used by every part below and by the tests. |
| `card.js` | Draws the card, the same on every site, in a shadow root so the page's styles cannot touch it and ours cannot touch the page. |
| `content.js` | Runs on x.com. Watches the address, asks the service worker, and places the card under the bio or the post text. |
| `terminals.js` | Runs on GMGN, Dexscreener and Pons. Reads the contract, asks the service worker once, and shows the card in the corner. |
| `background.js` | The service worker. The only part that talks to lumeo.technology. Keeps each answer for 5 minutes, and inlines the logos as data addresses because X's page policy only allows images from a short list of hosts. |
| `popup.html`, `popup.css`, `popup.js` | The toolbar popup: the on and off switch, the last results, the privacy line. |

The API it uses, all public and read-only. For tokens it is `GET /api/radar/check?token=<contract>` (see `/docs#radar-api`); for X accounts (`src/app/api/radar/widget/`):

- `GET /api/radar/widget?handle=<x account>` returns the card for the newest checked launch that lists that account, or `{ "found": false }`.
- `GET /api/radar/widget/logo?t=<launch contract>` returns that launch's logo: a resized PNG when the image proxy can make one, else the logo as the launch listed it (PNG, JPEG, GIF, WebP or AVIF up to 200 KB, never SVG). It only ever fetches the logo the launch itself listed.

The card's wording comes from `src/lib/radar-card.ts`, which repeats the reason lines of the `/radar` page. The tests in `tests/extension.test.ts` pin every call's wording, so the card and the page cannot drift apart unnoticed.

## Known limits

- X changes its markup often and has no stable ids on its elements. The card finds its place from the followers row on a profile and from the post's own link and text on a post page. If X changes that, the card is not shown, nothing breaks. Fix the two selectors in `anchorFor` in `content.js`.
- It covers the account's profile and the post page of one post. It does not add cards to timelines, to avoid a request for every account scrolling past.
- Only accounts that appear as the X link of a Pons launch on Robinhood Chain are known. Everything else says "Not checked yet". A contract the radar has no record of says "Not on the radar", which includes every token that is not a Pons launch.
- A launch gets one check, a few minutes after it is seen, and the call is not updated. A very new launch shows "Not on the radar" or "Not checked yet" at first.
- An account's card is the newest launch that lists it. When a copy lists the original's account, the original's own profile shows the copy's call. Fix on the radar side (the widget lookup), not in the extension.
- The terminals can change their markup or addresses at any time; then the card is not shown and nothing breaks. Dexscreener and Axiom also run bot checks that can stop automated browsers, which does not affect a normal browser.
- One launch is shown per account, the newest. An account that listed several launches shows the latest.

## Follow-ups for the owner

- "Which tech does this project look like": v1 answers with logo and name similarity only. A code or contract comparison would be a separate feature. It would need the contract's bytecode and verified source (from the chain explorer), a similarity measure over them (for example a hash of the function selectors and the normalized bytecode), and a table of known originals to compare against. A website comparison would need the site's scripts and structure. Neither is in the radar today.
- Show the other direction on a brand's own profile: "3 launches copy this account this week", from the radar's existing most-copied list.
- Make `src/app/radar/page.tsx` import the reason and original helpers from `src/lib/radar-card.ts` so there is one copy of the wording.
