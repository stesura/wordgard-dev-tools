import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Leaf } from "wordgard/doc";
import { inPageTransport, mountDevtools } from "../index.ts";
import { shadow, until } from "./helpers.ts";
import { open, text, entryOf, hosts, mount, cleanup, live } from "./mount-fixture.ts";

afterEach(cleanup);

it("mounts in a shadow root and attaches the first editor", async () => {
  const a = open("first", "<p>Alpha</p>");
  open("second", "<p>Beta</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => text().includes("Alpha"));
  expect(text()).toContain("2 editors");
  expect(entryOf(a)?.attached).toBe(true);
  // Styles are adopted by the shadow root, not added to the page.
  expect(shadow().adoptedStyleSheets).toHaveLength(1);
  expect(document.head.querySelector("style[data-vite-dev-id*='styles.css']")).toBeNull();
});

it("follows the attached editor's updates and switches editors", async () => {
  const a = open("first", "<p>Alpha</p>");
  const b = open("second", "<p>Beta</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => text().includes("Alpha"));

  a.dispatch({ changes: { from: 1, insert: [Leaf.text("Live ")] } });
  await until(() => text().includes("Live Alpha"));

  const trigger = await until(() => shadow().querySelector<HTMLElement>("[aria-label='Editor']"));
  trigger.click();
  const option = await until(() =>
    [...shadow().querySelectorAll<HTMLElement>("[role='option']")].find((o) =>
      o.textContent?.includes("second")
    )
  );
  option.click();
  await until(() => text().includes("Beta"));
  expect(entryOf(a)?.attached).toBe(false);
  expect(entryOf(b)?.attached).toBe(true);
});

it("lists editors that connect after it mounted", async () => {
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => text().includes("No editors"));
  open("late", "<p>Late</p>");
  await until(() => text().includes("Late"));
});

it("collapses to a button and detaches", async () => {
  const a = open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => entryOf(a)?.attached);
  const collapse = await until(() => shadow().querySelector<HTMLElement>("[aria-label='Close']"));
  collapse.click();
  const expand = await until(() =>
    [...shadow().querySelectorAll("button")].find(
      (button) => button.textContent == "Wordgard DevTools"
    )
  );
  await until(() => entryOf(a)?.attached === false);
  expect(JSON.parse(localStorage.getItem("wordgard-devtools:dock") ?? "{}")).toMatchObject({
    collapsed: true,
  });
  expand.click();
  await until(() => entryOf(a)?.attached);
});

it("detaches on unmount", async () => {
  const a = open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => entryOf(a)?.attached);
  live.mounted.unmount();
  live.mounted = null;
  await until(() => entryOf(a)?.attached === false);
  expect(document.querySelector("wordgard-devtools")).toBeNull();
});

it("shares one dock between calls, until the last handle unmounts", async () => {
  const a = mount();
  const b = mount();
  expect(b.host).toBe(a.host);
  expect(hosts()).toBe(1);
  await b.ready;
  expect(b.host?.shadowRoot?.childElementCount).toBeGreaterThan(0);
  a.unmount();
  expect(a.host?.isConnected).toBe(true);
  b.unmount();
  expect(hosts()).toBe(0);
});

it("leaves one dock after mount, unmount, mount, and cancels the first render", async () => {
  const a = mount();
  a.unmount();
  const b = mount();
  expect(b.host).not.toBe(a.host);
  await Promise.all([a.ready, b.ready]);
  expect(hosts()).toBe(1);
  expect(a.host?.shadowRoot?.childElementCount).toBe(0);
  expect(b.host?.shadowRoot?.childElementCount).toBeGreaterThan(0);
});

it("releases one reference per handle, however often it's unmounted", () => {
  const a = mount();
  const b = mount();
  a.unmount();
  a.unmount();
  expect(b.host?.isConnected).toBe(true);
  b.unmount();
  expect(hosts()).toBe(0);
});

it("neither counts nor mounts a disabled call", () => {
  const off = mount({ enabled: false });
  expect(hosts()).toBe(0);
  const a = mount();
  const offToo = mount({ enabled: false });
  expect(offToo.host).not.toBe(a.host);
  expect(offToo.host?.isConnected).toBe(false);
  off.unmount();
  offToo.unmount();
  expect(a.host?.isConnected).toBe(true);
  a.unmount();
  expect(hosts()).toBe(0);
});

it("keeps the dock, and warns once, when a call asks for another parent or transport", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const a = mount();
  const elsewhere = document.createElement("div");
  document.body.append(elsewhere);
  try {
    expect(mount({ parent: elsewhere }).host).toBe(a.host);
    expect(mount({ transport: inPageTransport() }).host).toBe(a.host);
    expect(mount({ parent: document.body }).host).toBe(a.host);
    expect(a.host?.parentElement).toBe(document.body);
    expect(warn).toHaveBeenCalledTimes(1);
  } finally {
    elsewhere.remove();
  }
});

it("waits for the body when called before it exists", () => {
  const noBody = vi.spyOn(document, "querySelector").mockReturnValue(null);
  const early = mount();
  const dropped = mountDevtools({ enabled: false });
  expect(early.host?.isConnected).toBe(false);
  noBody.mockRestore();
  document.dispatchEvent(new Event("DOMContentLoaded"));
  expect(early.host?.parentElement).toBe(document.body);
  expect(dropped.host?.isConnected).toBe(false);
});

it("stays out of the page when unmounted before the body exists", () => {
  const noBody = vi.spyOn(document, "querySelector").mockReturnValue(null);
  const early = mountDevtools();
  early.unmount();
  noBody.mockRestore();
  document.dispatchEvent(new Event("DOMContentLoaded"));
  expect(hosts()).toBe(0);
});

it("keeps keys typed in the panel from the page's shortcuts, Escape aside", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const seen: string[] = [];
  const shortcut = (event: KeyboardEvent) => seen.push(`${event.type} ${event.key}`);
  const types = ["keydown", "keypress", "keyup"] satisfies (keyof DocumentEventMap)[];
  for (const type of types) document.addEventListener(type, shortcut);
  try {
    const tab = await until(() => shadow().querySelector<HTMLElement>("[role='tab']"));
    tab.focus();
    await userEvent.keyboard("a/");
    expect(seen).toEqual([]);
    // The panel's own popups still close on Escape.
    for (const label of ["[aria-label='Editor']", "[aria-label^='Dock: ']"]) {
      const trigger = await until(() => shadow().querySelector<HTMLElement>(label));
      trigger.click();
      await until(() => trigger.getAttribute("aria-expanded") == "true");
      await userEvent.keyboard("{Escape}");
      await until(() => trigger.getAttribute("aria-expanded") == "false");
    }
  } finally {
    for (const type of types) document.removeEventListener(type, shortcut);
  }
});

it("follows the picked editor through a remount", async () => {
  open("first", "<p>Alpha</p>");
  const b = open("second", "<p>Beta</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => text().includes("Alpha"));
  const trigger = await until(() => shadow().querySelector<HTMLElement>("[aria-label='Editor']"));
  trigger.click();
  const option = await until(() =>
    [...shadow().querySelectorAll<HTMLElement>("[role='option']")].find((o) =>
      o.textContent?.includes("second")
    )
  );
  option.click();
  await until(() => text().includes("Beta"));
  b.dom.remove();
  await until(() => text().includes("Alpha"));
  const again = open("second", "<p>Beta again</p>");
  await until(() => text().includes("Beta again"));
  expect(entryOf(again)?.attached).toBe(true);
});
