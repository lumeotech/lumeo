/**
 * Undo and redo for the editor. Documents are immutable, so history is a list of past states. Changes that belong
 * together (a drag, typing in a field) pass the same `group` key and become one step.
 */
export type History<T> = { past: T[]; present: T; future: T[]; group: string | null };

export const MAX_HISTORY = 200;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], group: null });

/** Records `next` as the new present. With the same `group` as the last change, it replaces that step instead. */
export function commit<T>(h: History<T>, next: T, group: string | null = null): History<T> {
  if (next === h.present) return h;
  if (group && group === h.group) return { ...h, present: next, future: [] };
  const past = [...h.past, h.present];
  return { past: past.length > MAX_HISTORY ? past.slice(past.length - MAX_HISTORY) : past, present: next, future: [], group };
}

/** Closes the current group, so the next change is its own step (end of a drag). */
export const seal = <T>(h: History<T>): History<T> => (h.group ? { ...h, group: null } : h);

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], group: null };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), group: null };
}

export const canUndo = (h: History<unknown>) => h.past.length > 0;
export const canRedo = (h: History<unknown>) => h.future.length > 0;
