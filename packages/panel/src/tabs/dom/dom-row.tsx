import { cn } from "cn";
import { Tag } from "#components/ui/badge";
import { TreeRow } from "#components/tree-row";
import { hue, typeColour } from "#lib/colours.ts";
import type { Line } from "./dom-lines.ts";

export const Row = ({
  line,
  start,
  focused,
  match,
  onToggle,
}: {
  line: Line;
  start: number;
  focused: boolean;
  /** A search match's tint, in place of the focus's. */
  match: string;
  onToggle: (id: string) => void;
}) => {
  const { node } = line;
  return (
    <TreeRow
      id={`view-${line.id || "root"}`}
      data="dom"
      line={line}
      folder={node.children.length > 0}
      start={start}
      selected={focused}
      focused={focused}
      match={match}
      onToggle={onToggle}
    >
      {node.kind == "text" ? (
        <>
          <span className="truncate text-green-700 dark:text-green-400">
            {JSON.stringify(node.text)}
          </span>
          {node.pos != null && <span className="text-muted-foreground">pos {node.pos}</span>}
        </>
      ) : (
        <>
          {/* Long attribute lists are cut, not the node's badges after them. */}
          <span className="min-w-0 truncate text-sky-700 dark:text-sky-400">
            &lt;{node.tag}
            {node.attrs.length > 0 && (
              <span className="text-muted-foreground">
                {node.attrs.map(([name, value]) => ` ${name}="${value}"`).join("")}
              </span>
            )}
            &gt;
          </span>
          {node.node && (
            <Tag className={cn("shrink-0", typeColour)} style={hue("node", node.node.name)}>
              {node.node.name} {node.node.from}–{node.node.to}
            </Tag>
          )}
          {node.chrome && <Tag className="shrink-0">chrome</Tag>}
        </>
      )}
    </TreeRow>
  );
};
