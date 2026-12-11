import { asJSON, persistent } from "#stores/persistent.ts";
import { isRecord, stringSet } from "#lib/json.ts";
import { includes } from "#lib/text.ts";
import type { Kind } from "./card-parts.tsx";

/** Every tag the types carry, in first-seen order. */
export const tagsOf = <T>(types: T[], tags: (type: T) => string[]) => [
  ...new Set(types.flatMap(tags)),
];

const allOpen = { node: true, group: true, mark: true };
export const none: ReadonlySet<string> = new Set();

/** The search, the sections shown (a collapsed one counts as a filter), each section's tags. */
export type SchemaFilters = {
  query: string;
  open: Record<Kind, boolean>;
  nodes: ReadonlySet<string>;
  marks: ReadonlySet<string>;
  groups: ReadonlySet<string>;
};
export const noFilters: SchemaFilters = {
  query: "",
  open: allOpen,
  nodes: none,
  marks: none,
  groups: none,
};

// Saved: created by the Schema as it mounts, so every editor's Schema reads the same. A tag no
// schema of this one has is left out (`pressedIn`).
export const createSchemaFilters = () =>
  persistent(
    "wordgard-devtools:schema-filters",
    noFilters,
    asJSON(
      (json): SchemaFilters => {
        if (!isRecord(json)) return noFilters;
        const open = isRecord(json.open) ? json.open : {};
        return {
          query: typeof json.query == "string" ? json.query : "",
          open: {
            node: open.node !== false,
            mark: open.mark !== false,
            group: open.group !== false,
          },
          nodes: stringSet(json.nodes),
          marks: stringSet(json.marks),
          groups: stringSet(json.groups),
        };
      },
      (filters) => ({
        ...filters,
        nodes: [...filters.nodes],
        marks: [...filters.marks],
        groups: [...filters.groups],
      })
    )
  );

/** The pressed tags among those shown. */
export const pressedIn = (pressed: ReadonlySet<string>, tags: string[]): ReadonlySet<string> =>
  new Set(tags.filter((tag) => pressed.has(tag)));

/** A section's tags, those of them pressed, the types it shows, and how many it has. */
export type FilteredSection = {
  tags: string[];
  pressed: ReadonlySet<string>;
  shown: unknown[];
  count: number;
};

/** A section's tags, those of them pressed, and the types it shows. */
export const filterSection = <T extends { name: string }>(
  types: T[],
  tags: (type: T) => string[],
  query: string,
  pressed: ReadonlySet<string>
) => {
  const all = tagsOf(types, tags);
  const shownTags = pressedIn(pressed, all);
  return {
    tags: all,
    pressed: shownTags,
    shown: matching(types, tags, query, shownTags),
    count: types.length,
  };
};

/** The types whose name holds the query, with every tag pressed. */
export const matching = <T extends { name: string }>(
  types: T[],
  tags: (type: T) => string[],
  query: string,
  pressed: ReadonlySet<string>
) =>
  types.filter(
    (type) =>
      includes(type.name, query) &&
      tags(type).filter((tag) => pressed.has(tag)).length == pressed.size
  );

/** Something is filtered out: a query, a pressed tag, or a collapsed section. */
export const isFiltered = (filters: SchemaFilters, sections: FilteredSection[]) =>
  filters.query != "" ||
  sections.some((section) => section.pressed.size > 0) ||
  !(filters.open.node && filters.open.group && filters.open.mark);
