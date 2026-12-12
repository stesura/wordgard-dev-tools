import * as wordgardDoc from "wordgard/doc";
import * as wordgardEditor from "wordgard/editor";
import * as wordgardState from "wordgard/state";

// Wordgard's objects by what they are, not their insides: a mark type's fields, its default mark
// pointing back at it ("[Circular]"), its functions, say nothing a reader looks for.

const isObject = (value: unknown): value is object => typeof value == "object" && value != null;

/** A class of a namespace by its path; undefined where this Wordgard doesn't have it. */
const classAt = (from: unknown, keys: string[]) => {
  const found = keys.reduce<unknown>(
    (value, key) =>
      isObject(value) || typeof value == "function" ? Reflect.get(value, key) : undefined,
    from
  );
  return typeof found == "function" ? found : undefined;
};

const nameOf = (value: object): string | null =>
  "name" in value && typeof value.name == "string" && value.name ? value.name : null;

/**
 * A tag, leaf or mark: its type's name when it's its type's default, one with no parameter or
 * marks of its own (as a schema element gives a type). Otherwise false: it's walked, its
 * parameter, marks or value shown.
 */
const defaultOf = (value: object) =>
  "type" in value &&
  isObject(value.type) &&
  "default" in value.type &&
  value.type.default === value &&
  nameOf(value.type);

/** What it's called: a name, null for none (`[GardState]`), false when it isn't named at all. */
type Name = (value: object) => string | null | false;

// What each is called, by Wordgard's own names.
const KINDS: [from: unknown, path: string, name?: Name][] = [
  [wordgardDoc, "Plot.Type"],
  [wordgardDoc, "Plot.Tag", defaultOf],
  [wordgardDoc, "Leaf.Type"],
  [wordgardDoc, "Leaf", defaultOf],
  [wordgardDoc, "Mark.Type"],
  [wordgardDoc, "Mark", defaultOf],
  [wordgardDoc, "Node.Group"],
  [wordgardDoc, "Node.Role"],
  [wordgardDoc, "Schema", () => null],
  [wordgardState, "GardState.Facet"],
  [wordgardState, "GardState.Field.Derived"],
  [wordgardState, "GardState.Field"],
  [wordgardState, "GardState.Compartment"],
  [wordgardState, "Transaction.Effect.Type"],
  [wordgardState, "Transaction.Annotation.Type"],
  [wordgardState, "GardState", () => null],
  [wordgardEditor, "Wordgard", () => null],
];

type Kind = { is: (value: object) => boolean; path: string; name: Name };
let kinds: Kind[] | null = null;

/**
 * A Wordgard object as `[Mark.Type Strong]`, `[GardState.Facet]` (without a name), or null when
 * it's none.
 */
export const wordgardObject = (value: unknown): string | null => {
  if (!isObject(value)) return null;
  // Plain JSON, most of what's copied: none of Wordgard's.
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === Array.prototype || proto === null) return null;
  kinds ??= KINDS.flatMap(([from, path, name = nameOf]) => {
    const found = classAt(from, path.split("."));
    return found ? [{ is: (value: object) => value instanceof found, path, name }] : [];
  });
  for (const { is, path, name } of kinds)
    if (is(value)) {
      const named = name(value);
      if (named === false) return null;
      return named ? `[${path} ${named}]` : `[${path}]`;
    }
  return null;
};
