import { cn } from "cn";
import { useId, useState, type KeyboardEvent } from "react";
import { keepRowInView, useRows } from "#hooks/use-rows.ts";
import { copy } from "#lib/clipboard.ts";
import { centreRow } from "#lib/dom.ts";
import { json } from "#lib/json.ts";
import { ROOT, childOf, containers, flatten, keysOf, search } from "#lib/json-lines.ts";
import { selectedText } from "#lib/selected-text.ts";
import { toggled } from "#lib/sets.ts";
import { treeKey } from "#lib/tree.ts";
import { ExpandCollapse } from "./expand-collapse.tsx";
import { JsonRow } from "./json-row.tsx";
import { LineTree } from "./line-tree.tsx";
import { SearchBox, matchClass, useSearch } from "./search-box.tsx";
import { ROW } from "./tree-row.tsx";

/** Rows shown before the tree scrolls, unless it fills its parent. */
const ROWS = 16;

const ancestors = (id: string) => {
  const parts = id.split("/");
  return parts.slice(1).map((_, depth) => parts.slice(0, depth + 1).join("/"));
};

/**
 * A value as a tree of JSON lines, its objects and arrays closed but the outermost, searchable,
 * drawn only where in view. A value that is neither is its JSON, wrapped. Keyed by what it shows:
 * another value starts closed again.
 */
export const JsonView = ({
  value,
  label,
  fill = false,
}: {
  value: unknown;
  label: string;
  /** Takes its parent's height (a flex column's) instead of up to 16 rows. */
  fill?: boolean;
}) => {
  const prefix = useId();
  // Open by id: what a reload adds starts closed.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([ROOT]));
  const [focused, setFocused] = useState<string | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const all = containers(value);
  const lines = flatten(value, new Set(all.filter((id) => !open.has(id))));
  const { indices, height } = useRows(scroller, lines.length, ROW);

  const reveal = (id: string) => {
    const next = new Set([...open, ...ancestors(id)]);
    setOpen(next);
    setFocused(id);
    centreRow(
      scroller,
      flatten(value, new Set(all.filter((at) => !next.has(at)))).findIndex((line) => line.id == id),
      ROW
    );
  };
  const searching = useSearch(all.length ? (query) => search(value, query) : null, reveal);

  if (!all.length) return <pre className="whitespace-pre-wrap">{json(value)}</pre>;

  // Closing an object that holds the focused line moves focus to it.
  const toggle = (id: string) => {
    const closing = open.has(id);
    setOpen(toggled(open, id));
    if (closing && focused != null && (focused.startsWith(`${id}/`) || focused == `${id}#`))
      setFocused(id);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Copy: the focused line's value, as JSON, unless text is selected in the tree.
    const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase();
    if (shortcut == "c" && focused != null && !selectedText(event.currentTarget)) {
      event.preventDefault();
      void copy(
        JSON.stringify(keysOf(focused).reduce<unknown>(childOf, value), null, 2) ?? "undefined"
      );
      return;
    }
    treeKey(event, lines, focused, {
      folder: (line) => line.kind == "open" && line.size > 0,
      parent: (line) =>
        line.id == ROOT
          ? null
          : line.kind == "close"
            ? line.id.slice(0, -1)
            : line.id.replace(/\/[^/]*$/, ""),
      toggle,
      focus: (line, position) => {
        setFocused(line.id);
        keepRowInView(scroller, position, ROW);
      },
    });
  };

  const active = indices.some((index) => lines[index]?.id == focused) ? focused : null;
  return (
    <div className={cn("flex min-w-0 flex-col font-sans", fill && "min-h-0 flex-1")}>
      <div className="flex min-h-7 items-center gap-1">
        <SearchBox
          search={searching}
          label={`Search ${label}`}
          placeholder="Search keys and values"
        />
        <ExpandCollapse
          onExpand={() => setOpen(new Set(all))}
          onCollapse={() => setOpen(new Set([ROOT]))}
        />
      </div>
      <div
        className={cn("flex flex-col font-mono", fill && "min-h-0 flex-1")}
        style={fill ? undefined : { height: Math.min(lines.length, ROWS) * ROW }}
      >
        <LineTree
          ref={setScroller}
          label={label}
          activeId={active == null ? undefined : `${prefix}-${active}`}
          data="json"
          height={height}
          indices={indices}
          lines={lines}
          onKeyDown={onKeyDown}
          onContextMenu={() => {}}
          onLine={(id) => {
            if (id != null) setFocused(id);
          }}
          row={(line, index) => (
            <JsonRow
              key={line.id}
              prefix={prefix}
              data="json"
              line={line}
              start={index * ROW}
              selected={line.id == focused}
              focused={line.id == focused}
              match={matchClass(line.id, searching)}
              onToggle={toggle}
            />
          )}
        />
      </div>
    </div>
  );
};
