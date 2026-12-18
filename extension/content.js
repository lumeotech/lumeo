// Content script for x.com: reads the account from the address bar, asks the service worker, and pins a small card
// under the profile's bio or under the post's text. It reads nothing else on the page and sends nothing itself.
(() => {
  const { parseXUrl, view, PALETTE, BADGE } = LumeoWidget;
  const HOST_ID = "lumeo-radar-card";
  let enabled = true, pending = "", timer = 0;
  const answers = new Map(); // key -> card, for this tab

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function css() {
    const rule = (t) => {
      const p = PALETTE[t], b = BADGE[t];
      const badge = Object.entries(b).map(([k, [bg, fg]]) => `.badge.${k}{background:${bg};color:${fg}}`).join("");
      return `.${t}{--bg:${p.bg};--line:${p.line};--text:${p.text};--muted:${p.muted};--link:${p.link};--chip:${p.chip}}${badge.replaceAll(".badge.", `.${t} .badge.`)}`;
    };
    return `:host{all:initial;display:block;margin:12px 0}
${rule("dark")}${rule("light")}
.card{box-sizing:border-box;max-width:560px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.top{display:flex;align-items:center;gap:10px;min-width:0}
.logo{flex:none;width:40px;height:40px;border-radius:8px;object-fit:cover;background:var(--chip)}
.who{min-width:0;flex:1}.name{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sym{color:var(--muted);font-size:12px}
.badge{flex:none;display:inline-flex;align-items:center;min-height:24px;padding:0 8px;border-radius:4px;font-size:12px;font-weight:700;white-space:nowrap}
.badge.unclear,.badge.none{box-shadow:inset 0 0 0 1px var(--line)}
.reason{margin:8px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pair{display:flex;align-items:center;gap:8px;margin-top:10px;padding:8px;border-radius:8px;background:var(--chip)}
.pair .logo{width:48px;height:48px}.eq{color:var(--link);font-weight:700;font-size:18px}.looks{font-weight:600;min-width:0;overflow-wrap:anywhere}
.mark{flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:8px;border:1px solid var(--line);color:var(--muted);font:600 12px ui-monospace,monospace}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:8px}
a,button{min-height:36px;display:inline-flex;align-items:center;color:var(--link);font:600 14px system-ui,sans-serif;text-decoration:underline;text-underline-offset:2px;background:none;border:0;padding:0 2px;cursor:pointer}
a:focus-visible,button:focus-visible{outline:2px solid var(--link);outline-offset:2px;border-radius:2px}
.foot{margin-left:auto;color:var(--muted);font-size:12px;font-weight:400}.foot button{color:var(--muted);font-size:12px;font-weight:400}`;
  }

  // The page's theme: X's light is white; its dim and lights-out are dark.
  const theme = () => {
    const m = /\d+/g, c = (getComputedStyle(document.body).backgroundColor.match(m) || [0, 0, 0]).map(Number);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 140 ? "light" : "dark";
  };

  function logoOrMark(src, label, cls) {
    if (src) { const i = el("img", cls); i.src = src; i.alt = ""; i.width = i.height = 40; return i; }
    return el("span", "mark", (label || "?").replace(/^[@$]/, "").slice(0, 3));
  }

  function render(card, key) {
    const v = view(card), host = el("div"), root = host.attachShadow({ mode: "closed" });
    host.id = HOST_ID; host.dataset.key = key;
    const box = el("section", "card " + theme());
    box.setAttribute("aria-label", "Lumeo Copycat radar");
    const top = el("div", "top");
    if (card.found) top.append(logoOrMark(v.logo, v.title, "logo"));
    const who = el("div", "who");
    who.append(el("div", "name", v.title), ...(v.symbol ? [el("div", "sym", v.symbol)] : []));
    top.append(who, el("span", "badge " + v.tone, v.badge));
    box.append(top, el("p", "reason", v.reason));
    if (v.looks) {
      const pair = el("div", "pair");
      pair.append(logoOrMark(v.logo, v.title, "logo"), el("span", "eq", "="), logoOrMark(v.original && v.original.logo, v.original && v.original.label, "logo"), el("span", "looks", v.looks));
      box.append(pair);
    }
    const row = el("div", "row");
    for (const l of v.links) { const a = el("a", "", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer"; row.append(a); }
    const foot = el("span", "foot");
    foot.append("Lumeo Copycat radar. A flag is not proof. ");
    const off = el("button", "", "Turn off");
    off.type = "button";
    off.addEventListener("click", () => chrome.storage.local.set({ enabled: false }));
    foot.append(off);
    row.append(foot);
    box.append(row);
    const style = el("style"); style.textContent = css();
    root.append(style, box);
    return host;
  }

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
    anchor.insertAdjacentElement("afterend", render(card, key));
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(tick, 250); };

  chrome.storage.local.get("enabled").then((s) => { enabled = s.enabled !== false; schedule(); });
  chrome.storage.onChanged.addListener((c) => { if (c.enabled) { enabled = c.enabled.newValue !== false; schedule(); } });
  // X changes the page without reloading it: look again when the page or the address changes.
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
})();
