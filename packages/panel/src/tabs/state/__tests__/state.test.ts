import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Leaf } from "wordgard/doc";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { GardState } from "wordgard/state";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools } from "../../../index.ts";
import { item, rightClick, shadow, tab, until } from "../../../__tests__/helpers.ts";
import { line, button, setup, cleanup, live } from "./state-fixture.ts";

afterEach(cleanup);

it("shows the state as JSON, live", async () => {
  const editor = await setup();
  expect(line("$/doc/type")?.textContent).toBe('"type":"Doc"');
  expect(line("$/selection")?.getAttribute("aria-expanded")).toBe("true");
  expect(line("$/doc/content/0/content/0/param")?.textContent).toBe('"param":"Hi"');
  editor.dispatch({ changes: { from: 1, insert: [Leaf.text("Oh ")] } });
  await until(() => line("$/doc/content/0/content/0/param")?.textContent == '"param":"Oh Hi"');
});

it("names its items without their chevrons, and numbers them among their siblings", async () => {
  await setup();
  const doc = await until(() => line("$/doc"));
  // The root's keys: doc and selection; closing lines don't count.
  expect([doc.getAttribute("aria-posinset"), doc.getAttribute("aria-setsize")]).toEqual(["1", "2"]);
  const selection = line("$/selection");
  expect(selection?.getAttribute("aria-posinset")).toBe("2");
  expect(line("$/doc#")?.getAttribute("aria-posinset")).toBe("1");
  const chevron = doc.querySelector("button");
  expect(chevron?.getAttribute("aria-hidden")).toBe("true");
  // Clicked, it toggles, and focus stays off it (on the tree): a hidden element can't hold it.
  if (chevron) await userEvent.click(chevron);
  await until(() => line("$/doc")?.getAttribute("aria-expanded") == "false");
  expect(shadow().activeElement).not.toBe(chevron);
});

it("collapses and expands, all at once or by the keyboard", async () => {
  await setup();
  button("Collapse all")?.click();
  await until(() => !line("$/doc/type"));
  expect(line("$/doc")?.textContent).toContain("2 keys");
  button("Expand all")?.click();
  await until(() => line("$/doc/type"));
  await userEvent.click(await until(() => line("$/doc")));
  await userEvent.keyboard("{ArrowLeft}");
  await until(() => !line("$/doc/type"));
  await userEvent.keyboard("{ArrowRight}");
  await until(() => line("$/doc/type"));
  await userEvent.keyboard("{ArrowDown}");
  expect(line("$/doc/type")?.getAttribute("aria-selected")).toBe("true");
});

it("moves focus to an object it closes, and into an open one with ArrowRight", async () => {
  await setup();
  await userEvent.click(await until(() => line("$/doc/content/0/type")));
  button("Collapse all")?.click();
  await until(() => line("$/doc")?.getAttribute("aria-selected") == "true");
  button("Expand all")?.click();
  await userEvent.click(await until(() => line("$/doc/type")));
  line("$/doc")?.querySelector<HTMLButtonElement>("button[aria-label='Collapse']")?.click();
  await until(() => line("$/doc")?.getAttribute("aria-selected") == "true");
  await userEvent.keyboard("{ArrowRight}");
  await until(() => line("$/doc/type"));
  await userEvent.keyboard("{ArrowRight}");
  expect(line("$/doc/type")?.getAttribute("aria-selected")).toBe("true");
});

it("keeps keys with a slash apart", async () => {
  const odd = GardState.Field.define<number>({
    create: () => 1,
    update: (v) => v,
    toJSON: () => ({ "a/b": 1, a: { b: 2 } }),
  });
  live.wg = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [basicSchema(), odd, wordgardDevtools({ fields: { odd } })],
  });
  // Tall enough for the lines it reads: the tree is virtualized.
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("State"))).click();
  await until(() => line("$/odd/a%2Fb"));
  expect(line("$/odd/a%2Fb")?.textContent).toBe('"a/b":1');
  expect(line("$/odd/a/b")?.textContent).toBe('"b":2');
});

it("selects a whole object or array from either of its brackets", async () => {
  await setup();
  const selected = () =>
    [...shadow().querySelectorAll("[aria-label='State'] [aria-selected='true']")].map((row) =>
      row.getAttribute("data-line")
    );
  await userEvent.click(await until(() => line("$/doc/content/0/content#")));
  expect(selected()).toEqual([
    "$/doc/content/0/content",
    "$/doc/content/0/content/0",
    "$/doc/content/0/content/0/type",
    "$/doc/content/0/content/0/param",
    "$/doc/content/0/content/0#",
    "$/doc/content/0/content#",
  ]);
  await userEvent.click(await until(() => line("$/doc/content/0/type")));
  expect(selected()).toEqual(["$/doc/content/0/type"]);
});

it("selects the whole tree with Ctrl+A, not the page, and copies what's selected", async () => {
  await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  await userEvent.click(await until(() => line("$/doc/type")));
  await userEvent.keyboard("{Control>}a{/Control}");
  await until(() => line("$")?.getAttribute("aria-selected") == "true");
  expect(line("$/doc/type")?.getAttribute("aria-selected")).toBe("true");
  expect(document.getSelection()?.toString()).toBe("");
  await userEvent.keyboard("{Control>}c{/Control}");
  await until(() => copied.length);
  expect(JSON.parse(copied[0] ?? "")).toMatchObject({ doc: { type: "Doc" } });
});

it("tabs from the tab bar straight to the State's search, not the tab panel", async () => {
  await setup();
  const logEditor = shadow().querySelector<HTMLElement>(
    "[aria-label='Log the editor to the console']"
  );
  logEditor?.focus();
  await userEvent.keyboard("{Tab}");
  expect(shadow().activeElement?.getAttribute("aria-label")).toBe("Search the state");
});

it("goes to the State's search on Ctrl+F from within its tab, selecting the query", async () => {
  await setup();
  const input = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the state']")
  );
  await userEvent.click(input);
  await userEvent.keyboard("doc");
  await userEvent.click(await until(() => line("$/doc/type")));
  expect(shadow().activeElement?.getAttribute("aria-label")).toBe("State");
  const find = new KeyboardEvent("keydown", {
    key: "f",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  shadow().activeElement?.dispatchEvent(find);
  expect(find.defaultPrevented).toBe(true);
  expect(shadow().activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
  // Outside the tab panel (the tab bar), the browser's own find.
  const tabBar = await until(() => tab("State"));
  tabBar.focus();
  const outside = new KeyboardEvent("keydown", {
    key: "f",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  tabBar.dispatchEvent(outside);
  expect(outside.defaultPrevented).toBe(false);
});

it("offers highlighting for nodes only, and logs and copies any value", async () => {
  const editor = await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  // A closing bracket's menu is its object's.
  rightClick(await until(() => line("$/doc/content/0#")));
  (await until(() => item("Highlight in the editor"))).click();
  await until(
    () => document.querySelector("[data-wordgard-devtools-overlay]")?.textContent == "Paragraph"
  );
  // An edit takes the outline away: its path could be another node's now.
  editor.dispatch({ changes: { from: 1, insert: [Leaf.text("Oh ")] } });
  await until(() => !document.querySelector("[data-wordgard-devtools-overlay]"));
  rightClick(await until(() => line("$/doc/content/0")));
  (await until(() => item("Log to console"))).click();
  await until(() => logged.some((args) => args[0] == "[wordgard-devtools] Paragraph at range 0–7"));
  rightClick(await until(() => line("$/selection")));
  await until(() => item("Log to console"));
  expect(item("Highlight in the editor")).toBeUndefined();
  expect(item("Show in Structure")).toBeUndefined();
  (await until(() => item("Log to console"))).click();
  await until(() => logged.some((args) => args[1] == editor.state.selection));
  rightClick(await until(() => line("$/selection")));
  (await until(() => item("Log as JSON"))).click();
  await until(() =>
    logged.some(
      (args) =>
        args[0] == "[wordgard-devtools] state.toJSON().selection" &&
        args[1] != editor.state.selection
    )
  );
  rightClick(await until(() => line("$/doc/content/0/content/0/param")));
  (await until(() => item("Copy JSON"))).click();
  await until(() => copied.includes('"Oh Hi"'));
  rightClick(await until(() => line("$/doc/content/0/content/0/param")));
  (await until(() => item("Copy path"))).click();
  await until(() => copied.includes("doc.content[0].content[0].param"));
});

it("shows a node object in the Structure", async () => {
  await setup();
  rightClick(await until(() => line("$/doc/content/0")));
  (await until(() => item("Show in Structure"))).click();
  await until(() => tab("Structure")?.getAttribute("aria-selected") == "true");
  await until(() =>
    shadow()
      .querySelector("[aria-label='Document structure'] [data-path='0']")
      ?.matches("[aria-selected='true']")
  );
});

it("shows the selection and the editor's view under every tab, and logs the editor", async () => {
  const editor = await setup();
  const bar = () => shadow().querySelector<HTMLElement>("[aria-label='Selection']");
  const editorBar = () => shadow().querySelector<HTMLElement>("[aria-label='Editor status']");
  // On the State tab, not only the Structure.
  await until(() => bar()?.textContent?.includes("anchor: 1"));
  // The selection's actions are in the Selection tab: the bar has none but its guide.
  expect(bar()?.querySelector("[aria-label^='Log'], [aria-label^='Copy']")).toBeNull();
  const status = await until(
    () => editorBar()?.textContent?.includes("root: document") && editorBar()
  );
  expect(status.textContent).toContain("connected: yes");
  expect(status.textContent).toContain("editable: yes");
  // Focus follows the editor.
  editor.focus();
  await until(() => editorBar()?.textContent?.includes("focused: yes"));
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  status.querySelector<HTMLButtonElement>("[aria-label='Log the editor to the console']")?.click();
  await until(() => logged.some((args) => args[1] == editor));
  // Its guide: each label bold, a link to Wordgard's reference.
  status.querySelector<HTMLButtonElement>("[aria-label='About the editor bar']")?.click();
  const link = await until(() =>
    shadow().querySelector<HTMLAnchorElement>("strong > a[href$='#editor.Wordgard.hasFocus']")
  );
  expect(link.textContent).toBe("focused");
});

it("logs the state, live or as JSON, from the toolbar", async () => {
  const editor = await setup();
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  (await until(() => button("Log the state to the console"))).click();
  await until(() =>
    logged.some((args) => args[0] == "[wordgard-devtools] state" && args[1] == editor.state)
  );
  (await until(() => button("Log the state's JSON to the console"))).click();
  await until(() =>
    logged.some(
      (args) =>
        args[0] == "[wordgard-devtools] state.toJSON()" &&
        JSON.stringify(args[1]).includes('"Paragraph"')
    )
  );
});
