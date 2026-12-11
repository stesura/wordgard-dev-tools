/** In the selected editor: its document, its state (any update), its configuration, its log. */
export type Change = "doc" | "state" | "config" | "log";
// The order listeners hear them in, within a frame.
const CHANGES: readonly Change[] = ["doc", "log", "config", "state"];

export type Changes = {
  on: (change: Change, listener: (id: number) => void) => () => void;
  /** Queues changes for the next frame; no `changes`: every kind (a resume). */
  add: (...changes: Change[]) => void;
  /** Drops what's queued. */
  cancel: () => void;
};

/**
 * The selected editor's changes, coalesced per frame: a burst of updates refetches once. `flushed`
 * runs after the listeners, with what changed.
 */
export const createChanges = (
  selected: () => number | null,
  flushed: (changed: ReadonlySet<Change>) => void
): Changes => {
  const listeners: Record<Change, Set<(id: number) => void>> = {
    doc: new Set(),
    log: new Set(),
    config: new Set(),
    state: new Set(),
  };
  let frame: number | null = null;
  const changed = new Set<Change>();
  const schedule = () => {
    frame ??= requestAnimationFrame(() => {
      frame = null;
      const id = selected();
      for (const change of CHANGES) {
        if (id == null || !changed.has(change)) continue;
        for (const listener of listeners[change]) listener(id);
      }
      flushed(changed);
      changed.clear();
    });
  };
  return {
    on: (change, listener) => {
      listeners[change].add(listener);
      return () => {
        listeners[change].delete(listener);
      };
    },
    add: (...changes) => {
      for (const change of changes.length ? changes : CHANGES) changed.add(change);
      schedule();
    },
    cancel: () => {
      if (frame != null) cancelAnimationFrame(frame);
      frame = null;
      changed.clear();
    },
  };
};
