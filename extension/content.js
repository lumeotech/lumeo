// Content script for x.com: reads the account from the address bar, asks the service worker, and pins a small card
// under the profile's bio or under the post's text. It reads nothing else on the page and sends nothing itself.
(() => {
  const { parseXUrl, view } = LumeoWidget;
  const HOST_ID = "lumeo-radar-card";
  let enabled = true, pending = "", timer = 0;
  const answers = new Map(); // key -> card, for this tab

  const draw = (card, key) => LumeoCard.render(view(card), { id: HOST_ID, key, onOff: () => chrome.storage.local.set({ enabled: false }) });

  // Where the card goes. X's markup changes often and carries no stable ids, so this reads only what does not: the links
  // every profile has (its followers row) and the post's own address. If the place is not found, no card is shown.
  function anchorFor(p) {
    if (p.kind === "profile") {
      const base = "/" + p.handle, link = [...document.querySelectorAll("main a")].find((a) => (a.getAttribute("href") || "").toLowerCase() === base + "/following");
      if (!link) return null;
      // The row that holds both the following and the followers links; the card goes under it.
      let row = link.parentElement;
      while (row && row.tagName !== "MAIN" && !row.querySelector('a[href$="/followers" i], a[href$="/verified_followers" i]')) row = row.parentElement;
      return row && row.tagName !== "MAIN" ? row : link.parentElement;
    }
    const own = [...document.querySelectorAll("main article")].find((a) => [...a.querySelectorAll("a")].some((l) => (l.getAttribute("href") || "").toLowerCase() === `/${p.handle}/status/${p.id}`));
    return own && (own.querySelector("div[lang]") || own.querySelector('[role="group"]')?.previousElementSibling);
  }

  const remove = () => document.getElementById(HOST_ID)?.remove();

  function tick() {
    if (!enabled) return remove();
    const p = parseXUrl(location.href);
    if (!p) return remove();
    const key = p.kind + ":" + p.handle + (p.id ? ":" + p.id : "");
    const here = document.getElementById(HOST_ID);
    if (here && here.dataset.key !== key) here.remove();
    const card = answers.get(key);
    if (!card) {
      if (pending !== key) {
        pending = key;
        chrome.runtime.sendMessage({ type: "check", handle: p.handle }).then((r) => {
          if (r && r.ok) answers.set(key, r.card);
          pending = r && r.ok ? "" : key; // on a failure stay quiet, and do not ask again until the address changes
          schedule();
        }, () => { pending = key; });
      }
      return;
    }
    const anchor = anchorFor(p);
    if (!anchor) return;
    const have = document.getElementById(HOST_ID);
    if (have && have.dataset.key === key && have.previousElementSibling === anchor) return;
    remove();
    anchor.insertAdjacentElement("afterend", draw(card, key));
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(tick, 250); };

  chrome.storage.local.get("enabled").then((s) => { enabled = s.enabled !== false; schedule(); });
  chrome.storage.onChanged.addListener((c) => { if (c.enabled) { enabled = c.enabled.newValue !== false; schedule(); } });
  // X changes the page without reloading it: look again when the page or the address changes.
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
})();
