/** The set without `values`: the same set when it held none of them. */
export const without = <T>(set: ReadonlySet<T>, values: Iterable<T>): ReadonlySet<T> => {
  const next = new Set(set);
  for (const value of values) next.delete(value);
  return next.size == set.size ? set : next;
};

/** The set with `value` added, or removed if it was there. */
export const toggled = <T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};
