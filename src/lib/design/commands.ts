/**
 * Every action of the /design editor in one list: the keyboard, the command menu (Ctrl K), the right-click menu and the
 * shortcut sheet (?) all read it, so a shortcut is written once and two actions can never share one. The editor maps
 * each id to what it does; this file only knows names, groups and keys.
 *
 * A key combo is written "Ctrl+Shift+H": modifiers in the order Ctrl, Alt, Shift, then one key. Ctrl stands for Cmd on
 * a Mac. Letters are upper case, other keys are named as `comboOf` names them (ArrowUp, Delete, Enter, [, /, 0...).
 */

export type CommandGroup = "Tools" | "Edit" | "Object" | "View" | "Lumeo" | "File";

export type Command = {
  id: string;
  label: string;
  group: CommandGroup;
  /** Key combos that run it; the first one is shown. */
  keys?: string[];
  /** How the first combo is shown when the plain combo reads badly ("?" rather than "Shift+/"). */
  shown?: string;
  /** Extra words the command menu matches on. */
  words?: string;
  /** Left out of the command menu (nudges, Escape and other keys that only make sense on the keyboard). */
  hidden?: boolean;
};

export const COMMANDS: Command[] = [
  { id: "tool.select", label: "Move", group: "Tools", keys: ["V"], words: "select pointer" },
  { id: "tool.frame", label: "Frame", group: "Tools", keys: ["F"], words: "artboard board" },
  { id: "tool.rect", label: "Rectangle", group: "Tools", keys: ["R"], words: "shape box" },
  { id: "tool.ellipse", label: "Ellipse", group: "Tools", keys: ["O"], words: "shape circle oval" },
  { id: "tool.text", label: "Text", group: "Tools", keys: ["T"], words: "type words" },
  { id: "tool.hand", label: "Hand", group: "Tools", keys: ["H"], words: "pan move canvas" },
  { id: "insert.image", label: "Place image", group: "Tools", keys: ["Ctrl+Shift+K"], words: "picture photo upload" },
  { id: "insert.logo", label: "Place kit logo", group: "Tools", keys: ["L"], words: "brand mark" },

  { id: "edit.undo", label: "Undo", group: "Edit", keys: ["Ctrl+Z"] },
  { id: "edit.redo", label: "Redo", group: "Edit", keys: ["Ctrl+Shift+Z", "Ctrl+Y"] },
  { id: "edit.copy", label: "Copy", group: "Edit", keys: ["Ctrl+C"] },
  { id: "edit.cut", label: "Cut", group: "Edit", keys: ["Ctrl+X"] },
  { id: "edit.paste", label: "Paste", group: "Edit", keys: ["Ctrl+V"] },
  { id: "edit.pasteHere", label: "Paste here", group: "Edit", hidden: true },
  { id: "edit.duplicate", label: "Duplicate", group: "Edit", keys: ["Ctrl+D"] },
  { id: "edit.delete", label: "Delete", group: "Edit", keys: ["Delete", "Backspace"], shown: "Del" },
  { id: "edit.selectAll", label: "Select all", group: "Edit", keys: ["Ctrl+A"] },
  { id: "edit.rename", label: "Rename layer", group: "Edit", keys: ["F2"] },
  { id: "edit.escape", label: "Select parent", group: "Edit", keys: ["Escape"], shown: "Esc" },
  { id: "edit.enter", label: "Select children or edit text", group: "Edit", keys: ["Enter"] },
  { id: "edit.nudgeLeft", label: "Nudge left", group: "Edit", keys: ["ArrowLeft"], hidden: true },
  { id: "edit.nudgeRight", label: "Nudge right", group: "Edit", keys: ["ArrowRight"], hidden: true },
  { id: "edit.nudgeUp", label: "Nudge up", group: "Edit", keys: ["ArrowUp"], hidden: true },
  { id: "edit.nudgeDown", label: "Nudge down", group: "Edit", keys: ["ArrowDown"], hidden: true },
  { id: "edit.nudgeLeft10", label: "Nudge left 10", group: "Edit", keys: ["Shift+ArrowLeft"], hidden: true },
  { id: "edit.nudgeRight10", label: "Nudge right 10", group: "Edit", keys: ["Shift+ArrowRight"], hidden: true },
  { id: "edit.nudgeUp10", label: "Nudge up 10", group: "Edit", keys: ["Shift+ArrowUp"], hidden: true },
  { id: "edit.nudgeDown10", label: "Nudge down 10", group: "Edit", keys: ["Shift+ArrowDown"], hidden: true },

  { id: "object.group", label: "Group", group: "Object", keys: ["Ctrl+G"] },
  { id: "object.ungroup", label: "Ungroup", group: "Object", keys: ["Ctrl+Shift+G"] },
  { id: "object.autoLayout", label: "Add or remove auto layout", group: "Object", keys: ["Shift+A"], words: "stack row column" },
  { id: "object.front", label: "Bring to front", group: "Object", keys: ["Ctrl+Shift+]"] },
  { id: "object.forward", label: "Bring forward", group: "Object", keys: ["Ctrl+]"] },
  { id: "object.backward", label: "Send backward", group: "Object", keys: ["Ctrl+["] },
  { id: "object.back", label: "Send to back", group: "Object", keys: ["Ctrl+Shift+["] },
  { id: "object.hide", label: "Show or hide", group: "Object", keys: ["Ctrl+Shift+H"], words: "visible visibility" },
  { id: "object.lock", label: "Lock or unlock", group: "Object", keys: ["Ctrl+Shift+L"] },
  { id: "object.alignLeft", label: "Align left", group: "Object", keys: ["Alt+A"] },
  { id: "object.alignCenter", label: "Align horizontal centres", group: "Object", keys: ["Alt+H"] },
  { id: "object.alignRight", label: "Align right", group: "Object", keys: ["Alt+D"] },
  { id: "object.alignTop", label: "Align top", group: "Object", keys: ["Alt+W"] },
  { id: "object.alignMiddle", label: "Align vertical centres", group: "Object", keys: ["Alt+V"] },
  { id: "object.alignBottom", label: "Align bottom", group: "Object", keys: ["Alt+S"] },
  // No key: browsers keep Ctrl+Shift+C for their inspector.
  { id: "object.copyPng", label: "Copy as PNG", group: "Object", words: "clipboard image export" },

  { id: "view.zoomIn", label: "Zoom in", group: "View", keys: ["Ctrl+=", "="], shown: "Ctrl++" },
  { id: "view.zoomOut", label: "Zoom out", group: "View", keys: ["Ctrl+-", "-"], shown: "Ctrl+-" },
  { id: "view.zoom100", label: "Zoom to 100%", group: "View", keys: ["Shift+0"] },
  { id: "view.fit", label: "Zoom to fit", group: "View", keys: ["Shift+1", "Ctrl+0"] },
  { id: "view.selection", label: "Zoom to selection", group: "View", keys: ["Shift+2"] },
  { id: "view.rulers", label: "Show or hide rulers", group: "View", keys: ["Shift+R"] },
  { id: "view.safe", label: "Show or hide safe area", group: "View", keys: ["G"], words: "guides clear space" },
  { id: "view.panels", label: "Show or hide panels", group: "View", keys: ["Ctrl+\\"], words: "ui focus" },
  { id: "view.palette", label: "Command menu", group: "View", keys: ["Ctrl+K", "Ctrl+/"], words: "search actions" },
  { id: "view.shortcuts", label: "Keyboard shortcuts", group: "View", keys: ["Shift+/"], shown: "?", words: "help keys" },

  { id: "lumeo.autofix", label: "Auto-fix this frame", group: "Lumeo", keys: ["Shift+F"], words: "checks brand repair" },
  { id: "lumeo.formats", label: "Every size from this frame", group: "Lumeo", words: "adapt resize format square portrait story banner 1:1 4:5 9:16 16:9" },
  { id: "lumeo.write", label: "Write a post", group: "Lumeo", words: "sentence layout ai art director chain transaction agent batch week" },
  { id: "lumeo.templates", label: "Start from a template", group: "Lumeo", words: "ad templates" },
  { id: "lumeo.devices", label: "Put a screenshot in a device", group: "Lumeo", words: "mockup phone laptop browser screen app site" },
  { id: "lumeo.cards", label: "Make a card", group: "Lumeo", words: "pnl milestone stats recap leaderboard countdown partnership wrapped chart" },
  { id: "lumeo.languages", label: "Copy into other languages", group: "Lumeo", words: "translate language" },
  { id: "lumeo.voice", label: "Talk to edit", group: "Lumeo", keys: ["M"], shown: "Hold M", words: "voice speak say mic microphone command tell" },
  { id: "lumeo.rebrand", label: "Rebrand all designs", group: "Lumeo", words: "new kit logo colors font move every design old new" },
  { id: "lumeo.checks", label: "Brand checks", group: "Lumeo", words: "pass fail measured" },
  { id: "lumeo.look", label: "First look: what people see first", group: "Lumeo", words: "attention eye order heatmap saliency notice buried cta button logo compare" },
  { id: "lumeo.making", label: "Making-of: how this design was made", group: "Lumeo", words: "timelapse video steps history replay process speed" },
  { id: "lumeo.export", label: "Export", group: "Lumeo", keys: ["Ctrl+Shift+E"], words: "png svg video download" },

  { id: "file.open", label: "Open a .lumeo file", group: "File", keys: ["Ctrl+O"] },
  { id: "file.save", label: "Save as a .lumeo file", group: "File", keys: ["Ctrl+S"] },
];

const BY_ID = new Map(COMMANDS.map((c) => [c.id, c]));
export const commandById = (id: string) => BY_ID.get(id);

/** Keys named by their physical place, so Shift does not change them ("{" is still "["). */
const CODE_KEY: Record<string, string> = {
  BracketLeft: "[", BracketRight: "]", Backslash: "\\", Slash: "/", Equal: "=", Minus: "-", NumpadAdd: "=", NumpadSubtract: "-", Period: ".", Comma: ",",
};

/** The combo a keyboard event stands for, or null for a lone modifier. */
export function comboOf(e: { key: string; code?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): string | null {
  if (["Control", "Meta", "Alt", "Shift", "OS"].includes(e.key)) return null;
  let key: string;
  const code = e.code ?? "";
  if (/^[a-z]$/i.test(e.key)) key = e.key.toUpperCase();
  else if (/^Digit\d$/.test(code)) key = code.slice(5);
  else if (/^Numpad\d$/.test(code)) key = code.slice(6);
  else if (/^Key[A-Z]$/.test(code)) key = code.slice(3); // a letter typed with Alt on a Mac arrives as another character
  else if (CODE_KEY[code]) key = CODE_KEY[code];
  else if (e.key === " ") key = "Space";
  else if (e.key === "+") key = "=";
  else key = e.key;
  const mods = [(e.ctrlKey || e.metaKey) && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  return [...mods, key].join("+");
}

const KEY_TO_COMMAND = new Map<string, string>();
for (const c of COMMANDS) for (const k of c.keys ?? []) KEY_TO_COMMAND.set(k, c.id);

/** The command a combo runs, if any. */
export const commandForCombo = (combo: string | null) => (combo ? KEY_TO_COMMAND.get(combo) ?? null : null);

/** Every combo bound twice, for the tests: the list must stay empty. */
export function clashes(list: Command[] = COMMANDS): string[] {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const c of list) for (const k of c.keys ?? []) { if (seen.has(k)) out.push(`${k}: ${seen.get(k)} and ${c.id}`); else seen.set(k, c.id); }
  return out;
}

/** How a command's shortcut reads on screen, with ⌘ on a Mac. */
export function shownKeys(c: Command, mac = false): string {
  const raw = c.shown ?? c.keys?.[0] ?? "";
  return raw.split(/[+](?=.)/).map((p) => (p === "Ctrl" && mac ? "⌘" : p === "Alt" && mac ? "⌥" : p === "Shift" && mac ? "⇧" : p.replace(/^Arrow/, ""))).join(mac ? "" : " ");
}

/**
 * Ranks items for the command menu: every word of the query must start a word of the label (or its extra words), or
 * appear in it; earlier and whole-word hits rank higher. An empty query keeps the order given.
 */
export function rank<T>(items: T[], query: string, text: (t: T) => string): T[] {
  const q = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!q.length) return items;
  const scored: { t: T; s: number; i: number }[] = [];
  items.forEach((t, i) => {
    const hay = text(t).toLowerCase();
    const words = hay.split(/[^a-z0-9%.]+/).filter(Boolean);
    let s = 0;
    for (const part of q) {
      const wi = words.findIndex((w) => w.startsWith(part));
      if (wi >= 0) s += 10 - Math.min(wi, 8) + (words[wi] === part ? 2 : 0);
      else if (hay.includes(part)) s += 1;
      else return;
    }
    scored.push({ t, s, i });
  });
  return scored.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t);
}
