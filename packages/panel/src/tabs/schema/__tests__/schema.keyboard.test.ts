import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settled, shadow, until } from "../../../__tests__/helpers.ts";
import { card, setup, section, toggle, cleanup } from "./schema-fixture.ts";

afterEach(cleanup);

it("collapses a section to its bar from its title or the bar's empty stretch, and the toolbar shows which are open", async () => {
  await setup();
  const bar = (name: string) => section(name)?.querySelector<HTMLElement>("[data-heading]");
  const stretch = (name: string) => section(name)?.querySelector<HTMLElement>("[data-collapse]");
  const marksToggle = () =>
    [...shadow().querySelectorAll("button[aria-pressed]")].find((b) =>
      b.textContent?.endsWith(" marks")
    );
  expect(marksToggle()?.getAttribute("aria-pressed")).toBe("true");
  // The bar itself and its "order" label don't toggle.
  bar("Marks")?.click();
  [...(bar("Marks")?.querySelectorAll("span") ?? [])]
    .find((span) => span.textContent == "order")
    ?.click();
  await settled();
  expect(card("mark-Strong")).not.toBeNull();
  stretch("Marks")?.click();
  await until(() => !card("mark-Strong"));
  expect(card("node-Paragraph")).not.toBeNull();
  expect(bar("Marks")).not.toBeNull();
  expect(marksToggle()?.getAttribute("aria-pressed")).toBe("false");
  // A tag in the bar filters; it doesn't collapse the section.
  toggle(section("Nodes") ?? shadow(), "textblock")?.click();
  await until(() => !card("node-Text"));
  expect(card("node-Paragraph")).not.toBeNull();
  const title = section("Marks")?.querySelector<HTMLButtonElement>("h3 button");
  expect(title?.getAttribute("aria-expanded")).toBe("false");
  title?.click();
  await until(() => card("mark-Strong"));
  stretch("Nodes")?.click();
  await until(() => !card("node-Paragraph") && card("mark-Strong"));
});

it("gives the cards and the bars their roles, names and descriptions", async () => {
  const paragraph = await setup();
  // An article, not a region: no landmark per card; its heading, for heading navigation.
  expect(paragraph.tagName).toBe("ARTICLE");
  await expect.element(paragraph).toHaveAccessibleName("Paragraph node");
  expect(paragraph.querySelector("h4")?.textContent).toBe("Paragraph");
  const tags = paragraph.querySelector("[role='list'][aria-label='tags']");
  expect(
    [...(tags?.querySelectorAll("[role='listitem']") ?? [])].map((tag) => tag.textContent)
  ).toContain("textblock");
  expect(paragraph.textContent).toContain("shape <p>");
  expect([...paragraph.querySelectorAll("dl > div > dt")].map((dt) => dt.textContent)).toEqual([
    "groups",
    "content",
    "holds",
    "marks",
  ]);

  // A link's name: its text, then what it links to.
  const link = (scope: Element | null, text: string) =>
    [...(scope?.querySelectorAll<HTMLButtonElement>("dd button") ?? [])].find(
      (button) => button.textContent == text
    ) ?? null;
  await expect.element(link(paragraph, "Text")).toHaveAccessibleName("Text node type");
  await expect.element(link(paragraph, "Content")).toHaveAccessibleName("Content node group");
  await expect.element(link(card("node-Text"), "Strong")).toHaveAccessibleName("Strong mark type");

  // A bar: named by its title, its count says of what, its tags a group.
  const nodes = await until(() => section("Nodes"));
  const title = nodes.querySelector<HTMLButtonElement>("h3 button");
  await expect.element(title).toHaveAccessibleName("Nodes");
  expect(title?.getAttribute("aria-expanded")).toBe("true");
  expect(nodes.querySelector("h3")?.nextElementSibling?.textContent).toMatch(/^\d+ nodes$/);
  expect(
    toggle(
      nodes.querySelector("[role='group'][aria-label='Filter the nodes by tag']") ?? document,
      "textblock"
    )
  ).toBeDefined();

  // "automatic" says what it means; the arrows reach it from its card, not Tab.
  const automatic = () =>
    card("group-Block")?.querySelector<HTMLElement>("[aria-describedby]") ?? null;
  expect(automatic()?.textContent).toBe("automatic");
  await expect.element(automatic()).toHaveAccessibleDescription(/^Not declared/);
  expect(automatic()?.tabIndex).toBe(-1);
  card("group-Block")?.click();
  await until(() => card("group-Block")?.getAttribute("aria-current") == "true");
  // In forced colours, which drop the ring's box shadow.
  expect(card("group-Block")?.className).toContain("forced-colors:outline-[Highlight]");
  expect(paragraph.className).not.toContain("forced-colors:outline-[Highlight]");
});

it("puts the filter on its own line in a narrow panel", async () => {
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "right", size: 300, collapsed: false })
  );
  await setup();
  const filter = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Filter the types']")
  );
  const marks = await until(() =>
    [...shadow().querySelectorAll("button[aria-pressed]")].find((b) =>
      b.textContent?.endsWith(" marks")
    )
  );
  expect(marks.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    filter.getBoundingClientRect().bottom
  );
});

it("moves between the cards with Up and Down, and through a card with Right and Left", async () => {
  const paragraph = await setup();
  const cards = () => [...shadow().querySelectorAll<HTMLElement>("[data-type]")];
  const ids = cards().map((element) => element.getAttribute("data-type") ?? "");
  const active = () => shadow().activeElement;
  const focused = () => active()?.getAttribute("data-type");
  const firstOf = (kind: string) => ids.find((id) => id.startsWith(`${kind}-`));
  // Every card is a tab stop; what's in them isn't.
  expect(cards().every((element) => element.tabIndex == 0)).toBe(true);
  expect(
    [...shadow().querySelectorAll<HTMLElement>("[data-card-item]")].every(
      (item) => item.tabIndex == -1
    )
  ).toBe(true);

  const lastNode = ids.findLastIndex((id) => id.startsWith("node-"));
  cards()[lastNode]?.focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(focused()).toBe(firstOf("mark"));
  await until(() => card(firstOf("mark") ?? "")?.getAttribute("aria-current") == "true");
  await userEvent.keyboard("{End}");
  expect(focused()).toBe(ids.at(-1));
  await userEvent.keyboard("{Home}{ArrowUp}");
  expect(focused()).toBe(ids[0]);

  // Right goes into the card, link by link (the tags naming groups first); Left back out. The
  // card stays selected meanwhile.
  const afterParagraph = ids[ids.indexOf("node-Paragraph") + 1];
  paragraph.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(active()?.getAttribute("aria-label")).toBe("plot node group");
  await userEvent.keyboard("{ArrowRight}");
  expect(active()?.getAttribute("aria-label")).toBe("block node group");
  expect(paragraph.getAttribute("aria-current")).toBe("true");
  await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
  expect(active()).toBe(paragraph);
  // From inside a card, Down and Tab both go to the next card.
  await userEvent.keyboard("{ArrowRight}{ArrowDown}");
  expect(focused()).toBe(afterParagraph);
  paragraph.focus();
  await userEvent.keyboard("{ArrowRight}{Tab}");
  expect(focused()).toBe(afterParagraph);
  // A group's "automatic" tag is reached the same way.
  card("group-Block")?.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(active()?.textContent).toBe("automatic");

  // Enter on a card shows the JSON pane, closed.
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  spec()?.querySelector<HTMLButtonElement>("[aria-label='Close the JSON']")?.click();
  await until(() => !spec());
  paragraph.focus();
  await userEvent.keyboard("{Enter}");
  await until(() => spec()?.textContent?.includes("Paragraph"));
});

it("focuses the card a link goes to", async () => {
  await setup();
  [...(card("mark-Strong")?.querySelectorAll("button") ?? [])]
    .find((b) => b.textContent == "Text")
    ?.click();
  await until(() => shadow().activeElement == card("node-Text"));
});

it("closes the JSON on Escape, from a card, the pane or the emptied filter", async () => {
  const paragraph = await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  const showJSON = async () => {
    (
      await until(() => shadow().querySelector<HTMLElement>("[aria-label='Show the JSON']"))
    ).click();
    await until(() => spec());
  };
  if (!spec()) await showJSON();

  // From a card: focus stays on it.
  paragraph.focus();
  await userEvent.keyboard("{Escape}");
  await until(() => !spec());
  expect(shadow().activeElement).toBe(paragraph);

  // From the pane: focus goes to the selected card.
  await showJSON();
  (
    await until(() => spec()?.querySelector<HTMLButtonElement>("[aria-label='Close the JSON']"))
  ).focus();
  // The first Escape closes the button's tooltip, opened on focus.
  await userEvent.keyboard("{Escape}{Escape}");
  await until(() => !spec());
  expect(shadow().activeElement).toBe(paragraph);

  // From the filter: the query first, then the pane.
  await showJSON();
  const filter = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Filter the types']")
  );
  await userEvent.click(filter);
  await userEvent.keyboard("para{Escape}");
  expect(filter.value).toBe("");
  expect(spec()).not.toBeNull();
  await userEvent.keyboard("{Escape}");
  await until(() => !spec());
});
