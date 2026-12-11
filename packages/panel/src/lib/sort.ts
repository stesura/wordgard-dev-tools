const compare = (x: number | string, y: number | string) =>
  typeof x == "number" && typeof y == "number" ? x - y : String(x).localeCompare(String(y));

/** Rows sorted by `value`: those without one last either way, ties in `index` order. */
export const sortRows = <T extends { index: number }>(
  rows: T[],
  value: (row: T) => number | string | null,
  descending: boolean
) =>
  rows.toSorted((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null || y == null) return x == y ? a.index - b.index : x == null ? 1 : -1;
    return (descending ? compare(y, x) : compare(x, y)) || a.index - b.index;
  });
