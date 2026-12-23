import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { LuChevronRight } from "react-icons/lu";
import { SiteFooter } from "@/components/Chrome";
import DocsHeader from "@/components/docs/DocsHeader";
import { CodeBlock, DocsSidebar, DocsToc, type DocNavGroup } from "@/components/docs/DocsParts";
import { IconChip } from "@/components/IconChip";
import { Badge } from "@/components/ui/badge";
import { DOC_ICONS } from "@/lib/doc-icons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Lumeo docs",
  description: "Technical docs for Lumeo: brand kit, generation pipeline, brand checks, formats, the API and the MCP server.",
};

const GROUPS: DocNavGroup[] = [
  { title: "Introduction", items: [{ id: "overview", label: "Overview" }, { id: "architecture", label: "Architecture" }] },
  { title: "Product", items: [{ id: "brand-kit", label: "Brand kit" }, { id: "pipeline", label: "Generation pipeline" }, { id: "brand-lock", label: "Brand lock checks" }, { id: "formats", label: "Formats" }, { id: "studio", label: "Studio" }] },
  { title: "Platform", items: [{ id: "api", label: "API" }, { id: "radar-api", label: "Radar API" }, { id: "mcp", label: "AI assistants (MCP)" }, { id: "data", label: "Data and privacy" }] },
  { title: "Project", items: [{ id: "status", label: "Status" }] },
];

type State = "Preview" | "In development" | "Planned";

function StateBadge({ state }: { state: State }) {
  const tone = state === "Preview" ? "bg-emerald-400/15 text-emerald-300" : state === "In development" ? "bg-amber-400/15 text-amber-300" : "bg-white/[0.06] text-foreground/75";
  return <Badge variant="secondary" className={`font-mono text-[10px] font-normal tracking-wider uppercase ${tone}`}>{state}</Badge>;
}

function Section({ id, title, state, children }: { id: string; title: string; state?: State; children: ReactNode }) {
  const Icon = DOC_ICONS[id];
  return (
    <section id={id} className="scroll-mt-24 space-y-4 border-b border-white/10 pb-12 last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">
          <a href={`#${id}`} className="group inline-flex items-center gap-3">
            {Icon && <IconChip icon={Icon} size="sm" />}
            <span className="link-sweep">{title}</span>
            <span aria-hidden="true" className="font-mono text-xl text-white/0 transition-colors group-hover:text-white/30">#</span>
          </a>
        </h2>
        {state && <StateBadge state={state} />}
      </div>
      <div className="space-y-4 text-[15.5px] leading-7 text-foreground/70 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-hidden rounded-xl shadow-sm ring-1 ring-white/10">
      <Table className="text-[14.5px]">
        <TableHeader className="bg-white/[0.04]">
          <TableRow className="border-white/10 hover:bg-transparent">
            {head.map((h) => <TableHead key={h} className="font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} className="border-white/10">
              {r.map((c, j) => <TableCell key={j} className="align-top whitespace-normal text-foreground/75 first:font-medium first:text-foreground">{c}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const json = (v: unknown) => JSON.stringify(v, null, 2);

/** The terminal examples in the API section: one request that saves the best passing layout as post.svg. */
const TX_EXAMPLE = `curl -s https://lumeo.technology/api/v1/layouts \\
  -H "content-type: application/json" \\
  -H "accept: image/svg+xml" \\
  -d '{"tx":"0x<transaction hash>","format":"square","kit":"midnight"}' \\
  -o event.svg`;
const TRY_BODY = JSON.stringify({ text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"], style: "mesh" });
const CURL_EXAMPLE = `curl https://lumeo.technology/api/v1/layouts \\
  -H "content-type: application/json" \\
  -H "accept: image/svg+xml" \\
  -d '${TRY_BODY}' \\
  -o post.svg`;
const POWERSHELL_EXAMPLE = `Invoke-WebRequest https://lumeo.technology/api/v1/layouts \`
  -Method Post -ContentType "application/json" \`
  -Headers @{ accept = "image/svg+xml" } \`
  -Body '${TRY_BODY}' \`
  -OutFile post.svg`;

/** The AI assistants section: the connector URL and one config for MCP clients that take a JSON file. */
const RADAR_CURL = `curl "https://lumeo.technology/api/radar/check?token=0x0000000000000000000000000000000000000001"

# Several at once (up to 20), and the newest copycats and borrowed logos
curl "https://lumeo.technology/api/radar/check?tokens=0x…,0x…"
curl "https://lumeo.technology/api/radar/feed?calls=copycat,lifted&since=now"`;
const RADAR_TS = `type Result = { status: "checked" | "pending" | "unknown"; call: "official" | "lifted" | "copycat" | "unconfirmed" | null; reason: string };

// True when the launch should not go through on its own.
async function needsReview(token: string): Promise<boolean> {
  const res = await fetch(\`https://lumeo.technology/api/radar/check?token=\${token}\`);
  if (!res.ok) return true; // no answer is not an all clear
  const { results } = (await res.json()) as { results: Result[] };
  const r = results[0];
  return r.status !== "checked" || r.call === "copycat" || r.call === "lifted";
}`;
const RADAR_ANSWER = json({
  results: [{
    token: "0x…", status: "checked", call: "copycat", label: "Copycat", reason: "Same logo as $PFR7",
    original: { kind: "launch", token: "0x…", name: "PonsFam R7", ticker: "PFR7", x: null, site: null },
    launchedAt: "2026-12-17T19:35:01.000Z", checkedAt: "2026-12-17T19:35:19.480Z", ageSeconds: 5400, radarUrl: "https://lumeo.technology/radar?t=0x…",
  }],
  note: "A call is not proof or advice. Treat pending and unknown as not known yet.",
});
const MCP_URL = "https://lumeo.technology/api/mcp";
const MCP_CONFIG = json({ mcpServers: { lumeo: { type: "http", url: MCP_URL } } });
const MCP_CLAUDE_CODE = `claude mcp add --transport http lumeo ${MCP_URL}`;

const KIT_EXAMPLE = {
  version: 3,
  name: "Sample Project",
  logo: { primary: "logo.svg", mono: "logo-mono.svg" },
  colors: [{ role: "ground", value: "#3A1D5C" }, { role: "accent", value: "#F2C4E0" }, { role: "text", value: "#FFE9C7" }],
  type: { display: { family: "Bricolage Grotesque", weights: [700] }, text: { family: "Instrument Sans", weights: [400, 600] } },
  rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
};


export default function Docs() {
  const toc = GROUPS.flatMap((g) => g.items);
  return (
    <div className="min-h-screen bg-background">
      <DocsHeader groups={GROUPS} />
      <div className="mx-auto grid max-w-[1400px] gap-10 px-4 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_200px]">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] overflow-y-auto py-8 lg:block">
          <DocsSidebar groups={GROUPS} />
        </aside>

        <main className="min-w-0 py-8 lg:py-10">
          <div className="mx-auto max-w-3xl space-y-12">
            <header className="space-y-4">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-muted-foreground">
                <Link href="/" className="hover:text-foreground">Lumeo</Link>
                <LuChevronRight className="size-3.5" />
                <span className="text-foreground">Docs</span>
              </nav>
              <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Technical docs</h1>
              <p className="text-lg text-muted-foreground">How Lumeo turns a saved brand kit and one sentence into visuals that stay on-brand.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <StateBadge state="Preview" /><StateBadge state="In development" /><StateBadge state="Planned" />
                <span className="text-xs leading-6 text-muted-foreground">Each section carries its current state.</span>
              </div>
            </header>

            <Section id="overview" title="Overview">
              <p>Lumeo generates marketing visuals from a saved brand kit. The kit holds the logo, colors and type. Every output is composed from that kit, so a banner made today matches a post image made next month.</p>
              <p>Each section is marked with its current state. <strong>Preview</strong> is open on the site today and can still change. <strong>In development</strong> is being built or is open to the team only. <strong>Planned</strong> is not built yet.</p>
            </Section>

            <Section id="architecture" title="Architecture" state="Preview">
              <p>Five parts, each with one job.</p>
              <DataTable head={["Part", "What it does"]} rows={[
                ["Studio", "The web app. Edits the kit, takes the announcement text, shows results, handles downloads."],
                ["Kit library", "Keeps your kits in your browser. Sign in with a wallet and they are saved to your account too, so they follow you to another device."],
                ["Layout engine", "Places logo, text and color blocks for the chosen format. Deterministic: same input, same layout."],
                ["Backgrounds", "Drawn in the browser from the kit's colors. Studio can also render a scene on a GPU node: three free a day, with no account."],
                ["Brand check", "Runs six checks on every layout. A layout that fails one can't be downloaded."],
              ]} />
            </Section>

            <Section id="brand-kit" title="Brand kit" state="Preview">
              <p>A kit is a small JSON document with your logo in it. Colors are stored as exact values. This is its shape, simplified:</p>
              <CodeBlock label="kit.json" code={json(KIT_EXAMPLE)} />
              <ul>
                <li><strong>logo</strong>: SVG preferred. A PNG works too; use one of at least 1024 px on its short side, or the studio warns that exports may look soft.</li>
                <li><strong>colors</strong>: up to four, each with a role. Roles decide where a color may be used.</li>
                <li><strong>type</strong>: a headline face and a body face, each one of Lumeo's three typefaces.</li>
                <li><strong>rules</strong>: clear space around the logo, the minimum contrast for text, and your own rules if you set any: words you never use, a line or a handle every post carries, and the logo's smallest size. Your own rules run as a seventh check.</li>
              </ul>
            </Section>

            <Section id="pipeline" title="Generation pipeline" state="Preview">
              <p>One request moves through six steps.</p>
              <ol>
                <li><strong>Parse.</strong> The announcement text is split into a headline, supporting line and any figures. Figures are kept exactly as typed.</li>
                <li><strong>Plan.</strong> The layout engine proposes several compositions for the chosen format and its safe area.</li>
                <li><strong>Background.</strong> Each composition gets a background in the kit's colors, drawn in the browser. GPU scene renders one on a GPU node instead: waves, peaks, canyons, stairs, agate or dunes, picked to suit the sentence. The node makes it in black and white, and a shader in the browser sets it in the kit&apos;s exact colors. In a video, light moves across it.</li>
                <li><strong>Compose.</strong> Logo and text are drawn on top as vectors from the kit. The model never draws them.</li>
                <li><strong>Check.</strong> The six brand checks run on every layout.</li>
                <li><strong>Deliver.</strong> Passing layouts can be downloaded as PNG, JPG or a short MP4.</li>
              </ol>
            </Section>

            <Section id="brand-lock" title="Brand lock checks" state="Preview">
              <p>Logo and text are placed from your kit, not generated, so most drift can't happen. Six checks catch what is left.</p>
              <DataTable head={["Check", "Rule", "On failure"]} rows={[
                ["Logo integrity", "The logo is your own file, placed whole at its own proportions. Never generated, stretched or recolored, and never lost on a background of nearly the same color.", "Result is discarded"],
                ["Clear space", "Nothing enters the clear-space zone set in the kit.", "Layout is re-planned"],
                ["Color accuracy", "Flat brand areas match kit values exactly.", "Result is discarded"],
                ["Text contrast", "Text meets the kit's minimum contrast against what is behind it.", "A scrim is added or the result is discarded"],
                ["Safe area", "Headline and logo sit inside the format's safe area.", "Layout is re-planned"],
                ["Text limits", "The headline fits the format's length limit.", "Result is discarded"],
              ]} />
            </Section>

            <Section id="formats" title="Formats" state="Preview">
              <p>Each format carries a size or ratio, a safe area and text limits. Third-party sites change their requirements, so sizes and safe areas are updated when they do.</p>
              <DataTable head={["Format", "Size or ratio", "Typical use"]} rows={[
                ["X banner", "1500 × 500", "Profile header"],
                ["Post image", "16:9", "Announcements in the feed"],
                ["Square post", "1:1", "Square crops and quote cards"],
                ["Story", "9:16 (1080 × 1920)", "Full-screen vertical stories; top and bottom kept clear"],
                ["Link preview", "1200 × 630", "The image shown when a link is shared"],
                ["LinkedIn banner", "1584 × 396", "Company page header; lower left kept clear"],
                ["LinkedIn post", "1200 × 627", "A single-image post in the LinkedIn feed"],
                ["Instagram portrait", "4:5 (1080 × 1350)", "The tallest feed post; text kept inside the 3:4 grid view"],
                ["Farcaster embed", "3:2 (1200 × 800)", "Mini app and frame embeds"],
                ["Discord banner", "960 × 540", "Server banner; top kept clear of the server name"],
                ["Telegram post", "1280 × 720", "A photo post in a channel, at the size Telegram keeps"],
                ["Page header", "3:1", "Profiles, listing pages and newsletters"],
                ["Logo mark", "1:1", "Avatars and app icons"],
              ]} />
            </Section>

            <Section id="studio" title="Studio" state="Preview">
              <p>The studio runs in the browser, with no account needed. Backgrounds are drawn from your palette, or rendered on a GPU node with GPU scene: three free a day for everyone, while the day's shared renders last. A verified render has a public receipt. When no node answers in time, Workers AI renders it and the picture is labelled that way, with no GPU-node receipt.</p>
              <DataTable head={["Feature", "What it does"]} rows={[
                ["Brand kits", "Up to 40 kits, saved in the browser. Each holds a logo, three or four colors and two typefaces. A kit can be exported as a file and imported on another device."],
                ["Content calendar", "In Design, plan a week: a start date and seven days, each with its own words and format. One click lays out a frame per day, checked like any other, tagged with its date (copies made in other formats keep it). Studio's Batch hands its lines over with Plan as a week in Design. The week exports as one ZIP: a folder per day with its PNGs, and week.csv listing what goes out when."],
                ["One visual, several languages", "In Design, select a frame and pick up to eight of 14 languages: English, Indonesian, Spanish, Portuguese, French, German, Turkish, Vietnamese, Japanese, Korean, Chinese (Simplified), Hindi, Thai and Arabic. Translate with AI or type the words; a translation that changes, drops or adds a figure, runs past the format's headline limit, or is not written in the language's own script, is not used. Each language becomes a copy of the frame under it with the six checks run: words that run longer step down in size to keep the layout (never below the readable minimum), and each language shows whether it fits as it is, fits smaller, or what to shorten. Text read from the chain (a figure, the proof line) is never translated."],
                ["Other scripts", "Japanese, Korean, Chinese, Hindi, Thai and Arabic are drawn with a matching Noto typeface next to the kit's own, which still draws the Latin letters and the figures; each Noto face loads only when a visual uses that script. Chinese, Japanese and Thai lines break between words even without spaces, never before a closing mark. Arabic reads right to left: the words sit flush right, on screen, in the PNG and in the SVG."],
                ["Every language at once", "Studio has the same Languages section next to the post: pick languages, translate or type, and every language is laid out in the post's layout with the same checks. Download every language as one ZIP, from Studio or from Design's Languages panel (the original frame and its latest copy per language)."],
                ["Cards in other languages", "Countdown, Partnership, Recap and Milestone cards have the Languages section too. Only the words change: the kind of card, its title, the line under it, the labels and the footer. Figures, dates, times, tickers and project names must come back exactly as typed, or the translation is not used; anything written in capitals counts as a ticker and stays as it is. The Self-reported badge has fixed wording in each of the 14 languages, so it is always on a card with typed figures. Pick a language to put that card on the stage and download it, or take the original and every passing language as one ZIP. A language whose words do not fit is left out, with the reason. An Arabic card is mirrored: logo and words on the right."],
                ["Chart from the chain", "In Design, paste a token contract on Robinhood Chain (or try WETH), pick a figure (transfers, volume or active addresses) and a window (the last 15 minutes or hour). Your browser reads every transfer of the token in those blocks from the chain's public endpoint and counts them exactly. Add it as a frame: the total as the headline, one bar per block range, the time window, the block range and a QR. The QR opens /chart, which reads the same blocks again in the visitor's browser and lists every bar's exact value."],
                ["Install as an app", "Lumeo installs from the browser as a desktop app with its own window and Dock or taskbar icon, with shortcuts to Studio, Design and Check. In Chrome or Edge use Install in the menu bar; in Safari on a Mac use File, Add to Dock; on iPhone or iPad use Share, Add to Home Screen. It is the same site: it updates itself with every release, keeps your kits and designs in the browser as before, and only the app's own files are kept for speed. Lumeo still needs a connection to lay out and check visuals; without one the app says so."],
                ["Official Hub", "At /hub, publish your project's official brand page at lumeo.technology/b/<name>: the kit with logo files to download, posts whose figure was checked against their Robinhood Chain transaction, a Verified by Lumeo badge that links to the Hub, and your official links. Only whoever controls your domain can publish it: /hub makes an owner key in your browser and your domain publishes its fingerprint as a DNS TXT record or a meta tag. Edits need the key (the server keeps only its fingerprint); lost it? Publish a new record and verify again."],
                ["Build record", "A Hub shows what the project shipped, read from public sources: releases and commits of the GitHub repos you link, and contracts your deployer creates on Robinhood Chain (the deployer is named in your domain's owner record). Each entry links to its source, and each has a page with a post in your kit, its caption, and PNG with its render receipt. Sources are read again at most every 15 minutes."],
                ["Autopilot", "With Autopilot on, every new release or contract becomes a draft in your Hub's Drafts tab: a visual in your kit and a caption whose figures all come from the source, with its link. Copy the caption, open it in Design, export it, or delete it. Lumeo never posts for you. When a draft's background was rendered on GPU nodes, its page says so with the output's SHA-256."],
                ["Community remix", "A Hub's owner can let the community make posts and memes with the Hub's locked kit, right on the Hub page: words, a format, a credit, optionally an image or a transaction (then the words must carry its exact figure). Every post passes the six checks in that kit, carries no links or addresses, and waits for the owner's approval in /hub; approved posts show under From the community with their credit. Sends are limited per address and per Hub."],
                ["On brand, with proof", "Every Hub opens with two counts over the posts it shows (its checked posts and approved community posts). Posts on brand: each post is laid out in the Hub's current kit, the way the page draws it, and Design's six checks run on it; the card names the check that fails most and shows the last 30 days. Posts with proof: posts whose figure was checked against their Robinhood Chain transaction, each linked to its /p page; Lumeo's example burn never counts. An empty Hub shows no number. Share the card as a 16:9 PNG or an SVG, or embed it as HTML that links to the Hub and loads nothing from Lumeo."],
                ["Card types", "In the Card menu at the top of Studio, and in Design's Cards panel: Announcement (one sentence, as before) or a card built around a figure. Cards are planned by the same engine in your kit (a 16:9 or square card, a 9:16 story, and a big-number poster), on a panel of the kit's background, and pass the same six checks; gain and loss figures use a green or red tuned to pass the kit's contrast. Export as PNG with a receipt, or open in Design where every figure, chart and the QR is a layer."],
                ["PnL card", "Paste your buy and sell transactions on Robinhood Chain (2 to 4; the wallet is the one that sent them). Your browser reads them from the chain and works out the realized PnL: net after fees, gas subtracted when you paid in ETH, the average cost of what was bought for partial sells; a sell with no buy before it is refused. USD comes from USDG, or from the ETH price of the WETH/USDG pool at the sell's block. The card shows the signed return in green or red, the PnL, entry and exit, the price between the trades from the pool itself, the date, the wallet only if you choose (shortened), \"Not financial advice\" and a QR to /p/pnl/…, which reads the same trades again in the visitor's browser. Typed numbers work too: that card carries a \"Self-reported\" badge and no QR. Nothing is sent to Lumeo's server or stored. Searching a wallet's whole history needs an indexer, so the card starts from the transactions."],
                ["Check a PnL", "Drop a PnL screenshot on /check. A Lumeo PnL card is checked against the trades its QR names; for a screenshot from another app, give the wallet and the token contract and pick how far back to read (1, 6 or 24 hours), and your browser reads that wallet's buys and sells of the token from Robinhood Chain. The figures on the image (the return, the PnL, the dollars) are read with OCR in your browser and compared: it matches the chain, it doesn't (which figure, and by how much), or it can't be verified, with the reason: older buys outside the window, tokens sent in or out, nothing sold yet, or figures too unclear. Lumeo says it doesn't match only when the chain clearly says otherwise. Trades on an exchange are not on a chain and can't be checked. A PnL card can also show whether the wallet still holds the token, and its proof page reads that again."],
                ["Data cards", "Stats: a token's volume, transfers or active addresses over the last 15 minutes or hour, counted exactly from its Transfer logs in your browser, with one bar per block range, the change of the second half against the first, and a QR to /chart, which reads the same blocks again. Leaderboard: the five wallets that received the most of a token in that window, shortened; burn addresses, the token itself and any address with contract code (pools, routers) are left out, and the QR opens /p/top, which ranks the same blocks again. Milestone (a big number and its change against last week) and Recap (two to four tiles) take your own numbers and carry a \"Self-reported\" badge, with no QR; holder counts need an indexer, so they are not read from the chain. Countdown shows the days left to a date and time in UTC, counted from the day you make it, with up to three speakers (name, role, and a photo or initials)."],
                ["Card styles", "Partnership puts the partner's logo after yours with a ×, and your logo keeps its clear space. Every card has a Style section: a glass or solid panel (glass lets the background show through, and text contrast is checked against the worst spot under it), grain (a fine noise in your text color), a ticker tape of the card's own words, a badge (Live, New, AMA…), and a 3D logo made in your browser from your own logo file, extruded in your accent color, for cards without a chart. Cards use the same backgrounds as posts, and the ready-made kits open on their own material. All of them use only your kit's colors, and every card still passes the six checks before you can download it."],
                ["Use cases", "/use-cases shows the posts crypto projects make most often and the card types, each one real output of the layout engine with the sample kit. Make this opens Studio with the example's words, format and picture (/studio?text=…&format=…&seed=…, or /studio?card=… for a card); switch to your own kit and export."],
                ["Verified by Lumeo badge", "On every proof page (/p/<tx>), a small badge for your own website with a snippet to copy: it opens that proof page, where a visitor checks the figure on your visual against the chain. Dark or light; HTML that draws the badge itself (no script, nothing loads from Lumeo, so your visitors are not tracked), an image link for site builders that strip inline SVG, or Markdown for READMEs. The badge says who checked and where, never a token or an amount."],
                ["Preview on X", "Before you export, see the visual as X shows it, in the dark or the light theme: a post, a link card or your profile header, at X's own size. The preview shows what the timeline crops (a story shows its middle 3:4, a very wide image its middle 2:1) and what X draws over the image (the ALT label, the link domain, the profile photo), and names any text, logo or proof QR that ends up cut off or covered. \"Whole image\" dims the part the feed cuts. In the Studio as a switch above the post and in Design in the Export tab (with a larger view for demos). An estimate: X does not publish its crop rules."],
                ["Post text and alt text", "Next to every visual that passes the six checks (Studio, Design, Try): an alt text built from the words on the image, ready to copy, and, when AI is set up, three captions for X from the AI art director in one call. Every figure in a caption must be a figure printed on the visual, character for character; the server drops any option that rounds, changes or adds a number, and replaces an alt text that does with the plain one."],
                ["Brand audit", "At /audit, drop up to 10 posts you already published. Each is scored against a kit with the six checks, measured on its pixels: the kit logo found by its shape, text in its clear space, the share in kit colors (or blends of two), the contrast of every line the OCR reads, the X format it matches and its safe area, and the amount and size of text. Every failed check gives its reason; the overall score and how many posts are on brand sit on top. \"Fix it in /design\" remakes a post with the kit from its own words, in its format, at 6/6. Everything runs in the browser; the images are never uploaded. An audit is an estimate: a recolored or very small logo can be missed."],
                ["Kit from your link", "Paste your website, X handle, GitHub repo or token contract address on the home page, in Studio's first-run guide or under the logo upload, and Lumeo builds a kit in a few seconds. From a website: logo choices (the header SVG or an image named logo, the app icon, manifest icons, the share image, the favicon), colors marked exact when the HTML or CSS states them (theme-color, the manifest, custom properties, body, button and link rules) or sampled when they come from the logo's pixels, the fonts (Google Fonts links, @font-face and font-family) mapped to the closest of Lumeo's three faces, and the name, description and headings as a tone hint. From X, without signing in: the name, bio, profile picture and header image, with colors sampled from those pictures. From a public GitHub repo: the look of the website it names (or the account's picture when it names none), and its newest pushes as posts to pick from. From a contract address on any chain DEX Screener lists (Robinhood Chain, Base, BNB Chain, Solana and more): the token's picture from its listing, then the website or X account the listing gives, read as above. A review shows the logos, the four color roles with a contrast check, the faces and the first posts drawn in the kit, one of them moving; save it and it joins the library. The server reads only public http(s) addresses (private, loopback and metadata addresses are refused, after every redirect too), follows at most 3 redirects, caps size and time, sends no cookies and stores nothing. Pages that only draw themselves with JavaScript give little to read: upload the logo then."],
                ["Write in Design", "The left side of /design has six panels: Write, Kit, Templates, Cards, Languages and Layers. In Write, type one sentence and see it in every layout that has room for it, drawn in your kit. Pick one and the selected frame changes in place, keeping its name, size, place and background; choose New frame to add one next to it. A frame you edited by hand never changes while you type. Write also holds the AI art director, a figure from a Robinhood Chain transaction, the Agent that watches a token while the page is open, and Several at once: up to 12 sentences, one per line, each laid out as its own frame. Checks, on the right, shows what each brand check measured, and the strip under the canvas shows every frame with its mark."],
                ["Dashboard", "At /dashboard: every design you made in this browser, with its picture, size, last edit and how many of its checks pass (its weakest frame counts). Write one sentence and open a layout you like, or press New design and pick a format; each one is a design of its own at /design?d=…. Rename, duplicate, delete (with Undo) or find one by name. Posts, cards, drafts and templates you open in Design from other pages start a new design too. If the same design is open in two tabs, the second one does not save over the first: it asks which version to keep. Designs stay in this browser; save one as a .lumeo file, or all of them as one file, to move them to another device. Brand kits, your templates and your Hub are in the same sidebar, and signing in with a wallet keeps those on every device."],
                ["Kit library", "One kit per client, switched in one click in the Studio and in Design: every kit is a card with its logo, colors and a badge for how many of the five X formats a typical post passes all six checks in, with the reason when one fails. Export the whole library as one file and import it on another device or hand it to a teammate (kit, library and .lumeo design files all import; identical kits are skipped). Without an account the library stays in the browser; signed in, it is also saved to your account."],
                ["Contrast check", "The kit shows the contrast between its text and background colors and warns below the minimum."],
                ["Poster", "The first layout Studio shows for a sentence: your logo on a large coin beside the words, with the same six checks. The ready-made kits come with a picture of their own material, drawn from that kit's logo and colors; every other kit gets a flat pattern in its accent color. New variation changes the picture. A post with a proof line or QR uses the other layouts."],
                ["Scene", "The picture a poster stands on, drawn by code in your kit's colors: silk, twist, glass or orbit. New variation shows another, and each push from GitHub gets the next one. Or pick one under Scene and it is the brand's own: every post, size and video stands on it, and New variation stays in that look. It is kept with the kit and in the kit file."],
                ["Scene on your website", "Once a kit has its own scene, Copy the code gives you one block of HTML. Pasted around a section of your site, the scene moves behind it, under your own words and buttons. It loads one small script from lumeo.technology, sets no cookie, stops when it is off screen, and stands still for visitors who ask for less motion or whose computer is slow."],
                ["Community page", "Under Scene, Copy the link gives you one page to share with your community. Members add their own picture and the scene goes around it, or behind them when the picture has a plain background. The same page has the scene as a wallpaper, 3840 by 2160 for a desktop and 1290 by 2796 for a phone. Pictures stay in their browser. The link carries your kit's name, colors and scene, and not your logo."],
                ["Numbers beside your scene", "PnL, recap, milestone, stats, leaderboard, countdown and partnership cards stand next to the kit's scene in full view, with the words on your plain ground color. The other layouts and backgrounds are still there under Style. In the card's video the scene moves."],
                ["Logo intro", "A three-second opening to put before any video: your logo as a solid object in chrome, liquid, satin or holo, landing on your scene with the name under it. 16:9, square or 9:16, as an MP4 made in your browser. It has no sound."],
                ["Product shot", "Add a screenshot of your app or site and it stands on the poster as a turned card, or as a phone when the picture is tall, in front of your scene. In a video it slides in and turns. The picture stays in your browser and is gone when you close the tab."],
                ["Background styles", "For every layout except the poster. Glow, Mesh, Horizon, Orbit, Calm, Aurora, Grid, Halftone, Spotlight, Bands and Split, plus four patterns made from your own logo. All use only kit colors."],
                ["Brand sheet", "One page that shows your kit as a system: the logo with its clear space and smallest size, the palette, the type, the logo pattern and a few examples. Export it as PNG or PDF from the kit panel."],
                ["Brand game", "At /play, your kit becomes a 40-second 3D game with one control. The logo swings in front of a wall, and a tap or the Space key sends it forward; it only gets through the opening cut in its own shape. Set a title, a message for the end and one https link, then copy the game's link. Anyone can play it without an account: the whole game is in the part of the address after the #, which browsers do not send to a server, with a copy of your logo up to 160 pixels wide. After a run you can save a score card or a 15-second clip, 16:9 or 9:16. There are no prizes and no shared score list; the best score stays in the player's browser."],
                ["Stream stage", "At /stage, your kit becomes a stage for live streams and X Spaces, made for OBS or Streamlabs as a browser source at 1920 × 1080. It has four scenes: starting soon with a countdown, live, be right back and the ending. In the live scene your logo moves to the sound, using one of the five looks from /live, and a lower third shows your name and topic. Set the background to see-through to put the stage over your camera. Everything is in the link, so OBS needs no sign-in; an own kit carries a copy of its logo up to 160 pixels wide. Keys 1 to 4 switch the scene, and so do the buttons on the setup page for any stage open in the same browser. OBS does not let a browser source use the microphone, so there the logo moves to a built-in beat, without a sound. In a browser window, M listens to the mic and D to the sound of a tab or your screen."],
                ["Collab", "At /collab, your kit and a partner's become one launch kit. The partner comes from their Lumeo Hub, from one of your kits, or from a logo file and two colors. Pick a style for the A × B lockup (chrome coins, a diagonal split or tiles) and the line under the names, then save the announcement as 16:9, square or story PNGs, or a 6-second clip as MP4. The palette keeps two colors of each brand. Copy the link for the other team: it opens the same collab so they can export it too. Logos travel in the link as small pictures, and a side with a Hub is read from that Hub when the link opens, with its verified domain and official links shown on the page."],
                ["Logo in the room", "At /ar, open the page on a phone and your kit's logo stands in the room as a glossy 3D object, in chrome, liquid or holo. On Android Chrome it is placed on the floor or a table and stays there while you walk round it; on an iPhone and in other browsers it floats in the camera view and moves as you turn the phone; on a computer the webcam is used, and a QR code opens the same kit and finish on your phone. Drag, pinch or use the sliders to move, size and turn it, then take a photo or a clip of up to 10 seconds and share or save it. The camera picture never leaves your device, and without a camera the logo stands in front of your kit's scene. The QR code's link carries an own kit itself, with a small copy of the logo, so nothing is stored on a server."],
                ["Brand board", "At /board, your kit on one board: logo, product screen, app icon, tagline, deck cover and posters. Lumeo makes a material for each brand from its logo, colors and typefaces; type a vibe to steer it, or ask for a new take. Save the board or one tile as PNG, or a 12-second loop as video. Holders have it from release, everyone else 7 days later."],
                ["Brand video", "Set up a series once for your kit, then fill in the words for each new video. The preview plays the exact video. Saving it as an MP4 is not switched on yet."],
                ["Wrapped card", "A wallet's year on Robinhood Chain as a card: swaps, the most-traded token, volume and the best trade by realized PnL, read from the chain in your browser. A busy wallet takes a few minutes the first time. The QR opens a page that reads the same year again."],
                ["Your own AI credit", "Under the AI art director in Studio and Design, connect your OpenRouter account. OpenRouter asks you to approve a key (Lumeo suggests a $5 limit and 30 days; you can change both), and the key stays in your browser. The AI then runs on your credit: pick the model and see what OpenRouter charged for each answer. One answer is enough for all 13 formats, because the engine draws the layouts without AI. The Agent still runs on Lumeo's AI."],
                ["Holder access", "At /holders: a wallet with at least 1,000,000 $LUMEO opens new tools 7 days before everyone else, gets three times the AI use in Studio and Design, and has one vote on what is built next. Sign in with the wallet and Lumeo reads its balance from the chain; nothing is locked or moved. You can separately buy $LUMEO with Spice Flow. Review the cost and fees before confirming. The tokens go to the wallet you signed in with. Everything that is free stays free."],
                ["Help run Lumeo", "Holders can lend a hand and earn points (/points). Pixel share (/pixels), for wallets holding 3,000,000 $LUMEO: your browser draws the scenes, wallpapers and logo intros that Telegram groups ask the bot for with /scene, /wall and /intro, on the holder's own graphics card; one picture in four is drawn again by another holder and must match. A scene or wallpaper no holder takes in 4 minutes goes to a GPU node, and the group gets it with the job's receipt. Brand watch (/watch): paste an account, post, site or contract that copies a brand, Lumeo runs the brand check at once and the team confirms the catch. Taste (/taste): pick the better of two community designs; the picks rank the gallery. Points are a record of help, not tokens."],
                ["Guard a Telegram group", "Connect Brand alarm to your group from your brand page, then make the Lumeo bot an admin that may delete messages. It removes messages from members (not admins) that carry the contract of a token copying your name, or a link to a site whose name holds yours but isn't your site, and posts your real contract. Every Monday the group gets its week: new tokens using the name, messages removed, and the holders who helped most. Anyone can ask the bot /official with a contract, $ticker or @account for the links a team has proven are theirs."],
                ["Copycat radar", "/radar checks every new Pons launch on Robinhood Chain within minutes. Official: the X account or site it lists shows its contract. Borrowed logo: its logo is the profile picture of an X account (the one it lists, or a Hub brand's) that shows no such contract. Copycat: the same logo as an earlier launch from another wallet, or the name of a Hub brand whose own contract is live. An Official launch gets its Hub page at once, out of the directory until it clears the activity bar, so the team can claim it from day one. It reads the X bio and the site's home page only, so a contract posted elsewhere is missed: a flag is not proof. Search it by contract, name or ticker; the same verdicts are public JSON at /api/radar (?q=, ?call=official,lifted,copycat,unclear, ?limit= up to 100; ?top=7 lists the brands most copied in the last 7 days instead, also shown on /radar and sent by /copied in Telegram), and an Official launch's Hub page shows the verdict under its name. A launch that wears a Hub brand's X profile picture is told to that brand's Telegram group, when its team connected Brand alarm."],
                ["Official card for your site", "A claimed brand page has a one-line iframe (/e/<contract>) with the official contract, a copy button and the proven links. It reads the page, so a changed link shows up on its own. Any Hub page also has a live badge (/api/badge/<contract>, SVG) for a site or README: Unclaimed, Official when the copycat radar saw the contract on its own X account or site, Claimed once the team proves the brand. Once claimed, the page shows a welcome kit: its five visuals in the kit, with the words \"Our official page is live\", and a post to copy."],
                ["Community designs", "At /community, take a layout another team shared and it is drawn in your kit. Sharing one of yours needs a sign-in and sends only the layout: no logo, colors, typefaces, words or pictures."],
                ["Posts from GitHub", "Follow one public repo in Studio, and its newest releases and commits are listed as post sentences, in the team's own words with prefixes like \"feat:\" taken off. Merges, tests, docs and version bumps are left out. While Studio is open, Lumeo looks for a new push every two minutes and offers it as a post. Where AI is on, it reads the README and writes a push three ways; an option with a figure the repo does not have is dropped. Nothing is posted for you. Which repo you follow is kept in your browser. Private repos are not supported."],
                ["Robinhood Chain Hub", "At /hub/robinhood, Lumeo makes a page for active projects on Robinhood Chain: a draft kit read from the project's own site, example visuals to download with their \"Example by Lumeo\" label, and live figures with their sources. Browse them as brand visuals or a table, and share any filtered view by its address. Every page is marked unclaimed until the team proves it is theirs, with a DNS record or meta tag, an X post, a file in its GitHub repo, or a signature from the launch wallet. The GitHub proof needs the project's website to link to that repo's account. The example post on a claimed page with a repo then says the repo's newest change, read every five minutes. A team can also ask for its page to be removed."],
                ["All formats", "One sentence planned in every format at once (X, LinkedIn, Instagram, Farcaster, Discord and Telegram), each laid out again for its own size and safe area, and downloaded as a single ZIP of every format that passes the six checks."],
                ["Batch", "One visual per line, up to 12 lines, in the chosen format, downloaded as a single ZIP."],
                ["Editor", "Layers, move, resize, align, retype, text alignment, shapes in kit colors, guides, zoom, undo, keyboard shortcuts and a command palette."],
                ["Auto-fix", "Repairs a failing layout without AI: pulls layers into the safe area, clears the logo's space, restores readable colors."],
                ["Export", "PNG or JPG, at 1× or 2×, or copied to the clipboard. Only layouts that pass every check can be exported."],
                ["Short video", "Any passing layout as a 5 or 8 second clip (MP4, 30 fps) with a Rise, Reveal or Zoom intro. Made in the browser, frame by frame; after the intro every frame is the checked layout. Works in every format, for one visual, all formats or a batch."],
                ["3D video", "The same clip on a 16:9 full HD stage in the kit's colors: the visual as a card that flies in, turns, catches the light and lands flat. The last seconds are the checked layout, pixel for pixel, so the proof QR still reads from the video. In the studio (Video, Depth: 3D) and on /try. Made in the browser; needs WebGL 2."],
                ["Agent", "Watches one token on Robinhood Chain while the studio is open, or reads one past transaction. Every burn or mint becomes a draft in an approval queue, with the figure copied from the chain (cut to two decimals, never rounded up; the exact amount is shown next to it). With AI on, \"Write it 3 ways\" gives three options, each with a post text for X; the server reads the event from the chain again, and any option that changes the figure, adds another number, or uses emoji or hashtags is dropped. It never posts and never exports by itself: a person approves a draft into the studio, downloads it, and posts the copied text. The queue stays in the browser."],
                ["Receipts","Every download gets a receipt: the SHA-256 of the file's exact bytes, its layout, the six checks it passed, the kit's colors (the logo only as a hash) and where the background came from. Check a file with sha256sum, shasum -a 256 or Get-FileHash, or with \"Check a file\" in the studio. Every ZIP carries receipts.json. When the words came from a transaction, the receipt names it: source {chain, tx, block, token, exact}."],
                ["Proof links", "A visual made from a transaction (agent drafts, /try, API v1 tx) prints a small proof line, \"Checked on Robinhood Chain: lumeo.technology/p/…\", inside the safe area, and every check still applies to it. Copied post texts end with the full link. /p/<tx> reads the transaction from the chain and shows the figure the image must read; it also checks an original file against its receipt. /try does all of this for any transaction, with the ready-made kits, no account or wallet."],
                ["Proof QR", "The same visuals carry a small QR code that opens the proof page. The engine places it in a corner of the safe area in the kit's own text and ground colors, clear of the text and the logo's space, at a size a phone can read from a screenshot of the feed; the safe area and clear space checks include it, and the editor keeps it in place. A layout that cannot fit it goes without (the proof line stays). /check reads the code from any screenshot or photo in the browser (the image is not uploaded), opens only lumeo.technology/p/ links and shows what the chain says next to the image. The code is a pointer, not a signature: the proof is the chain read on the page it opens."],
                ["Brand check", "On every brand page in the Robinhood Chain Hub, and at /check: paste an X account, a website, the link to a post or a contract, and Lumeo says whose brand it is. It counts as the brand's own when the team claimed its page (by DNS, a tag on its site, an X post or a file in its GitHub repo), or when the token lists a website on DEX Screener and that website's home page shows the same contract. For a post, X says who wrote it, whatever account the link names. With none of this the answer is \"not proven\", which does not mean fake. It reads only the home page as served, so a contract that appears after scripts run is missed. Also open as GET /api/brand-check?q=…, 60 an hour per address, no key. It is not a safety check for tokens."],
                ["Brand alarm", "On every brand page in the Robinhood Chain Hub: the other tokens that use the brand's name. Lumeo reads the name of each new token from the chain every five minutes. It counts when the name is the same, or when the ticker is the same and the name is one letter away or the token lists the brand's own X account or website. A team that claimed its page can connect a Telegram group and hears about the next one there, and about new pushes when the page follows a GitHub repo. Each token also gets a call. \"Likely a copycat\" means the brand's own contract is live (shown on the home page of the website its token lists, or in the bio of the X account it lists) and this token's contract is live nowhere. Listing the brand's X account does not help a copy, because only the brand can put a contract there. \"Has its own live contract\" is another project with the same name. Anything else is \"Not settled\". Lumeo looks again every six hours, so a team that is called wrong can put its contract on its home page or in its X bio. Contracts that appear only after scripts run, or only in a post, are missed. Logos are not compared."],
                ["Catch the fake", "On /check, after the proof code is found, the figure printed on the image is read in the browser (OCR) and compared with the chain: \"it matches the chain\", or \"the image reads 97,435,455.49, but the chain says 91,435,455.49\" with the figure outlined. A \"does not match\" needs two readings that agree or one very sure one; otherwise the page asks you to compare by eye. Nothing is uploaded; the OCR files load from lumeo.technology only when needed. Two buttons draw a real and a doctored example to try it."],
                ["Share link","Copies a link that reopens the design. The link itself carries colors, typefaces and words; the logo is never included."],
              ]} />
            </Section>

            <Section id="api" title="API" state="Preview">
              <p>The layout engine is open over HTTP for scripts and bots. Send a kit and one sentence; get every layout for the format, best first, each with its six brand checks and a standalone SVG. Nothing in the request is stored.</p>
              <p>Every endpoint (layouts, formats, image and the MCP connector) is described in OpenAPI 3.1 at <a href="/openapi.json" className="underline underline-offset-4">lumeo.technology/openapi.json</a>, for code generators and AI agents.</p>
              <p><strong>Try it from a terminal.</strong> No key or sign-up needed. This asks for the image itself (<code>accept: image/svg+xml</code>): the best layout that passes every check, saved as <code>post.svg</code>. Open it in a browser.</p>
              <CodeBlock label="macOS or Linux (curl)" code={CURL_EXAMPLE} />
              <CodeBlock label="Windows (PowerShell)" code={POWERSHELL_EXAMPLE} />
              <p>Leave out the <code>accept</code> header to get JSON with every layout, its checks and its SVG, as below.</p>
              <CodeBlock label="POST https://lumeo.technology/api/v1/layouts" code={json({ text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"], fonts: { headline: "display", body: "text" }, logo: { url: "https://example.com/logo.svg", aspect: 1 }, style: "mesh", seed: 3 })} />
              <CodeBlock label="Response (shortened)" code={json({ version: "2026-12-01", format: { id: "post-16x9", name: "Post image", width: 1600, height: 900 }, parsed: { headline: "Orbit 2.0 is live", support: "sync is 40% faster", figures: ["2.0", "40%"] }, layouts: [{ id: "post-16x9-stack-3", variant: "stack", pass: true, checks: [{ name: "Text contrast", pass: true, detail: "…" }], svg: "<svg …>" }] })} />
              <DataTable head={["Field", "What to send"]} rows={[
                ["text", "One sentence, up to 160 characters. Numbers are kept exactly. Not needed for logo-mark, or with tx."],
                ["tx", "Optional, instead of text. A Robinhood Chain transaction hash: its first burn or mint becomes the sentence, the figure copied from the chain."],
                ["token", "Optional, with tx. Only read that token's burns and mints in the transaction."],
                ["proofLine", "Optional, with tx. false leaves the proof line off the visual (default true)."],
                ["proofQr", "Optional, with tx. false leaves the proof QR off the visual (default true)."],
                ["format", "A format id: GET /api/v1/formats lists them with their sizes."],
                ["kit", "Optional. A ready-made kit id (midnight, paper, neon, forest, signal, sunset, ocean, mono, candy or lime; GET /api/v1/formats lists them). Fills colors, fonts and logo; any of those sent too wins."],
                ["colors", "2 to 4 hex values in role order: ground, accent, text, extra. Not needed with kit."],
                ["fonts", "Optional. headline and body: display, text or mono."],
                ["logo", "Optional. An https link or a base64 SVG/PNG data URL, with its width ÷ height. Placed by reference, never fetched by Lumeo."],
                ["style", "Optional. glow, mesh, horizon, orbit, calm, aurora, grid, halftone, spotlight, bands or split."],
                ["look", "Optional. \"poster\" draws one bold layout instead of the standard ones: the logo on a large coin over a field of the accent, with the same six checks. Text only, so not with tx."],
                ["include", "Optional. [\"svg\"] (default), [\"plan\"] for the raw layer plan, or both."],
              ]} />
              <p><strong>From a transaction.</strong> Send <code>tx</code> instead of <code>text</code> and the agent&apos;s rules write the sentence: a burn or mint on Robinhood Chain, its amount cut to two decimals and never rounded up. The JSON answer adds <code>event</code> (kind, figure, exact amount, token, block, explorer link and proof link); an SVG answer carries it in <code>x-lumeo-event</code> and the proof link in <code>x-lumeo-proof</code>. The visual prints a proof line and a QR code, both pointing to <code>/p/&lt;tx&gt;</code>; send <code>&quot;proofLine&quot;: false</code> or <code>&quot;proofQr&quot;: false</code> to leave either off. A transaction with no burn or mint answers <code>422</code>.</p>
              <CodeBlock label="macOS or Linux (curl)" code={TX_EXAMPLE} />
              <p><strong>Fonts in the SVG.</strong> The SVG names the kit typefaces and imports them from Google Fonts. Browsers do not load fonts inside an SVG shown as an image, so for exact type put the SVG inline in a page, or render it where the fonts are installed.</p>
              <p><strong>Limits and keys.</strong> Without a key: 60 requests an hour per address, enough to try it and to run a small bot. Past the limit the answer is <code>429</code> with a <code>retry-after</code> header; every answer carries <code>x-ratelimit-limit</code>. With a key, sent as <code>Authorization: Bearer lk_…</code>: 1,200 an hour. Keys are handed out by hand for now: message <a href="https://x.com/lumeotechnology" className="underline underline-offset-4">@lumeotechnology</a> on X. They are checked against hashes; the keys themselves are never stored.</p>
              <p><strong>Errors.</strong> A bad request answers <code>400</code> with <code>{"{ \"error\": \"…\" }"}</code> naming the field to fix. With <code>accept: image/svg+xml</code>, a request where no layout passes every check answers <code>422</code>; ask for JSON to see which check failed.</p>
            </Section>

            <Section id="radar-api" title="Radar API (bots and automation)" state="Preview">
              <p>The Copycat radar is open as read-only JSON, so a bot or any automation can ask about a launch on Robinhood Chain before it acts: does the radar call it a copy of something else? It is a brand check, not a market feed. It carries no prices, volumes or charts, and <strong>a call is not proof or advice</strong>. No key, CORS open to every origin.</p>
              <CodeBlock label="macOS or Linux (curl)" code={RADAR_CURL} />
              <p><strong>Check a launch</strong>: <code>GET /api/radar/check?token=0x…</code>, or <code>?tokens=a,b,c</code> for up to 20 contracts. Every contract you ask for comes back, in the order you asked.</p>
              <CodeBlock label="Answer (shortened)" code={RADAR_ANSWER} />
              <DataTable head={["status", "What it means, and what to do"]} rows={[
                ["checked", "The radar made a call. The fields call, label, reason, original and checkedAt are filled."],
                ["pending", "The radar has seen the launch and has not checked it yet. Checks run every 5 minutes. Treat it as not known yet: wait and ask again, or hold."],
                ["unknown", "The radar has no record of this contract: it is too new, not a Pons launch, or it was seen and never checked. Treat it as not known yet."],
              ]} />
              <DataTable head={["call", "What it means"]} rows={[
                ["copycat", "The same logo as an earlier launch from another wallet, or the name of a Hub brand whose own contract is live elsewhere. original says which."],
                ["lifted", "Its logo is the profile picture of an X account (the one it lists, or a Hub brand's) that does not show this contract. original names the account."],
                ["unconfirmed", "Nothing flagged, and nothing confirmed: the account or site it lists does not show its contract (yet), or it lists none."],
                ["official", "The X account or the site it lists shows this contract. That matches the launch to its own team's words. It is not a guarantee about the project or its code."],
              ]} />
              <p>There is no &quot;safe&quot; value, on purpose. original is the thing it looks like: <code>{"{ kind, token, name, ticker, x, site }"}</code>, where kind is <code>launch</code>, <code>hub_brand</code> or <code>x_account</code> and fields the radar does not hold are null. <code>reason</code> is the line /radar shows. <code>radarUrl</code> opens the launch on the radar.</p>
              <p><strong>Follow the feed</strong>: <code>GET /api/radar/feed?since=&lt;cursor&gt;&amp;calls=copycat,lifted&amp;limit=50</code> returns launches in the order the radar checked them, each shaped like a check result (without <code>ageSeconds</code>; work it out from <code>checkedAt</code>). Send the <code>nextCursor</code> you got back as <code>since</code> on the next poll: nothing is skipped and nothing repeats, even when several launches were checked at the same moment or a late check belongs to an older launch. Start with <code>since=now</code> to see only what comes next, or leave it out to begin with the newest <code>limit</code>. <code>calls</code> takes official, lifted, copycat and unconfirmed (default all four). <code>hasMore: true</code> means ask again at once.</p>
              <p>The feed answers with an <code>ETag</code>: send it back as <code>If-None-Match</code> and a poll with no news is a bodiless <code>304</code>. Answers are cached for 10 seconds.</p>
              <CodeBlock label="TypeScript" code={RADAR_TS} />
              <p><strong>How to use it well.</strong> Block or flag launches whose call is <code>copycat</code> or <code>lifted</code>. Treat <code>pending</code>, <code>unknown</code> and any error as not known yet, never as clear: ask again after a few minutes, or hold. Do not read <code>official</code> or <code>unconfirmed</code> as endorsements either; they only say the radar found nothing to flag.</p>
              <p><strong>How fresh it is.</strong> A cron runs every 5 minutes. Each run reads Pons&apos;s newest launches three times and checks up to 3 launches that were not checked yet per read, oldest first: 9 checks a run, 108 an hour. A launch is normally seen by the next run and checked in it, so expect a call within about 5 minutes of launch, plus the time the run spends on its other jobs first. When more than 9 launches arrive in one 5 minute window, the rest wait for the next run: about 5 more minutes for every further 9. Until then the answer is <code>pending</code> (or <code>unknown</code> if Pons&apos;s list did not have it yet). A launch is checked once, when the radar gets to it, and the call is not updated later: a team that posts its contract afterward still reads unconfirmed here. A launch not checked within two days is reported as unknown.</p>
              <p><strong>Limits and errors.</strong> check: 120 requests a minute per address; feed: 60. Past that the answer is <code>429</code> with a <code>retry-after</code> header. Errors share one shape, <code>{"{ \"error\": \"…\", \"code\": \"bad_request\" }"}</code>: <code>400</code> bad_request (a malformed contract, more than 20 contracts, a bad cursor), <code>429</code> rate_limited, <code>503</code> unavailable (the radar or its storage is not reachable: treat the launch as not known yet).</p>
            </Section>

            <Section id="mcp" title="AI assistants (MCP)" state="Preview">
              <p>Lumeo is also a remote MCP server, so you can ask Claude, ChatGPT or any other MCP client for a post in your kit while you write. The assistant sends one sentence, a kit and a size; Lumeo answers with a link to the image and the six brand checks it passed. It runs on the same engine as API v1 and stores nothing.</p>
              <CodeBlock label="Connector URL" code={MCP_URL} />
              <p><strong>In Claude</strong> (claude.ai or the desktop app): open Settings, then Connectors, choose Add custom connector, and paste the URL. Leave the OAuth fields empty. Then ask, for example: &quot;Make a square post in the midnight kit: Orbit 2.0 is live, sync is 40% faster.&quot;</p>
              <p><strong>In ChatGPT:</strong> add it as a custom connector in developer mode, with the same URL and no authentication.</p>
              <p><strong>In Claude Code:</strong></p>
              <CodeBlock label="Terminal" code={MCP_CLAUDE_CODE} />
              <p><strong>In other MCP clients</strong> that read a JSON config, such as Cursor, add this (VS Code names the top key <code>servers</code>). With an API key, add <code>&quot;headers&quot;: {"{ \"Authorization\": \"Bearer lk_…\" }"}</code> next to <code>url</code>.</p>
              <CodeBlock label="mcp.json" code={MCP_CONFIG} />
              <DataTable head={["Tool", "What it does"]} rows={[
                ["list_kits", "The ready-made kits, the post templates (a starting sentence for each kind of post) and every format with its size."],
                ["make_post", "text, plus kit, hub or colors, and format (default post-16x9); template is optional, and so is look: \"poster\" puts the kit's logo on a large coin over a field of its accent color. Returns a link to the best layout that passes all six checks, as an SVG, with the checks. If no layout passes, it says which check failed and makes no image."],
                ["check_post", "The same fields as make_post. Runs the six checks on every layout without making an image: how many pass, and why the others fail."],
                ["check_brand", "query: an X account, a website, the link to a post, a contract or a ticker. Says which Robinhood Chain brand it belongs to and what that rests on, with the brand's website, account and contract. The same answer as Brand check on the site."],
              ]} />
              <p><strong>Your own kit.</strong> Send <code>hub</code> with the name of your published Lumeo Hub (lumeo.technology/b/&lt;name&gt;) and the assistant uses that kit: its colors, typefaces and logo. Or send <code>colors</code> as 2 to 4 hex values. The image link carries the sentence and the kit name, so it opens the same image later; numbers are kept exactly as written.</p>
              <p><strong>Limits.</strong> The connector speaks Streamable HTTP and answers every request directly, with no session to keep. Only tool calls count: 300 an hour per address without a key (assistants call from shared addresses, so this is higher than the API&apos;s 60), 1,200 an hour with an API key from the <a href="#api" className="underline underline-offset-4">API</a> section.</p>
            </Section>

            <Section id="data" title="Data and privacy" state="Preview">
              <ul>
                <li>Without an account, your kit and its logo stay in your browser, where you can clear them.</li>
                <li><strong>If you sign in</strong>, your kits with their logos, your templates, a list of recent downloads and your Hub names are stored in your account. <strong>If you publish a Hub</strong>, its kit and logo files are public.</li>
                <li>Outputs are drawn and downloaded in the browser and belong to whoever made them.</li>
                <li>A background job carries only size, seed and a palette prompt: never the logo, the sentence or the kit file.</li>
                <li><strong>Opt-in only:</strong> with &quot;Help improve Lumeo&quot; ticked, each download sends an anonymous record of the layouts shown, the one kept and any edits, to train the layout ranker. Never logos, colors or text.</li>
                <li>The AI art director sends your description; the editor&apos;s AI assistant sends your request, the layout&apos;s geometry, the check results and the words on the canvas, to the AI provider (Anthropic&apos;s Claude, directly or through OpenRouter). Never the logo file or color values.</li>
                <li>No model is trained on uploaded logos.</li>
              </ul>
              <p>Full details: <a href="/privacy" className="underline underline-offset-4">Privacy</a>.</p>
            </Section>

            <Section id="status" title="Status">
              <p>What is open today, and what is not yet. This table is updated as parts ship.</p>
              <DataTable head={["Area", "State"]} rows={([
                ["Studio preview (kits, formats, editor, export, short video)", "Preview"],
                ["AI art director and editor assistant", "Preview"],
                ["Layout engine, 13 formats and the six brand checks", "Preview"],
                ["API v1 (layouts over HTTP)", "Preview"],
                ["Lumeo in AI assistants: a remote MCP server for Claude, ChatGPT and other MCP clients", "Preview"],
                ["Backgrounds rendered on GPU nodes (three free a day)", "Preview"],
                ["Dashboard with many designs, and optional wallet sign-in", "Preview"],
                ["Robinhood Chain Hub (/hub/robinhood): claimable brand pages", "Preview"],
                ["Community designs (/community)", "Preview"],
                ["Holder access and votes (/holders)", "Preview"],
                ["Pixel share, Brand watch, Taste and points (/pixels, /watch, /taste, /points)", "Preview"],
                ["Telegram group guard, /official, the Monday message and the official card (/e)", "Preview"],
                ["Use your own OpenRouter credit for the AI", "Preview"],
                ["Card types: PnL, Wrapped, Stats, Leaderboard, Milestone, Recap, Countdown and Partnership", "Preview"],
                ["Brand board (/board): a kit on one board, with a material made for it; holders first, then everyone", "Preview"],
                ["Brand video: preview in the studio", "Preview"],
                ["Brand video: MP4 export", "In development"],
                ["Telegram bot: built, not switched on yet", "In development"],
                ["Ready-made kits (ten, in the studio and the API)", "Preview"],
                ["Open playground (/try) and proof pages (/p/<tx>)", "Preview"],
                ["Proof QR on visuals and /check", "Preview"],
                ["3D video export (studio and /try)", "Preview"],
                ["/check reads the figure on the image (catches doctored screenshots)", "Preview"],
                ["Kit library: many client kits, one-click switch in Studio and Design, library files", "Preview"],
                ["Brand audit (/audit): existing posts scored against a kit, Fix it in Design", "Preview"],
                ["Post text and alt text for every passing visual (Studio, Design, Try)", "Preview"],
                ["Preview on X: the visual in an X post, link card or profile header, dark and light, with what X crops or covers", "Preview"],
                ["Verified by Lumeo badge with a copy-paste snippet on every proof page", "Preview"],
                ["Content calendar in Design: a week of frames, one per day, exported as a ZIP with a folder per day", "Preview"],
                ["One visual in several languages, each copy checked for fit, safe area and exact figures", "Preview"],
                ["Chart card from the chain (transfers, volume, active addresses) with a QR to /chart, which reads the same blocks again", "Preview"],
                ["Holder counts on the chart card (needs a token's whole history, beyond the public endpoints)", "Planned"],
                ["Install Lumeo as an app on the desktop (Chrome, Edge, Safari on macOS) or on a phone's home screen", "Preview"],
                ["Use cases page: ready examples of common posts and most card types, each opening in Studio", "Preview"],
              ] as [string, State][]).map(([a, s]) => [a, <StateBadge key={a} state={s} />])} />
            </Section>
          </div>
        </main>

        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] py-10 xl:block">
          <DocsToc items={toc} />
        </aside>
      </div>
      <SiteFooter />
    </div>
  );
}
