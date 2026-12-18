// The radar card, drawn the same way on x.com and on the trading terminals. It takes what LumeoWidget.view or tokenView
// returns and builds it with textContent (never HTML) inside a closed shadow root, so the page's styles cannot touch it and
// ours cannot touch the page. No prices, no charts, no buttons that trade: it says what the radar found and links to the case.
(function (root) {
  const { PALETTE, TONE } = root.LumeoWidget;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // The page's theme from its own background: light pages get the light card, dark ones the dark card.
  function pageTheme() {
    const c = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [0, 0, 0]).map(Number);
    const a = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [])[3];
    const bg = a !== undefined && Number(a) === 0 ? (getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g) || [0, 0, 0]).map(Number) : c;
    return 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 140 ? "light" : "dark";
  }

  function css() {
    const theme = (t) => {
      const p = PALETTE[t], k = TONE[t];
      const tones = Object.entries(k).map(([n, c]) => `.${t}.${n}{--tone:${c}}`).join("");
      return `.${t}{--bg:${p.bg};--text:${p.text};--muted:${p.muted};--link:${p.link};--chip:${p.chip}}${tones}`;
    };
    return `:host{all:initial;display:block}
${theme("dark")}${theme("light")}
.card{box-sizing:border-box;width:100%;max-width:560px;padding:14px;border-radius:5px;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.head{display:flex;align-items:center;gap:14px;min-width:0}
.logo{flex:none;width:44px;height:44px;border-radius:5px;object-fit:cover;background:var(--chip);box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--tone)}
.mark{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:5px;background:var(--chip);color:var(--muted);font:600 12px ui-monospace,monospace;box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--tone)}
.who{min-width:0;flex:1}
.title{font-size:16px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.status{display:flex;align-items:center;gap:6px;margin-top:2px;color:var(--muted);font-size:13px}
.dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--tone)}
.rows{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;margin:12px 0 0}
dt{color:var(--muted);font-size:12px;line-height:1.7}
dd{margin:0;min-width:0}
.orig{display:flex;align-items:center;gap:8px;font-weight:600}
.orig img,.orig .mini{flex:none;width:20px;height:20px;border-radius:4px;object-fit:cover;background:var(--chip)}
.orig .mini{display:grid;place-items:center;color:var(--muted);font:600 9px ui-monospace,monospace}
.why{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:0 14px;margin-top:10px}
a,button{min-height:36px;display:inline-flex;align-items:center;color:var(--link);font:600 14px system-ui,sans-serif;text-decoration:underline;text-underline-offset:2px;background:none;border:0;padding:0 2px;cursor:pointer}
a:focus-visible,button:focus-visible{outline:2px solid var(--link);outline-offset:2px;border-radius:2px}
.note{flex-basis:100%;margin:2px 0 0;color:var(--muted);font-size:12px}
.quiet{color:var(--muted);font-size:13px;font-weight:400}
.float{position:fixed;left:16px;bottom:52px;z-index:2147483000;width:min(320px,calc(100vw - 32px));box-shadow:0 8px 28px rgba(0,0,0,.35);border-radius:5px}
.spacer{margin-left:auto}`;
  }

  function logoOrMark(src, text, cls) {
    if (src) { const i = el("img", cls); i.src = src; i.alt = ""; i.width = i.height = cls === "logo" ? 44 : 20; return i; }
    return el("span", cls === "logo" ? "mark" : "mini", (text || "?").replace(/^[@$]/, "").slice(0, 3));
  }

  /**
   * vm: what view() or tokenView() returned. opts: { id, key, floating, onOff, onHide }.
   * Returns the host element, ready to insert.
   */
  function render(vm, opts) {
    const host = el("div"), shadow = host.attachShadow({ mode: "closed" });
    host.id = opts.id; host.dataset.key = opts.key;
    if (!opts.floating) host.style.cssText = "display:block;margin:12px 0";
    const box = el("section", `card ${pageTheme()} ${vm.tone}${opts.floating ? " float" : ""}`);
    box.setAttribute("aria-label", "Lumeo Copycat radar");
    const head = el("div", "head"), who = el("div", "who"), status = el("div", "status");
    status.append(el("span", "dot"), el("span", "", vm.status + (vm.subject ? " · " + vm.subject : "")));
    who.append(el("div", "title", vm.headline), status);
    head.append(logoOrMark(vm.logo, vm.subject || vm.headline, "logo"), who);
    box.append(head);

    const rows = el("dl", "rows");
    if (vm.original) {
      const v = el("div", "orig");
      v.append(logoOrMark(vm.original.logo, vm.original.label, "mini"), el("span", "", vm.original.label));
      rows.append(el("dt", "", "Original"), wrap(v));
    }
    rows.append(el("dt", "", "Why"), wrap(el("div", "why", vm.reason)));
    box.append(rows);

    const foot = el("div", "foot");
    for (const l of vm.links) { const a = el("a", "", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer"; foot.append(a); }
    // Quiet controls at the end of the row: Hide drops the card for this token, Turn off for good.
    const quiet = (label, fn, cls) => { const b = el("button", "quiet" + cls, label); b.type = "button"; b.addEventListener("click", fn); foot.append(b); };
    if (opts.onHide) { quiet("Hide", opts.onHide, " spacer"); quiet("Turn off", opts.onOff, ""); } else quiet("Turn off", opts.onOff, " spacer");
    foot.append(el("p", "note", "A call is not proof or advice. Check before acting."));
    box.append(foot);

    const style = el("style"); style.textContent = css();
    shadow.append(style, box);
    return host;
  }
  const wrap = (node) => { const d = el("dd"); d.append(node); return d; };

  root.LumeoCard = { render, pageTheme };
})(typeof globalThis !== "undefined" ? globalThis : this);
