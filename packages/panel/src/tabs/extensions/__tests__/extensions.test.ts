import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Decoration } from "wordgard/editor";
import { GardState } from "wordgard/state";
import { item, rightClick, shadow, tab, until } from "../../../__tests__/helpers.ts";
import { tree, row, heading, pane, slot, setup, cleanup } from "./extensions-fixture.ts";

afterEach(cleanup);

it("shows the configuration, a row's values, and reloads on a reconfigure", async () => {
  const editor = await setup();
  expect(row("compartment #")).toBeDefined();
  // A known facet: its resolved value, now.
  (await until(() => row("GardState.readOnly"))).click();
  await until(() => pane()?.textContent?.includes("resolved"));
  expect(pane()?.textContent).toContain("false");

  editor.dispatch({ effects: slot.reconfigure(GardState.readOnly.of(true)) });
  await until(() => row("compartment #")?.textContent?.includes("reconfigured"));
  await until(() => pane()?.textContent?.includes("true"));
});

it("links a field to the Fields tab, and a source's decorations to the Structure", async () => {
  await setup();
  (await until(() => row("count"))).click();
  // From the pane's context menu: its buttons are there now.
  rightClick(await until(() => pane()?.querySelector<HTMLElement>("[data-extension-detail]")));
  (await until(() => item("Show in Fields"))).click();
  await until(() => tab("Fields")?.getAttribute("aria-selected") == "true");
  await until(() =>
    shadow().querySelector(
      "[data-field='count'][aria-selected='true'], [data-field='count'].bg-accent"
    )
  );

  (await until(() => tab("Extensions"))).click();
  (await until(() => row("Decoration.Point.source"))).click();
  await until(() => pane()?.querySelector("[aria-label='Decorations'] li"));
  pane()?.querySelector<HTMLButtonElement>("[aria-label='Decorations'] li button")?.click();
  await until(() => tab("Structure")?.getAttribute("aria-selected") == "true");
  // Set on the tab's reveal, after it shows.
  await until(() => localStorage.getItem("wordgard-devtools:structure-decorations") == "true");
});

it("moves through the tree with the keys", async () => {
  await setup();
  const element = await until(() => tree());
  element.focus();
  element.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  await until(() => tree()?.querySelector("[aria-selected='true']"));
  const first = tree()?.querySelector("[aria-selected='true']")?.getAttribute("data-extension");
  expect(first).toBe("0");
  element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  await until(
    () => tree()?.querySelector("[aria-selected='true']")?.getAttribute("data-extension") == "1"
  );
  // A virtualized tree says where each row sits; the chevron isn't part of a row's name.
  const second = tree()?.querySelector("[data-extension='1']");
  expect(second?.getAttribute("aria-posinset")).toBe("2");
  expect(Number(second?.getAttribute("aria-setsize"))).toBeGreaterThan(2);
  expect(tree()?.querySelector("[role='treeitem'] button:not([aria-hidden='true'])")).toBeNull();
  expect(tree()?.getAttribute("aria-activedescendant")).toBe("extension-1");
  element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await until(() => !tree()?.querySelector("[aria-selected='true']"));
  expect(pane()?.textContent).toContain("Select an extension");
});

it("logs and copies an extension from its context menu", async () => {
  await setup();
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  // The row it opens on is selected.
  rightClick(await until(() => row("count")));
  await until(() => row("count")?.getAttribute("aria-selected") == "true");
  (await until(() => item("Copy name"))).click();
  await until(() => copied.includes("count"));
  rightClick(await until(() => row("count")));
  (await until(() => item("Log to console"))).click();
  await until(() => logged.length > 0);
  rightClick(await until(() => row("count")));
  (await until(() => item("Show in Fields"))).click();
  await until(() => tab("Fields")?.getAttribute("aria-selected") == "true");
});

it("acts on the extension a row holds now, after a reconfigure keeps its id", async () => {
  const editor = await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  const before = await until(() => row("GardState.readOnly"));
  const id = before.getAttribute("data-extension");
  rightClick(before);
  (await until(() => item("Copy name"))).click();
  await until(() => copied.at(-1) == "GardState.readOnly");
  await userEvent.keyboard("{Escape}");
  // Another extension in the compartment: the same row id, its menu reopened on the same id.
  editor.dispatch({
    effects: slot.reconfigure(Decoration.Range.source.of(() => Decoration.Range.none)),
  });
  const after = await until(() => {
    const element = tree()?.querySelector<HTMLElement>(`[data-extension='${id}']`);
    return element?.textContent?.includes("Decoration.Range.source") && element;
  });
  rightClick(after);
  (await until(() => item("Copy name"))).click();
  await until(() => copied.length == 2);
  expect(copied.at(-1)).toBe("Decoration.Range.source");
});

it("gives each panel a header, and the pane the row's menu from the keyboard", async () => {
  await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  (await until(() => row("count"))).click();
  const body = await until(() => pane()?.querySelector<HTMLElement>("[data-extension-detail]"));
  expect(pane()?.querySelector("h3")?.textContent).toBe("count");
  // Its actions are in the menu, not buttons.
  expect(pane()?.querySelector("[data-extension-detail] button")).toBeNull();
  // The tree's toolbar is in the tree's panel, beside the pane.
  expect(
    tree()?.parentElement?.querySelector("[aria-label='Search the extensions']")
  ).not.toBeNull();
  expect(pane()?.querySelector("[aria-label='Search the extensions']")).toBeNull();
  body.focus();
  await userEvent.keyboard("{Shift>}{F10}{/Shift}");
  (await until(() => item("Copy as JSON"))).click();
  await until(() => copied.some((text) => text.includes('"label": "count"')));
  await until(() => shadow().activeElement == body);
});

it("opens from a reconfigured entry in the Log", async () => {
  const editor = await setup();
  (await until(() => tab("Log"))).click();
  const record = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (element) => element.textContent?.trim() == "Record"
    )
  );
  record.click();
  await until(() =>
    [...shadow().querySelectorAll("button")].some((b) => b.textContent?.trim() == "Pause")
  );
  editor.dispatch({ effects: slot.reconfigure(GardState.readOnly.of(true)) });
  (
    await until(() =>
      shadow().querySelector<HTMLElement>("[aria-label='Transactions'] [role='option']")
    )
  ).click();
  const link = await until(() =>
    [
      ...(shadow()
        .querySelector("[aria-label='Transaction']")
        ?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ].find((element) => element.textContent == "Show the extensions")
  );
  link.click();
  await until(() => tab("Extensions")?.getAttribute("aria-selected") == "true");
  // Focus goes to the tree, not <body>.
  await until(() => shadow().activeElement == tree());
});

it("shows a facet value's place among its facet's, and regroups the tree by facet", async () => {
  await setup();
  const order = () => pane()?.querySelector<HTMLElement>("[aria-label='Order']");
  (await until(() => row("GardState.schemaElement"))).click();
  const section = await until(() => order());
  expect(section.textContent).toMatch(/Order in GardState\.schemaElement: #1 of \d+/);
  expect(section.textContent).toContain("Joined in order.");
  expect(section.querySelector("[aria-current='true']")?.textContent).toContain("#1");
  // Another value: its row is selected, and the pane shows it.
  (await until(() => section.querySelector<HTMLButtonElement>("li button"))).click();
  await until(() => order()?.querySelector("[aria-current='true']")?.textContent?.includes("#2"));
  const second = tree()?.querySelector("[aria-selected='true']")?.textContent;
  expect(second).toMatch(/#2 of \d+/);

  const byFacet = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (element) => element.textContent == "By facet"
    )
  );
  byFacet.click();
  await until(() => byFacet.getAttribute("aria-pressed") == "true");
  // The selection follows: the same value, now under its facet.
  await until(() => tree()?.querySelector("[aria-selected='true']")?.textContent?.startsWith("#2"));
  expect(order()?.querySelector("[aria-current='true']")?.textContent).toContain("#2");
  expect(row("GardState.readOnly")?.getAttribute("aria-level")).toBe("1");
  // Its menu acts on the tree's row.
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  rightClick(await until(() => tree()?.querySelector<HTMLElement>("[aria-selected='true']")));
  (await until(() => item("Copy name"))).click();
  await until(() => copied.includes("GardState.schemaElement"));
  byFacet.click();
  await until(() => byFacet.getAttribute("aria-pressed") == "false");
  await until(() => tree()?.querySelector("[aria-selected='true']")?.textContent == second);
});

it("keeps the selected value by facet across a reconfigure that shifts the facets", async () => {
  const editor = await setup();
  const byFacet = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (element) => element.textContent == "By facet"
    )
  );
  byFacet.click();
  await until(() => byFacet.getAttribute("aria-pressed") == "true");
  const readOnly = await until(() => heading("GardState.readOnly"));
  const before = readOnly.getAttribute("data-extension");
  readOnly.click();
  await until(() => pane()?.textContent?.includes("Order in GardState.readOnly"));
  // A facet sorting before it: its place in the list moves down one.
  editor.dispatch({
    effects: slot.reconfigure([
      GardState.readOnly.of(true),
      Decoration.Range.source.of(() => Decoration.Range.none),
    ]),
  });
  await until(() => heading("Decoration.Range.source"));
  expect(heading("GardState.readOnly")?.getAttribute("data-extension")).not.toBe(before);
  await until(() => pane()?.textContent?.includes("Order in GardState.readOnly"));
  expect(tree()?.querySelector("[aria-selected='true']")?.textContent).toMatch(/^#1/);
});

it("closes the extension's pane, and opens it from its button or a double click", async () => {
  await setup();
  const button = () =>
    shadow().querySelector<HTMLButtonElement>("button[aria-label='Extension details']");
  expect(button()?.getAttribute("aria-pressed")).toBe("true");
  // The tree's title, before its search.
  const strip = tree()?.parentElement;
  const search = strip?.querySelector("[aria-label='Search the extensions']");
  const title = [...(strip?.querySelectorAll("h3") ?? [])].find(
    (h) => h.textContent == "Extensions"
  );
  expect(title).toBeDefined();
  expect(
    search && title && search.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_PRECEDING
  ).toBeTruthy();
  (
    await until(() =>
      pane()?.querySelector<HTMLButtonElement>("[aria-label='Close the extension details']")
    )
  ).click();
  await until(() => !pane());
  expect(shadow().activeElement).toBe(button());
  expect(button()?.getAttribute("aria-pressed")).toBe("false");
  const count = await until(() => row("count"));
  count.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await until(() => pane()?.querySelector("h3")?.textContent == "count");
  // Escape in the pane closes it; its button opens it again.
  pane()?.querySelector<HTMLElement>("[data-extension-detail]")?.focus();
  await userEvent.keyboard("{Escape}");
  await until(() => !pane());
  button()?.click();
  await until(() => pane());
});
