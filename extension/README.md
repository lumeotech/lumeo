# Lumeo Copycat radar for Chrome and Edge

A small browser extension. While you browse x.com, it pins a card under a project's bio, and under its posts, that says whether the account looks like a copy of someone else, and of whom.

It does not do its own detection. It asks the [Copycat radar](https://lumeo.technology/radar) for the newest launch on Robinhood Chain that lists the account you are viewing, and shows the radar's call in the radar's own words: Official, Borrowed logo, Copycat or Not confirmed, the one-line reason, and when it is a copy, both logos side by side with "Looks like $TICKER" or "Looks like @account". A link goes to the full radar row, and flagged launches also link to the Report page.

When the radar has no launch on record for the account, the card says "Not checked yet". It never guesses.

## What "looks like" means in v1

The radar compares logos and names: the launch's logo against earlier launches and against the profile pictures of Hub brands, and the launch's name against Hub brands. So "looks like" means a similar logo or name. It does not compare code or contracts. See "Follow-ups" below.

## Privacy

- The only thing sent to lumeo.technology is the X account name from the address of the page you are on, for example `lumeotech`. Nothing else: no page content, no other accounts, no cookies, no X login, no browsing history.
- No analytics, no tracking, no account with Lumeo, no X API key.
- The last ten results are kept in the browser's extension storage on your device so the toolbar popup can list them. "Clear list" in the popup removes them.
- The extension has one site permission, `https://lumeo.technology/*`, and runs on `x.com` and `twitter.com`.

## Load it unpacked (Chrome or Edge)

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Switch on Developer mode.
3. Choose Load unpacked and pick this `extension/` folder.
4. Open an account on x.com, for example a project's profile. The card appears under the bio.

The card needs the radar endpoints from `src/app/api/radar/widget/` to be live on lumeo.technology. Until they are deployed the extension shows nothing.

## Off switch

Click the toolbar icon and switch off "Show cards on x.com", or press "Turn off" on any card. Both set the same setting. Cards disappear right away.

## Pack it for a store

There is no build step. Zip the files the browser needs, with `manifest.json` at the top of the zip:

```powershell
tar -a -c -f lumeo-copycat-radar-0.1.0.zip -C extension manifest.json shared.js content.js background.js popup.html popup.css popup.js icons
```

This uses the `tar` that ships with Windows 10 and later. Avoid `Compress-Archive` in Windows PowerShell 5.1: it writes backslashes into the zip paths, which the stores reject. The README and `package.json` stay out of the zip. Then upload the zip in the Chrome Web Store developer dashboard (one-time registration fee) or the Edge Add-ons partner center, which takes the same file. Raise `version` in `manifest.json` for every upload. The privacy form asks about data use: the answer is the single handle above, used only to look up the radar, not stored, not sold, not tracked.

## How it works

| File | Job |
| --- | --- |
| `shared.js` | Reads the account out of an x.com address (`parseXUrl`), turns the radar's answer into what the card shows (`view`), and holds the colors. Used by all three parts below and by the tests. |
| `content.js` | Runs on x.com. Watches the address, asks the service worker, and draws the card in a shadow root so X's styles cannot touch it and ours cannot touch X. |
| `background.js` | The service worker. The only part that talks to lumeo.technology. Keeps each answer for 5 minutes, and inlines the logos as data addresses because X's page policy only allows images from a short list of hosts. |
| `popup.html`, `popup.css`, `popup.js` | The toolbar popup: the on and off switch, the last results, the privacy line. |

The API it uses, both public and read-only (`src/app/api/radar/widget/`):

- `GET /api/radar/widget?handle=<x account>` returns the card for the newest checked launch that lists that account, or `{ "found": false }`.
- `GET /api/radar/widget/logo?t=<launch contract>` returns that launch's logo: a resized PNG when the image proxy can make one, else the logo as the launch listed it (PNG, JPEG, GIF, WebP or AVIF up to 200 KB, never SVG). It only ever fetches the logo the launch itself listed.

The card's wording comes from `src/lib/radar-card.ts`, which repeats the reason lines of the `/radar` page. The tests in `tests/extension.test.ts` pin every call's wording, so the card and the page cannot drift apart unnoticed.

## Known limits

- X changes its markup often and has no stable ids on its elements. The card finds its place from the followers row on a profile and from the post's own link and text on a post page. If X changes that, the card is not shown, nothing breaks. Fix the two selectors in `anchorFor` in `content.js`.
- It covers the account's profile and the post page of one post. It does not add cards to timelines, to avoid a request for every account scrolling past.
- Only accounts that appear as the X link of a Pons launch on Robinhood Chain are known. Everything else says "Not checked yet".
- One launch is shown per account, the newest. An account that listed several launches shows the latest.

## Follow-ups for the owner

- "Which tech does this project look like": v1 answers with logo and name similarity only. A code or contract comparison would be a separate feature. It would need the contract's bytecode and verified source (from the chain explorer), a similarity measure over them (for example a hash of the function selectors and the normalized bytecode), and a table of known originals to compare against. A website comparison would need the site's scripts and structure. Neither is in the radar today.
- Show the other direction on a brand's own profile: "3 launches copy this account this week", from the radar's existing most-copied list.
- Make `src/app/radar/page.tsx` import the reason and original helpers from `src/lib/radar-card.ts` so there is one copy of the wording.
