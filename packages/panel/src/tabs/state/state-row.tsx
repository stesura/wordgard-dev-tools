import { cn } from "cn";
import { TreeRow } from "#components/tree-row";
import type { Line } from "./json-lines.ts";

const valueColour: Record<Line["type"], string> = {
  string: "text-green-700 dark:text-green-400",
  number: "text-amber-700 dark:text-amber-400",
  boolean: "text-violet-700 dark:text-violet-300",
  null: "text-muted-foreground",
  bracket: "text-muted-foreground",
};

export const Row = ({
  line,
  start,
  selected,
  focused,
  match,
  onToggle,
}: {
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
      id={`state-${line.id}`}
      data="line"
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
          {line.size} {line.text.startsWith("[") ? "items" : "keys"}
        </span>
      )}
    </TreeRow>
  );
};
