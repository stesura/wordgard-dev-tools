/** The ids with `id` opened if closed, closed if open. */
export const toggled = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
};

/**
 * A tree's keys, as in the ARIA tree pattern: Up, Down, Home and End move; Right opens a closed
 * line or goes to its first child; Left closes an open one or goes to its parent. A handled key's
 * default is prevented.
 */
export const treeKey = <L extends { id: string; collapsed: boolean }>(
  event: { key: string; preventDefault: () => void },
  lines: readonly L[],
  focused: string | null,
  {
    folder,
    parent,
    toggle,
    focus,
  }: {
    folder: (line: L) => boolean;
    /** Its parent's id; null on a top line. */
    parent: (line: L) => string | null;
    toggle: (id: string) => void;
    focus: (line: L, position: number) => void;
  }
) => {
  const position = lines.findIndex((line) => line.id == focused);
  const line = lines[position];
  const go = (to: number) => {
    const at = Math.max(0, Math.min(lines.length - 1, to));
    const target = lines[at];
    if (target) focus(target, at);
  };
  const moves: Partial<Record<string, number>> = {
    ArrowDown: position + 1,
    ArrowUp: position - 1,
    Home: 0,
    End: lines.length - 1,
  };
  const target = moves[event.key];
  if (target != null) {
    event.preventDefault();
    go(target);
  } else if (line && event.key == "ArrowRight" && folder(line)) {
    event.preventDefault();
    if (line.collapsed) toggle(line.id);
    else go(position + 1);
  } else if (line && event.key == "ArrowLeft") {
    event.preventDefault();
    if (folder(line) && !line.collapsed) toggle(line.id);
    else {
      const id = parent(line);
      const at = id == null ? -1 : lines.findIndex((other) => other.id == id);
      if (at >= 0) go(at);
    }
  }
};
