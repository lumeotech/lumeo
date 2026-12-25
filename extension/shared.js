// Shared by the content script, the service worker and the popup (and run by tests/extension.test.ts under node).
// Plain script, no module syntax: it adds `LumeoWidget` to the global scope.
(function (root) {
  const SITE = "https://lumeo.technology";
  const API = SITE + "/api/radar/widget";

  const HOSTS = /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/i;
  // First path segments that are X's own pages, not accounts.
  const RESERVED = new Set(["home", "explore", "notifications", "messages", "i", "search", "settings", "compose", "login", "logout", "signup", "tos", "privacy", "about", "hashtag", "intent", "share", "jobs", "lists", "bookmarks", "communities", "premium", "verified", "grok", "account", "help", "download", "following", "followers"]);
  const PROFILE_TABS = new Set(["with_replies", "highlights", "media", "articles"]);

  /**
   * The account a profile or post address is about: { handle, kind: "profile" | "post", id? }, or null for anything else
   * (home, search, a list, followers, an account name X does not allow). Reads the address only, never the page.
   */
  function parseXUrl(href) {
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.protocol !== "https:" || !HOSTS.test(u.hostname)) return null;
    const seg = u.pathname.split("/").filter(Boolean);
    if (!seg.length || !/^[A-Za-z0-9_]{1,15}$/.test(seg[0]) || RESERVED.has(seg[0].toLowerCase())) return null;
    const handle = seg[0].toLowerCase();
    if (seg.length === 1 || (seg.length === 2 && PROFILE_TABS.has(seg[1]))) return { handle, kind: "profile" };
    if (seg.length >= 3 && seg[1] === "status" && /^\d{1,25}$/.test(seg[2]) && seg.length <= 4) return { handle, kind: "post", id: seg[2] };
    return null;
  }

  // ---- trading terminals: the pages that list Robinhood Chain tokens ----------------------------------------------------
  // Checked read-only on the real sites (see README): GMGN and Pons put the token's contract in the address; Dexscreener puts
  // the pool in it, so the contract is read from the page's own explorer and swap links. Birdeye has no Robinhood Chain, DEXTools
  // lists it but shows no contract on the page, Axiom could not be opened to check; none of the three is supported.
  const TOKEN = /^0x[0-9a-f]{40}$/i;
  const TERMINALS = [
    { site: "gmgn", host: /^(?:www\.)?gmgn\.ai$/i, path: /^\/robinhood\/token\/(0x[0-9a-f]{40})\/?$/i, kind: "token" },
    { site: "pons", host: /^(?:www\.)?ponsfamily\.com$/i, path: /^\/launchpad\/(0x[0-9a-f]{40})\/?$/i, kind: "token" },
    { site: "dexscreener", host: /^(?:www\.)?dexscreener\.com$/i, path: /^\/robinhood\/(0x(?:[0-9a-f]{40}|[0-9a-f]{64}))\/?$/i, kind: "pair" },
  ];
  /**
   * What a trading-terminal address is about: { site, token } (the contract is in the address), { site, pair } (only the pool
   * is; read the contract with tokenFromLinks), or null for any other page or chain. Reads the address only.
   */
  function parseTerminalUrl(href) {
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.protocol !== "https:") return null;
    for (const t of TERMINALS) {
      const m = t.host.test(u.hostname) && t.path.exec(u.pathname);
      if (m) return { site: t.site, [t.kind]: m[1].toLowerCase() };
    }
    return null;
  }
  /**
   * The token contract of a Dexscreener pool page, from the page's links: its explorer link for this pool must be there (so a
   * page that has not redrawn yet after a navigation gives nothing), then the swap link's output token, else the first token
   * link that is not the zero address (the chain's own coin).
   */
  function tokenFromLinks(hrefs, pair) {
    const own = "/address/" + pair.toLowerCase();
    if (!hrefs.some((h) => /^https:\/\/robin\.etherscan\.io\//i.test(h) && h.toLowerCase().includes(own))) return null;
    for (const h of hrefs) { const m = /^https:\/\/app\.uniswap\.org\/.*[?&]outputCurrency=(0x[0-9a-f]{40})(?:&|$)/i.exec(h); if (m) return m[1].toLowerCase(); }
    for (const h of hrefs) { const m = /^https:\/\/robin\.etherscan\.io\/token\/(0x[0-9a-f]{40})(?:[#?]|$)/i.exec(h); if (m && !/^0x0{40}$/i.test(m[1])) return m[1].toLowerCase(); }
    return null;
  }

  const TONES = ["official", "lifted", "copycat", "unclear", "none"];
  const STATUS = { official: "Official", lifted: "Borrowed logo", copycat: "Copycat", unclear: "Not confirmed", none: "Not checked yet" };
  const headline = (tone, original) => (tone === "copycat" && original ? "Copy of " + original : tone === "lifted" && original ? "Logo borrowed from " + original : tone === "official" ? "Official" : tone === "copycat" || tone === "lifted" ? STATUS[tone] : tone === "unclear" ? "Not confirmed" : "Not checked yet");

  /**
   * What a card shows, from the widget API's answer for an X account (the same call, reason and wording as the /radar page,
   * since the server words them). Nothing is added here: a launch the radar has not seen is "Not checked yet", never a guess.
   * The shape is shared with tokenView: { tone, headline, status, logo, original: {label, logo}|null, reason, links }.
   */
  function view(card) {
    if (!card || !card.found) {
      const handle = card && card.handle;
      return {
        tone: "none", headline: "Not checked yet", status: STATUS.none, subject: handle ? "@" + handle : "", logo: null, original: null,
        reason: "The radar has no launch on record for this account.",
        links: handle ? [{ label: "Brand check", url: SITE + "/check?q=" + encodeURIComponent("@" + handle) }] : [],
      };
    }
    const links = [{ label: "Case file", url: card.radarUrl }];
    if (card.reportUrl) links.push({ label: "Report", url: card.reportUrl });
    const original = card.original ? { label: card.original.label, logo: card.original.logo } : null;
    return {
      tone: card.call, headline: headline(card.call, original && original.label), status: STATUS[card.call] || card.label, subject: [card.name, card.symbol ? "$" + card.symbol : ""].filter(Boolean).join(" "),
      logo: card.logo, original, reason: card.reason, links,
    };
  }

  const API_TONE = { official: "official", lifted: "lifted", copycat: "copycat", unconfirmed: "unclear" };
  /**
   * The same card for a token contract, from /api/radar/check's answer (a result plus the logos the service worker inlined:
   * result.logo and result.originalLogo). A contract the radar has not checked is "Not checked yet" or "Not on the radar",
   * never "safe".
   */
  function tokenView(res) {
    const links = [{ label: "Case file", url: res.radarUrl }];
    if (res.status !== "checked") {
      const unknown = res.status !== "pending";
      return {
        tone: "none", headline: unknown ? "Not on the radar" : "Not checked yet", status: unknown ? "No record" : STATUS.none, subject: "", logo: null, original: null,
        reason: unknown ? "The radar has no record of this contract. It may be too new, or not a Pons launch." : "The radar has seen this launch and has not checked it yet. Checks run every 30 minutes.", links,
      };
    }
    const tone = API_TONE[res.call] || "unclear", o = res.original;
    const label = o ? (o.ticker ? "$" + o.ticker : o.name || (o.x ? "@" + o.x : null)) : null;
    if (tone === "copycat" || tone === "lifted") links.push({ label: "Report", url: SITE + "/watch" });
    return { tone, headline: headline(tone, label), status: STATUS[tone], subject: "", logo: res.logo || null, original: label ? { label, logo: res.originalLogo || null } : null, reason: res.reason, links };
  }

  // ---- colors: Lumeo's warm dark (as on the site) and a light twin for light pages --------------------------------------
  // The card has no border and no pills: a surface, and one color per call that colors the dot and the logo ring.
  const PALETTE = {
    dark: { bg: "#1b1816", line: "#2f2b28", text: "#f4f1ea", muted: "#a8a29a", link: "#ff8a5c", chip: "#27221f" },
    light: { bg: "#f6f0e8", line: "#e3d8cc", text: "#1c1917", muted: "#57534e", link: "#a8390a", chip: "#ece3d8" },
  };
  const TONE = {
    dark: { copycat: "#fb4f6f", lifted: "#fbbf24", official: "#34d399", unclear: "#a8a29a", none: "#a8a29a" },
    light: { copycat: "#be123c", lifted: "#b45309", official: "#047857", unclear: "#6b6560", none: "#6b6560" },
  };

  function luminance(hex) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  /** WCAG contrast ratio of two #rrggbb colors. */
  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  const api = { SITE, API, CHECK: SITE + "/api/radar/check", LOGO: SITE + "/api/radar/widget/logo", TOKEN, TONES, parseXUrl, parseTerminalUrl, tokenFromLinks, view, tokenView, PALETTE, TONE, contrast };
  root.LumeoWidget = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
