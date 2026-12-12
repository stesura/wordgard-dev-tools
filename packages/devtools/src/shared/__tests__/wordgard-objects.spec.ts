import { expect, it } from "vitest";
import { Wordgard } from "wordgard/editor";
import { Leaf, Mark, Node, Plot } from "wordgard/doc";
import { basicSchema } from "wordgard/schema";
import { GardState } from "wordgard/state";
import { toSafe } from "../values.ts";
import { wordgardObject } from "../wordgard-objects.ts";

const Note = Mark.Type.define<string>("Note", { shape: { element: "span" } });
const Section = Plot.Type.define<number>("Section", {
  blockContent: Node.Group.Block,
  defaultParam: 1,
  shape: { element: "section" },
});

it("names Wordgard's types and objects by what they are", () => {
  const facet = GardState.Facet.define<number>({ name: "size" });
  expect(wordgardObject(Note)).toBe("[Mark.Type Note]");
  expect(wordgardObject(Section)).toBe("[Plot.Type Section]");
  expect(wordgardObject(facet)).toBe("[GardState.Facet size]");
  expect(wordgardObject(GardState.Facet.define())).toBe("[GardState.Facet]");
  expect(wordgardObject(GardState.create({ config: basicSchema() }))).toBe("[GardState]");
  // Plain JSON: none of Wordgard's.
  expect(wordgardObject({ name: "x" })).toBeNull();
  expect(wordgardObject([1])).toBeNull();
});

it("names a tag or mark only as its type's default, else walks it", () => {
  expect(wordgardObject(Section.default)).toBe("[Plot.Tag Section]");
  // A parameter of its own: shown, not named.
  expect(wordgardObject(Section.of(2))).toBeNull();
  expect(toSafe(Section.of(2))).toMatchObject({ type: "Section", param: 2 });
  expect(wordgardObject(Note.of("a comment"))).toBeNull();
  expect(wordgardObject(Leaf.text("hi"))).toBeNull();
});

it("leaves an editor out", () => {
  const wg = Wordgard.create({ parent: document.body, doc: "<p>Hi</p>", config: basicSchema() });
  expect(toSafe({ view: wg })).toEqual({ view: "[Wordgard]" });
  wg.dom.remove();
});
