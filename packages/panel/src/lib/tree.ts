/**
 * Where Down, Up, Home or End move to in a list of `length`, from `at` (-1 when nothing is
 * focused); null for another key. `clamped`: kept in the list, so Down from the last stays on it.
 */
export const listMove = (
  key: string,
  at: number,
  length: number,
  { clamped = false } = {}
): number | null => {
  const to = moveTo(key, at, length);
  return to != null && clamped ? Math.max(0, Math.min(length - 1, to)) : to;
};

const moveTo = (key: string, at: number, length: number) => {
  switch (key) {
    case "ArrowDown":
      return at + 1;
    case "ArrowUp":
      return at - 1;
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return null;
  }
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
  const target = listMove(event.key, position, lines.length);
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
