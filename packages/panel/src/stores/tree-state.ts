import { atom } from "nanostores";
import { toggled, without } from "#lib/sets.ts";

/** Where a tree keeps an item: the selection, the tab stop. */
export type Cursor = { get: () => string | null; set: (id: string) => void };

/**
 * A tree's closed items. A cursor inside an item that closes moves onto it, so it stays shown.
 * `ancestorsOf`: an item's ancestors' ids, outermost first.
 */
export const createTreeState = (ancestorsOf: (id: string) => string[], cursors: Cursor[]) => {
  const collapsed = atom<ReadonlySet<string>>(new Set());
  const moveCursors = (to: (id: string) => string | undefined) => {
    for (const cursor of cursors) {
      const id = cursor.get();
      const next = id == null ? undefined : to(id);
      if (next != null && next != id) cursor.set(next);
    }
  };
  return {
    collapsed,
    toggle: (id: string) => {
      const closing = !collapsed.get().has(id);
      collapsed.set(toggled(collapsed.get(), id));
      if (closing) moveCursors((at) => (ancestorsOf(at).includes(id) ? id : undefined));
    },
    expandAll: () => collapsed.set(new Set()),
    /** Closes `folders`: a cursor goes to its outermost closed ancestor. */
    collapseAll: (folders: string[]) => {
      const next = new Set(folders);
      collapsed.set(next);
      moveCursors((at) => ancestorsOf(at).find((id) => next.has(id)));
    },
    /** Opens the items holding `id`; returns the closed items after. */
    openTo: (id: string) => {
      const next = without(collapsed.get(), ancestorsOf(id));
      collapsed.set(next);
      return next;
    },
  };
};
