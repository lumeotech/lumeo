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

  /**
   * What a card shows, from the API's answer (the same call, reason and wording as the /radar page, since the server
   * words them). Nothing is added here: a launch the radar has not seen is "Not checked yet", never a guess.
   */
  function view(card) {
    if (!card || !card.found) {
      const handle = card && card.handle;
      return {
        tone: "none", badge: "Not checked yet", title: handle ? "@" + handle : "", symbol: "", logo: null, original: null, looks: null,
        reason: "The radar has no launch on record for this account.",
        links: handle ? [{ label: "Brand check", url: SITE + "/check?q=" + encodeURIComponent("@" + handle) }] : [],
      };
    }
    const links = [{ label: "Radar row", url: card.radarUrl }];
    if (card.reportUrl) links.push({ label: "Report", url: card.reportUrl });
    return {
      tone: card.call, badge: card.label, title: card.name || card.symbol, symbol: card.symbol, logo: card.logo, original: card.original,
      looks: card.original ? "Looks like " + card.original.label : null, reason: card.reason, links,
    };
  }

  // ---- colors: Lumeo's warm dark (as on the site) and a light twin for X's light theme --------------------------------
  const PALETTE = {
    dark: { bg: "#141211", line: "#2f2b28", text: "#f4f1ea", muted: "#a29d95", link: "#ff8a5c", chip: "#24201d" },
    light: { bg: "#fffaf4", line: "#e3d8cc", text: "#1c1917", muted: "#57534e", link: "#a8390a", chip: "#f1e8dd" },
  };
  // Badge colors per call, same solid colors as the radar page; "official" and "none" differ by theme.
  const BADGE = {
    dark: { copycat: ["#e11d48", "#ffffff"], lifted: ["#fbbf24", "#0b0a0a"], official: ["#022c22", "#6ee7b7"], unclear: ["#24201d", "#f4f1ea"], none: ["#24201d", "#f4f1ea"] },
    light: { copycat: ["#e11d48", "#ffffff"], lifted: ["#fbbf24", "#0b0a0a"], official: ["#d1fae5", "#065f46"], unclear: ["#f1e8dd", "#1c1917"], none: ["#f1e8dd", "#1c1917"] },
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

  const api = { SITE, API, parseXUrl, view, PALETTE, BADGE, contrast };
  root.LumeoWidget = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
