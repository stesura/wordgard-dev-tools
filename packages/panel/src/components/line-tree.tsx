import { cn } from "cn";
import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from "react";

/** The line id on the row holding the target, from its `data-` attribute. */
const lineId = (target: EventTarget, attribute: string) =>
  target instanceof Element
    ? (target.closest(`[${attribute}]`)?.getAttribute(attribute) ?? null)
    : null;

/**
 * A virtualized tree of lines (WAI-ARIA tree, focus by `aria-activedescendant`): the scroller,
 * then the rows in view. A click tells the id of the line it's on, or null.
 */
export const LineTree = <L,>({
  ref,
  label,
  activeId,
  data,
  height,
  indices,
  lines,
  className,
  onKeyDown,
  onContextMenu,
  onLine,
  onLineDoubleClick,
  row,
}: {
  ref: Ref<HTMLDivElement>;
  label: string;
  /** The element id of the focused line, when it's drawn. */
  activeId: string | undefined;
  /** The `data-` attribute carrying a row's line id: `dom` for `data-dom`. */
  data: string;
  height: number;
  /** The lines drawn: those in view, and some either side. */
  indices: number[];
  lines: readonly L[];
  className?: string;
  onKeyDown: (event: KeyboardEvent) => void;
  onContextMenu: (event: MouseEvent) => void;
  onLine: (id: string | null) => void;
  onLineDoubleClick?: (id: string) => void;
  row: (line: L, index: number) => ReactNode;
}) => {
  // Named first: the React Compiler doesn't take a template literal in an inner function.
  const attribute = `data-${data}`;
  return (
    <div
      ref={ref}
      role="tree"
      aria-label={label}
      tabIndex={0}
      aria-activedescendant={activeId}
      onKeyDown={onKeyDown}
      onContextMenu={onContextMenu}
      onClick={(event) => onLine(lineId(event.target, attribute))}
      onDoubleClick={
        onLineDoubleClick &&
        ((event) => {
          const id = lineId(event.target, attribute);
          if (id != null) onLineDoubleClick(id);
        })
      }
      className={cn(
        "relative min-h-0 flex-1 overflow-auto outline-none focus-visible:ring-1 focus-visible:ring-ring",
        className
      )}
    >
      <div style={{ height }}>
        {indices.map((index) => {
          const line = lines[index];
          return line === undefined ? null : row(line, index);
        })}
      </div>
    </div>
  );
};
