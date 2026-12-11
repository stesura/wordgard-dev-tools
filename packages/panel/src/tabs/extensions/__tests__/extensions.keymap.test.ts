import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { item, rightClick, shadow, until } from "../../../__tests__/helpers.ts";
import { tree, pane, setup, keysButton, keysPane, cleanup } from "./extensions-fixture.ts";

afterEach(cleanup);

it("lists the key bindings in a pane, searchable, each command logged", async () => {
  await setup();
  // From the keyboard: the button keeps focus, the tree stays.
  (await until(() => keysButton())).focus();
  await userEvent.keyboard("{Enter}");
  const table = await until(() => keysPane()?.querySelector<HTMLTableElement>("table"));
  await until(() => table.querySelectorAll("tbody tr").length > 5);
  expect(shadow().activeElement).toBe(keysButton());
  expect(keysButton()?.getAttribute("aria-pressed")).toBe("true");
  expect(tree()).not.toBeNull();
  // Narrow: under the extensions.
  const under = await until(() => keysPane());
  expect(under.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    tree()?.getBoundingClientRect().bottom ?? Infinity
  );
  // No buttons in the rows: one Tab stop, a row; the arrows move between rows.
  expect(table.querySelector("tbody button")).toBeNull();
  const stops = () => [...table.querySelectorAll<HTMLElement>("tbody tr[tabindex='0']")];
  expect(stops()).toHaveLength(1);
  stops()[0]?.focus();
  const first = shadow().activeElement;
  await userEvent.keyboard("{ArrowDown}");
  expect(shadow().activeElement).not.toBe(first);
  expect(shadow().activeElement?.closest("tbody")).toBe(table.querySelector("tbody"));
  expect(stops()).toEqual([shadow().activeElement]);
  expect(table.querySelector("tbody tr th[scope='row']")).not.toBeNull();
  // The menu from the keyboard, on the focused row; it logs the row's command.
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  await userEvent.keyboard("{Shift>}{F10}{/Shift}");
  (
    await until(() =>
      [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].find((element) =>
        /^Log .+'s command$/.test(element.textContent?.trim() ?? "")
      )
    )
  ).click();
  await until(() =>
    logged.some((args) => String(args[0]).startsWith("[wordgard-devtools] key binding"))
  );
  const search = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the key bindings']")
  );
  await userEvent.fill(search, "selectAll");
  const rows = () => [...(keysPane()?.querySelector("tbody")?.querySelectorAll("tr") ?? [])];
  await until(() => rows().length > 0 && rows().length < 5);
  expect(rows().every((row) => row.textContent?.includes("selectAll"))).toBe(true);
  // Escape clears the search, then closes the pane; focus goes back to its button.
  search.focus();
  await userEvent.keyboard("{Escape}");
  expect(search.value).toBe("");
  expect(keysPane()).not.toBeNull();
  await userEvent.keyboard("{Escape}");
  await until(() => !keysPane());
  expect(shadow().activeElement).toBe(keysButton());
  expect(keysButton()?.getAttribute("aria-pressed")).toBe("false");
  // Its close button too.
  keysButton()?.click();
  (
    await until(() =>
      keysPane()?.querySelector<HTMLButtonElement>("[aria-label='Close the key bindings']")
    )
  ).click();
  await until(() => !keysPane());
});

it("sorts the key bindings by order, key or command", async () => {
  await setup();
  (await until(() => keysButton())).click();
  const table = await until(() => keysPane()?.querySelector<HTMLTableElement>("table"));
  await until(() => table.querySelectorAll("tbody tr").length > 5);
  const column = (index: number) =>
    [...(keysPane()?.querySelectorAll("tbody tr") ?? [])].map(
      (row) => row.children[index]?.textContent ?? ""
    );
  const sortBy = (name: string) =>
    keysPane()?.querySelector<HTMLButtonElement>(`thead button[aria-label='Sort by ${name}']`);
  const order = () => column(0).map(Number);
  expect(order()).toEqual(order().toSorted((a, b) => a - b));
  expect(sortBy("order")?.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
  sortBy("order")?.click();
  await until(() => order()[0] == Math.max(...order()));
  expect(sortBy("order")?.closest("th")?.getAttribute("aria-sort")).toBe("descending");
  sortBy("key")?.click();
  await until(() => sortBy("key")?.closest("th")?.getAttribute("aria-sort") == "ascending");
  expect(column(1)).toEqual(column(1).toSorted((a, b) => a.localeCompare(b)));
  sortBy("command")?.click();
  await until(() => sortBy("command")?.closest("th")?.getAttribute("aria-sort") == "ascending");
  sortBy("command")?.click();
  await until(() => sortBy("command")?.closest("th")?.getAttribute("aria-sort") == "descending");
  // Without a command ("–"), last either way.
  const commands = column(2).filter((text) => text != "–");
  expect(column(2).slice(0, commands.length)).toEqual(commands);
  const names = commands.map((text) => text.replace(/\(.*$/, ""));
  expect(names).toEqual(names.toSorted((a, b) => b.localeCompare(a)));
});

it("selects a key binding by click or keys, Enter opening its menu", async () => {
  await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  (await until(() => keysButton())).click();
  const table = await until(() => keysPane()?.querySelector<HTMLTableElement>("table"));
  await until(() => table.querySelectorAll("tbody tr").length > 5);
  // Every column has a visible heading; the pane explains itself.
  const headings = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim());
  expect(headings.at(-1)).toBe("notes");
  expect(keysPane()?.querySelector("[aria-label='About the key bindings']")).not.toBeNull();
  const rows = () => [...table.querySelectorAll<HTMLElement>("tbody tr")];
  rows()[2]?.querySelector("td")?.click();
  await until(() => rows()[2]?.getAttribute("aria-current") == "true");
  expect(shadow().activeElement).toBe(rows()[2]);
  await userEvent.keyboard("{ArrowDown}");
  await until(() => rows()[3]?.getAttribute("aria-current") == "true");
  expect(rows().filter((row) => row.hasAttribute("aria-current"))).toHaveLength(1);
  await userEvent.keyboard("{Enter}");
  (await until(() => item("Copy key"))).click();
  await until(() => copied.length == 1);
  expect(copied[0]).toBe(rows()[3]?.querySelector("th")?.textContent);
  // Focus back on the row.
  await until(() => shadow().activeElement == rows()[3]);
});

it("puts the key bindings on the right when the tab is wide", async () => {
  await page.viewport(1400, 800);
  try {
    await setup();
    (await until(() => keysButton())).click();
    const keys = await until(() => keysPane());
    await until(() => keys.getBoundingClientRect().width > 0);
    const extension = pane()?.getBoundingClientRect();
    expect(keys.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      Math.max(tree()?.getBoundingClientRect().right ?? Infinity, extension?.right ?? 0) - 1
    );
  } finally {
    await page.viewport(414, 896);
  }
});

it("sends Ctrl+F to the search nearest the focus: the tree's, or the key bindings'", async () => {
  await setup();
  (await until(() => keysButton())).click();
  const keys = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the key bindings']")
  );
  const extensions = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the extensions']")
  );
  const find = (from: Element) => {
    const event = new KeyboardEvent("keydown", {
      key: "f",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    from.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    return shadow().activeElement;
  };
  expect(find(await until(() => tree()))).toBe(extensions);
  expect(find(await until(() => keysPane()?.querySelector("tbody tr")))).toBe(keys);
  expect(find(await until(() => tree()?.querySelector("[role='treeitem']")))).toBe(extensions);
});

it("logs and copies a key binding from its context menu", async () => {
  await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  (await until(() => keysButton())).click();
  const search = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the key bindings']")
  );
  await userEvent.fill(search, "selectAll");
  const binding = await until(() =>
    [...(keysPane()?.querySelectorAll<HTMLElement>("tbody tr") ?? [])].find((tr) =>
      tr.textContent?.includes("selectAll")
    )
  );
  rightClick(binding);
  (await until(() => item("Copy command"))).click();
  await until(() => copied.some((text) => text.startsWith("selectAll")));
  rightClick(binding);
  expect(item("Copy key")).toBeDefined();
  expect(
    [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].some((element) =>
      /^Log .+'s command$/.test(element.textContent?.trim() ?? "")
    )
  ).toBe(true);
});
