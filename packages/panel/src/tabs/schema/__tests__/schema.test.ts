import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Node, Schema } from "wordgard/doc";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { GardState } from "wordgard/state";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";
import { card, Callout, setup, section, toggle, cleanup, live } from "./schema-fixture.ts";

afterEach(cleanup);

it("shows the node and mark types", async () => {
  const paragraph = await setup();
  expect(paragraph.textContent).toContain("textblock");
  expect(paragraph.textContent).toContain("inline: any");
  expect(paragraph.textContent).toContain("<p>");
  expect(card("mark-Strong")?.textContent).toContain("goes onTextLineBreak");
});

it("filters the types, and follows a link to a type", async () => {
  await setup();
  const filter = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Filter the types']")
  );
  await userEvent.fill(filter, "Str");
  await until(() => !card("node-Paragraph"));
  expect(card("mark-Strong")).not.toBeNull();
  // The Strong card's link to Text clears the filter.
  [...(card("mark-Strong")?.querySelectorAll("button") ?? [])]
    .find((b) => b.textContent == "Text")
    ?.click();
  await until(() => card("node-Text") && card("node-Paragraph"));
});

it("reloads when the configuration changes", async () => {
  await setup();
  live.wg?.dispatch({ effects: GardState.appendConfig.of(GardState.schemaElement.of(Callout)) });
  await until(() => card("node-Callout"));
});

it("collapses nodes or marks, filters them by tag, and orders marks by rank", async () => {
  await setup();
  toggle(shadow(), "3 marks")?.click();
  await until(() => !card("mark-Strong") && card("node-Paragraph"));
  toggle(shadow(), "3 marks")?.click();
  await until(() => card("node-Paragraph") && card("mark-Strong"));

  const nodes = await until(() => section("Nodes"));
  toggle(nodes, "textblock")?.click();
  await until(() => !card("node-Text"));
  expect(
    [...nodes.querySelectorAll("[data-type^='node-']")].map((c) => c.getAttribute("data-type"))
  ).toEqual(["node-Paragraph", "node-Heading"]);
  toggle(nodes, "defining")?.click();
  await until(() => !card("node-Paragraph") && card("node-Heading"));

  const marks = await until(() => section("Marks"));
  const order = () =>
    [...marks.querySelectorAll("[data-type^='mark-']")].map((c) => c.getAttribute("data-type"));
  expect(order()).toEqual(["mark-Strong", "mark-Emphasis", "mark-Link"]);
  toggle(marks, "rank")?.click();
  await until(() => order()[0] == "mark-Link");
  expect(order()).toEqual(["mark-Link", "mark-Emphasis", "mark-Strong"]);
  toggle(marks, "inclusive")?.click();
  await until(() => !card("mark-Link"));
});

it("keeps both of two tags pressed in one go", async () => {
  await setup();
  const nodes = await until(() => section("Nodes"));
  // Both before React renders: the second must not start from the first's stale filters.
  toggle(nodes, "textblock")?.click();
  toggle(nodes, "defining")?.click();
  await until(() => !card("node-Paragraph") && card("node-Heading"));
  expect(toggle(nodes, "textblock")?.getAttribute("aria-pressed")).toBe("true");
  expect(toggle(nodes, "defining")?.getAttribute("aria-pressed")).toBe("true");
});

it("rings the card a link or a click lands on", async () => {
  await setup();
  [...(card("mark-Strong")?.querySelectorAll("button") ?? [])]
    .find((b) => b.textContent == "Text")
    ?.click();
  // And focused (a frame later): else that focus would select it again after the click below.
  await until(
    () =>
      card("node-Text")?.className.includes("ring-2") && shadow().activeElement == card("node-Text")
  );
  expect(card("mark-Strong")?.className).not.toContain("ring-2");
  card("node-Paragraph")?.click();
  await until(() => card("node-Paragraph")?.className.includes("ring-2"));
  expect(card("node-Text")?.className).not.toContain("ring-2");
});

it("clears every filter at once, and a section's tags with their ×", async () => {
  await setup();
  const clearAll = () =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent == "Clear filters"
    );
  expect(clearAll()).toBeUndefined();
  toggle(shadow(), "3 marks")?.click();
  await until(() => !card("mark-Strong"));
  const filter = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Filter the types']")
  );
  await userEvent.fill(filter, "Para");
  toggle(section("Nodes") ?? shadow(), "textblock")?.click();
  await until(() => !card("node-Heading"));
  clearAll()?.click();
  await until(() => card("mark-Strong") && card("node-Text") && card("node-Heading"));
  expect(filter.value).toBe("");
  expect(clearAll()).toBeUndefined();
  const nodes = await until(() => section("Nodes"));
  toggle(nodes, "textblock")?.click();
  await until(() => !card("node-Text"));
  nodes.querySelector<HTMLButtonElement>("[aria-label='Clear the nodes filters']")?.click();
  await until(() => card("node-Text"));
  expect(nodes.querySelector("[aria-label='Clear the nodes filters']")).toBeNull();
});

it("lists the node groups, linked both ways", async () => {
  const paragraph = await setup();
  const textblock = await until(() => card("group-Textblock"));
  expect(textblock.textContent).toContain("Wordgard's");
  expect(textblock.textContent).toMatch(/types.*Paragraph/);
  // The document's content names Content.
  expect(card("group-Content")?.textContent).toMatch(/content of.*Doc/);
  expect(card("group-Block")?.textContent).toContain("automatic");
  // Wordgard assigns Textblock itself.
  expect(textblock.textContent).toContain("automatic");
  // From a node's groups (Textblock not among them) to the group's card.
  expect(
    [...paragraph.querySelectorAll("button")].some((button) => button.textContent == "Textblock")
  ).toBe(false);
  [...paragraph.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent == "Content")
    ?.click();
  await until(() => card("group-Content")?.getAttribute("aria-current") == "true");
  // From a node's tag to its automatic group's card.
  [...paragraph.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent == "textblock")
    ?.click();
  await until(() => card("group-Textblock")?.getAttribute("aria-current") == "true");
  // From the group's card to a node's.
  [...textblock.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent == "Heading")
    ?.click();
  await until(() => card("node-Heading")?.getAttribute("aria-current") == "true");
});

it("flags a type an override changes: an amber switch and a note", async () => {
  // A type of this file's (here, wordgard/types can be another copy than basicSchema's), and a
  // group Wordgard names (one only an override mentions isn't seen).
  live.wg = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [
      basicSchema(),
      GardState.schemaElement.of([
        Callout,
        Schema.Override.nodeGroup(Callout, [Node.Group.Content, Node.Group.ListItem]),
      ]),
      wordgardDevtools({ name: "s" }),
    ],
  });
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Schema"))).click();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  const note = () => spec()?.querySelector<HTMLElement>("[role='note']");
  const effectiveButton = () =>
    [...(spec()?.querySelectorAll<HTMLButtonElement>("button[aria-pressed]") ?? [])].find(
      (button) => button.textContent == "Effective"
    );
  (await until(() => card("node-Callout"))).click();
  await until(() => note()?.textContent?.includes("An override changes what applies: group"));
  expect(effectiveButton()?.className).toContain("amber");
  [...(note()?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent == "See the effective view")
    ?.click();
  await until(() => note()?.textContent?.includes("Highlighted"));
  expect(effectiveButton()?.getAttribute("aria-pressed")).toBe("true");
  // A type no override touches: neither.
  (await until(() => card("node-Heading"))).click();
  await until(() => spec()?.textContent?.includes("Headingnode"));
  expect(note()).toBeNull();
  expect(effectiveButton()?.className).not.toContain("amber");
});

it("saves the filters, and reads them back, leaving out tags this schema doesn't have", async () => {
  await setup();
  const nodes = await until(() => section("Nodes"));
  toggle(nodes, "textblock")?.click();
  toggle(shadow(), "3 marks")?.click();
  await until(() => !card("node-Text") && !card("mark-Strong"));
  expect(JSON.parse(localStorage.getItem("wordgard-devtools:schema-filters") ?? "null")).toEqual({
    query: "",
    open: { node: true, mark: false, group: true },
    nodes: ["textblock"],
    marks: [],
    groups: [],
  });
  live.mounted?.unmount();
  live.wg?.dom.remove();

  localStorage.setItem(
    "wordgard-devtools:schema-filters",
    JSON.stringify({
      query: "Para",
      open: { node: true },
      nodes: ["textblock", "no-such-tag"],
      marks: [],
      groups: [],
    })
  );
  await setup();
  await until(() => card("node-Paragraph") && !card("node-Heading"));
  expect(toggle(section("Nodes") ?? shadow(), "textblock")?.getAttribute("aria-pressed")).toBe(
    "true"
  );
  expect(shadow().querySelector<HTMLInputElement>("[aria-label='Filter the types']")?.value).toBe(
    "Para"
  );
  [...shadow().querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent == "Clear filters")
    ?.click();
  await until(() => card("node-Heading") && card("node-Text"));
  expect(
    JSON.parse(localStorage.getItem("wordgard-devtools:schema-filters") ?? "null")?.nodes
  ).toEqual([]);
});
