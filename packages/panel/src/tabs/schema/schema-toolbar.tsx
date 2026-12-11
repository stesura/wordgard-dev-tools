import type { SchemaInfo } from "@stesura/wordgard-dev-tools";
import { ClearFilters } from "#components/clear-filters";
import { FilterChip } from "#components/filter-chip";
import { SearchInput, searchRest, searchStrip } from "#components/search-box";
import type { Kind } from "./card-parts.tsx";

/** The Schema's header bar: the filter, clear, and the sections' counts, each opening its own. */
export const SchemaToolbar = ({
  schema,
  query,
  onQuery,
  onEmptyEscape,
  filtered,
  onClearAll,
  open,
  onToggleOpen,
}: {
  schema: SchemaInfo | null;
  query: string;
  onQuery: (query: string) => void;
  /** Escape in the emptied filter. */
  onEmptyEscape: () => void;
  filtered: boolean;
  onClearAll: () => void;
  open: Record<Kind, boolean>;
  onToggleOpen: (kind: Kind) => void;
}) => (
  <div className={searchStrip}>
    <h3 className="shrink-0 font-medium">Schema</h3>
    <SearchInput
      value={query}
      onChange={(event) => onQuery(event.target.value)}
      onKeyDown={(event) => {
        // Clears the filter first; once empty, closes the JSON.
        if (event.key != "Escape") return;
        if (query) onQuery("");
        else onEmptyEscape();
      }}
      aria-label="Filter the types"
      placeholder="Filter node types, mark types and groups"
    />
    {filtered && <ClearFilters onClick={onClearAll} />}
    {schema && (
      <span className={searchRest}>
        <FilterChip pressed={open.node} onPressedChange={() => onToggleOpen("node")}>
          {schema.nodes.length} nodes
        </FilterChip>
        <FilterChip pressed={open.mark} onPressedChange={() => onToggleOpen("mark")}>
          {schema.marks.length} marks
        </FilterChip>
        <FilterChip pressed={open.group} onPressedChange={() => onToggleOpen("group")}>
          {schema.groups.length} groups
        </FilterChip>
      </span>
    )}
  </div>
);
