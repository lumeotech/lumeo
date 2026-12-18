const { PALETTE, TONE } = LumeoWidget;
const p = PALETTE.dark;
for (const [k, v] of Object.entries({ bg: p.bg, line: p.line, text: p.text, muted: p.muted, link: p.link, chip: p.chip })) document.documentElement.style.setProperty("--" + k, v);

const on = document.getElementById("on"), list = document.getElementById("list"), empty = document.getElementById("empty");
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

async function draw() {
  const { enabled, recent = [] } = await chrome.storage.local.get(["enabled", "recent"]);
  on.checked = enabled !== false;
  list.replaceChildren(...recent.map((r) => {
    // Accounts have a handle; trading-page results have a contract and the API's own call names.
    const checked = r.found && r.call, tone = checked ? (r.call === "unconfirmed" ? "unclear" : r.call) : "none";
    const li = el("li"), who = el("div", "who"), dot = el("span", "dot");
    dot.style.background = TONE.dark[tone];
    const title = r.handle ? "@" + r.handle : r.key.slice(0, 6) + "\u2026" + r.key.slice(-4);
    const sub = checked ? (r.original ? "Copy of " + r.original : r.label) : r.status === "unknown" ? "Not on the radar" : "Not checked yet";
    who.append(el("div", "h", title), el("div", "s", sub));
    li.append(dot, who);
    return li;
  }));
  empty.hidden = recent.length > 0;
}
on.addEventListener("change", () => chrome.storage.local.set({ enabled: on.checked }));
document.getElementById("clear").addEventListener("click", () => chrome.storage.local.set({ recent: [] }));
chrome.storage.onChanged.addListener(draw);
draw();
