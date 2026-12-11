import { cn } from "cn";
import type { ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "#icons";

// The chevron's target is 24 × 24 (WCAG 2.5.8): the row is its height.
export const ROW = 24;
const INDENT = 14;

/** A row of a virtualized tree: its place, its tint and focus bar, its chevron, then `children`. */
export const TreeRow = ({
  id,
  data,
  line,
  folder,
  start,
  selected,
  focused,
  match,
  onToggle,
  children,
}: {
  /** The element's id, for `aria-activedescendant`. */
  id: string;
  /** The `data-` attribute that carries the line's id: `dom` sets `data-dom`. */
  data: string;
  line: { id: string; depth: number; position: number; siblings: number; collapsed: boolean };
  folder: boolean;
  start: number;
  /** Tinted. */
  selected: boolean;
  /** The bar: the tint alone is 1.1:1. */
  focused: boolean;
  /** A search match's tint, in place of the selection's. */
  match: string;
  onToggle: (id: string) => void;
  children: ReactNode;
}) => {
  // Named first: the React Compiler doesn't take a template literal as a computed key.
  const attribute = `data-${data}`;
  return (
    <div
      {...{ [attribute]: line.id }}
      id={id}
      role="treeitem"
      aria-level={line.depth + 1}
      aria-posinset={line.position}
      aria-setsize={line.siblings}
      aria-expanded={folder ? !line.collapsed : undefined}
      aria-selected={selected}
      className={cn(
        "absolute inset-x-0 top-0 flex cursor-default items-center gap-1 pr-2 font-mono text-xs whitespace-nowrap ring-inset",
        match || (selected && "bg-accent"),
        // Wider under a match's inset outline, which covers its first 2px.
        focused &&
          (match
            ? "shadow-[inset_5px_0_0_var(--color-ring)]"
            : "shadow-[inset_3px_0_0_var(--color-ring)]")
      )}
      style={{
        height: ROW,
        transform: `translateY(${start}px)`,
        paddingLeft: line.depth * INDENT,
      }}
    >
      {/* The target, empty on a leaf (for the alignment), for the mouse: out of the item's name
        (aria-expanded says it). -mr-1 takes back the row's gap: the
        icon, centred, already stands 6px off the text. */}
      <span className="-mr-1 flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3">
        {folder && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            aria-label={line.collapsed ? "Expand" : "Collapse"}
            className="flex size-6 cursor-pointer items-center justify-center"
            // Hidden: never focused (focus stays on the tree).
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              onToggle(line.id);
            }}
          >
            {line.collapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
          </button>
        )}
      </span>
      {children}
    </div>
  );
};
