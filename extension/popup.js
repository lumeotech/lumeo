const { PALETTE, BADGE } = LumeoWidget;
const p = PALETTE.dark;
for (const [k, v] of Object.entries({ bg: p.bg, line: p.line, text: p.text, muted: p.muted, link: p.link, chip: p.chip })) document.documentElement.style.setProperty("--" + k, v);

const on = document.getElementById("on"), list = document.getElementById("list"), empty = document.getElementById("empty");
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

async function draw() {
  const { enabled, recent = [] } = await chrome.storage.local.get(["enabled", "recent"]);
  on.checked = enabled !== false;
  list.replaceChildren(...recent.map((r) => {
    const tone = r.found ? r.call : "none", [bg, fg] = BADGE.dark[tone] || BADGE.dark.none;
    const li = el("li"), who = el("div", "who"), badge = el("span", "badge", r.found ? r.label : "Not checked yet");
    badge.style.background = bg; badge.style.color = fg; badge.className += " " + tone;
    who.append(el("div", "h", "@" + r.handle), el("div", "s", r.found ? (r.original ? "Looks like " + r.original : r.name || r.symbol) : "No launch on record"));
    li.append(who, badge);
    return li;
  }));
  empty.hidden = recent.length > 0;
}
on.addEventListener("change", () => chrome.storage.local.set({ enabled: on.checked }));
document.getElementById("clear").addEventListener("click", () => chrome.storage.local.set({ recent: [] }));
chrome.storage.onChanged.addListener(draw);
draw();
