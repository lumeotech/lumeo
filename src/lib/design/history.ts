/**
 * Undo and redo for the editor. Documents are immutable, so history is a list of past states. Changes that belong
 * together (a drag, typing in a field) pass the same `group` key and become one step. Each step keeps a name
 * ("Move Headline"), so the undo button and the note after Ctrl Z say what they undo.
 */
export type History<T> = {
  past: T[];
  present: T;
  future: T[];
  group: string | null;
  /** names[i] is the step that turned past[i] into the next state; futureNames[i] the step that redo i replays. */
  names: string[];
  futureNames: string[];
};

export const MAX_HISTORY = 200;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], group: null, names: [], futureNames: [] });

/** Records `next` as the new present. With the same `group` as the last change, it replaces that step instead. */
export function commit<T>(h: History<T>, next: T, group: string | null = null, name = "Edit"): History<T> {
  if (next === h.present) return h;
  const names = h.names ?? [];
  // A group keeps the name of its step; one that started with a no-op ("Edit") takes the first real name.
  if (group && group === h.group) {
    const kept = names.length && names[names.length - 1] === "Edit" && name !== "Edit" ? [...names.slice(0, -1), name] : names;
    return { ...h, present: next, future: [], futureNames: [], names: kept };
  }
  const past = [...h.past, h.present];
  const nm = [...names, name];
  const cut = past.length > MAX_HISTORY ? past.length - MAX_HISTORY : 0;
  return { past: past.slice(cut), present: next, future: [], group, names: nm.slice(cut), futureNames: [] };
}

/** Closes the current group, so the next change is its own step (end of a drag). */
export const seal = <T>(h: History<T>): History<T> => (h.group ? { ...h, group: null } : h);

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  const names = h.names ?? [];
  return {
    past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], group: null,
    names: names.slice(0, -1), futureNames: [names[names.length - 1] ?? "Edit", ...(h.futureNames ?? [])],
  };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  const fn = h.futureNames ?? [];
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), group: null, names: [...(h.names ?? []), fn[0] ?? "Edit"], futureNames: fn.slice(1) };
}

export const canUndo = (h: History<unknown>) => h.past.length > 0;
export const canRedo = (h: History<unknown>) => h.future.length > 0;
/** The name of the step Ctrl Z would undo, or null. */
export const undoName = (h: History<unknown>) => (h.past.length ? h.names?.[h.names.length - 1] ?? "Edit" : null);
/** The name of the step redo would replay, or null. */
export const redoName = (h: History<unknown>) => (h.future.length ? h.futureNames?.[0] ?? "Edit" : null);
