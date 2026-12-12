import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { JsonView } from "../json-view.tsx";

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  root?.unmount();
  root = null;
  host?.remove();
  host = null;
  vi.restoreAllMocks();
});

const until = <T,>(get: () => T | null | undefined | false) =>
  vi.waitFor(
    () => {
      const value = get();
      if (!value) throw new Error("Timed out");
      return value;
    },
    { timeout: 2000, interval: 10 }
  );

const show = (value: unknown) => {
  host = document.createElement("div");
  document.body.append(host);
  const made = createRoot(host);
  root = made;
  flushSync(() => made.render(<JsonView value={value} label="the value" />));
};

const text = () => host?.querySelector("[role='tree']")?.textContent ?? "";
const button = (label: string) =>
  host?.querySelector<HTMLButtonElement>(`button[aria-label='${label}']`);

it("shows a value that holds nothing as its JSON", () => {
  show("plain");
  expect(host?.querySelector("pre")?.textContent).toBe('"plain"');
  expect(host?.querySelector("[role='tree']")).toBeNull();
});

it("opens the outermost object only, then a key, then everything", async () => {
  show({ a: { b: { c: 1 } }, d: [1, 2] });
  expect(text()).toBe('{"a":{ … }1 key"d":[ … ]2 items}');
  host?.querySelector<HTMLButtonElement>("[data-json='$/a'] button")?.click();
  await until(() => text().includes('"b":{ … }1 key'));
  button("Expand all")?.click();
  await until(() => text().includes('"c":1'));
  button("Collapse all")?.click();
  await until(() => text() == '{"a":{ … }1 key"d":[ … ]2 items}');
});

it("opens what holds a search's match", async () => {
  show({ a: { b: { needle: 1 } }, c: 2 });
  expect(text()).not.toContain("needle");
  const search = await until(() =>
    host?.querySelector<HTMLInputElement>("input[aria-label='Search the value']")
  );
  search.focus();
  await userEvent.keyboard("needle");
  await until(() => text().includes('"needle":1'));
  expect(host?.querySelector(".search-current")?.textContent).toBe('"needle":1');
});

it("moves with the keys, and copies the focused line's value", async () => {
  show({ a: { b: 1 } });
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (value) => {
    copied.push(value);
  });
  const tree = await until(() => host?.querySelector<HTMLElement>("[role='tree']"));
  tree.focus();
  await userEvent.keyboard("{Home}{ArrowDown}{ArrowRight}");
  await until(() => text().includes('"b":1'));
  await userEvent.keyboard("{Control>}c{/Control}");
  await until(() => copied.includes(JSON.stringify({ b: 1 }, null, 2)));
});
