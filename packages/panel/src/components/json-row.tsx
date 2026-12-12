import { cn } from "cn";
import { TreeRow } from "./tree-row.tsx";
import type { Line } from "#lib/json-lines.ts";

const valueColour: Record<Line["type"], string> = {
  string: "text-green-700 dark:text-green-400",
  number: "text-amber-700 dark:text-amber-400",
  boolean: "text-violet-700 dark:text-violet-300",
  null: "text-muted-foreground",
  bracket: "text-muted-foreground",
};

/** A line of JSON in a tree: its key, its value or brackets, what a closed one holds. */
export const JsonRow = ({
  prefix,
  data,
  line,
  start,
  selected,
  focused,
  match,
  onToggle,
}: {
  /** Before the line's id in the row's element id: unique in the panel. */
  prefix: string;
  /** The `data-` attribute carrying the line's id, as the tree's `data`. */
  data: string;
  line: Line;
  start: number;
  selected: boolean;
  focused: boolean;
  /** A search match's tint, in place of the selection's. */
  match: string;
  onToggle: (id: string) => void;
}) => {
  return (
    <TreeRow
      id={`${prefix}-${line.id}`}
      data={data}
      line={line}
      folder={line.kind == "open" && line.size > 0}
      start={start}
      selected={selected}
      // The cursor, inside a selected object too.
      focused={focused}
      match={match}
      onToggle={onToggle}
    >
      {line.key != null && (
        <span className="text-sky-700 dark:text-sky-400">{JSON.stringify(line.key)}:</span>
      )}
      <span className={cn("truncate", valueColour[line.type])}>{line.text}</span>
      {line.collapsed && (
        <span className="text-muted-foreground">
          {line.size} {line.text.startsWith("[") ? "item" : "key"}
          {line.size == 1 ? "" : "s"}
        </span>
      )}
    </TreeRow>
  );
};
