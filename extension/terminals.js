// Content script for the trading terminals that list Robinhood Chain tokens (GMGN, Dexscreener, Pons): reads the token's
// contract from the address (Dexscreener: from the page's own explorer and swap links), asks the service worker once, and
// shows a small card in a corner of the page. It does not touch the site's trading screen, does not read the wallet or the
// session, and sends nothing itself: the one thing that leaves is the contract address, through the service worker.
(() => {
  const { parseTerminalUrl, tokenFromLinks, tokenView } = LumeoWidget;
  const HOST_ID = "lumeo-radar-card";
  let enabled = true, pending = "", timer = 0, hidden = "";
  const answers = new Map(); // contract -> result, for this tab

  const remove = () => document.getElementById(HOST_ID)?.remove();

  // The contract this page is about, or null while it is not known yet. Looked up once per address.
  let seen = { url: "", token: null };
  function tokenHere(p) {
    if (p.token) return p.token;
    if (seen.url !== location.href) seen = { url: location.href, token: null };
    return seen.token || (seen.token = tokenFromLinks([...document.querySelectorAll("a[href]")].map((a) => a.href), p.pair));
  }

  function tick() {
    const p = enabled ? parseTerminalUrl(location.href) : null;
    if (!p) return remove();
    const token = tokenHere(p);
    if (!token || token === hidden) return remove();
    const here = document.getElementById(HOST_ID);
    if (here && here.dataset.key !== token) here.remove();
    const result = answers.get(token);
    if (!result) {
      if (pending !== token) {
        pending = token;
        chrome.runtime.sendMessage({ type: "token", token }).then((r) => {
          if (r && r.ok) answers.set(token, r.result);
          pending = r && r.ok ? "" : token; // on a failure stay quiet, and do not ask again for this contract
          schedule();
        }, () => { pending = token; });
      }
      return;
    }
    if (document.getElementById(HOST_ID)?.dataset.key === token) return;
    const host = LumeoCard.render(tokenView(result), {
      id: HOST_ID, key: token, floating: true,
      onOff: () => chrome.storage.local.set({ enabled: false }),
      onHide: () => { hidden = token; remove(); },
    });
    document.body.append(host);
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(tick, 400); };

  chrome.storage.local.get("enabled").then((s) => { enabled = s.enabled !== false; schedule(); });
  chrome.storage.onChanged.addListener((c) => { if (c.enabled) { enabled = c.enabled.newValue !== false; schedule(); } });
  // These sites change the page without reloading it: look again when the address or the page changes.
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
})();
