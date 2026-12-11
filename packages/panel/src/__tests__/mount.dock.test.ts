import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { mountDevtools } from "../index.ts";
import { shadow, until } from "./helpers.ts";
import {
  editors,
  open,
  entryOf,
  dockTo,
  savedDock,
  mountDock,
  cleanup,
  live,
} from "./mount-fixture.ts";

afterEach(cleanup);

it("resizes from the keyboard, by 20 px, and remembers it", async () => {
  const { dock, handle } = await mountDock();
  expect(dock.style.height).toBe("280px");
  handle.focus();
  await userEvent.keyboard("{ArrowUp}{ArrowUp}");
  expect(dock.style.height).toBe("320px");
  expect(savedDock()).toMatchObject({ side: "bottom", size: 320 });
  await userEvent.keyboard("{ArrowDown}");
  expect(dock.style.height).toBe("300px");
  expect(savedDock()).toMatchObject({ size: 300 });
});

it("resizes as it's dragged, and saves the size when the drag ends", async () => {
  const { dock, handle } = await mountDock();
  // Synthetic pointers can't be captured.
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
  const pointer = (type: string, clientY: number) =>
    handle.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 10, clientY })
    );
  pointer("pointerdown", 500);
  pointer("pointermove", 440);
  await until(() => dock.style.height == "340px");
  expect(savedDock().size).toBeUndefined();
  pointer("pointerup", 420);
  await until(() => dock.style.height == "360px");
  expect(savedDock()).toMatchObject({ size: 360 });
});

it("keeps a saved size within the window", async () => {
  localStorage.setItem("wordgard-devtools:dock", JSON.stringify({ side: "bottom", size: 99999 }));
  const big = await mountDock();
  expect(big.dock.style.height).toBe(`${window.innerHeight - 40}px`);
  live.mounted?.unmount();
  for (const wg of editors.splice(0)) wg.dom.remove();
  localStorage.setItem("wordgard-devtools:dock", JSON.stringify({ side: "bottom", size: 10 }));
  const small = await mountDock();
  expect(small.dock.style.height).toBe("120px");
});

it("shrinks with the window", async () => {
  const { innerWidth: width, innerHeight: height } = window;
  localStorage.setItem("wordgard-devtools:dock", JSON.stringify({ side: "bottom", size: 99999 }));
  const { dock } = await mountDock();
  expect(dock.style.height).toBe(`${height - 40}px`);
  try {
    await page.viewport(width, height - 200);
    await until(() => dock.style.height == `${window.innerHeight - 40}px`);
    expect(window.innerHeight).toBe(height - 200);
  } finally {
    await page.viewport(width, height);
  }
});

it("switches the theme from its menu", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => shadow().querySelector<HTMLElement>("[aria-label^='Theme: ']"))).click();
  const dark = await until(() =>
    [...shadow().querySelectorAll<HTMLElement>("[role='menuitemradio']")].find(
      (element) => element.textContent == "Dark"
    )
  );
  dark.click();
  await until(() => shadow().querySelector("[aria-label='Theme: Dark']"));
  expect(shadow().querySelector(".dark")).not.toBeNull();
});

it("docks on any side, and remembers it", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const dock = await until(() => shadow().querySelector<HTMLElement>("[role='region']"));
  expect(dock.dataset.side).toBe("bottom");
  expect(shadow().textContent).not.toContain("protocol");
  await dockTo("Right");
  const right = await until(() => shadow().querySelector<HTMLElement>("[data-side='right']"));
  expect(right.getBoundingClientRect().right).toBe(window.innerWidth);
  // 420 px, or the viewport less 40 when narrower.
  const width = Math.min(420, window.innerWidth - 40);
  expect(right.style.width).toBe(`${width}px`);
  expect(JSON.parse(localStorage.getItem("wordgard-devtools:dock") ?? "{}")).toMatchObject({
    side: "right",
    size: width,
  });
  await dockTo("Top");
  const top = await until(() => shadow().querySelector<HTMLElement>("[data-side='top']"));
  expect(top.getBoundingClientRect().top).toBe(0);
});

it("pauses: the editor is detached and the panel shows it, until resumed", async () => {
  const editor = open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  await until(() => entryOf(editor)?.attached);
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Pause the devtool']"))
  ).click();
  await until(() => !entryOf(editor)?.attached);
  const resume = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      b.textContent?.includes("The devtool is paused")
    )
  );
  resume.click();
  await until(() => entryOf(editor)?.attached);
  expect(shadow().textContent).not.toContain("The devtool is paused");
});

it("switches tabs from the keyboard", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const tabs = await until(() => {
    const found = [...shadow().querySelectorAll<HTMLElement>("[role='tab']")];
    return found.length > 0 && found;
  });
  tabs[0]?.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(shadow().activeElement?.textContent).toBe("Selection");
  await userEvent.keyboard("{Enter}");
  await until(() => tabs[1]?.getAttribute("aria-selected") == "true");
  // One tab stop: the selected tab.
  expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1, -1, -1]);
});

it("puts the title on its own row when docked at a side, and keeps every tab visible", async () => {
  open("first", "<p>Alpha</p>");
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "right", size: 260, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const title = await until(() =>
    [...shadow().querySelectorAll("div")].find((d) => d.textContent == "Wordgard DevTools")
  );
  expect(title.className).toContain("bg-muted");
  const tabs = await until(() => {
    const found = [...shadow().querySelectorAll<HTMLElement>("[role='tab']")];
    return found.length > 0 && found;
  });
  const dock = await until(() => shadow().querySelector<HTMLElement>("[role='region']"));
  const right = dock.getBoundingClientRect().right;
  expect(tabs.every((tab) => tab.getBoundingClientRect().right <= right + 0.5)).toBe(true);
});

it("disables the editor picker and pick while paused, and makes the content inert", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Pause the devtool']"))
  ).click();
  await until(() => shadow().textContent?.includes("The devtool is paused"));
  expect(shadow().querySelector("[aria-label='Pick a node in the page']")).toBeNull();
  expect(
    shadow().querySelector<HTMLElement>("[aria-label='Editor']")?.hasAttribute("data-disabled")
  ).toBe(true);
  expect(shadow().querySelector("[inert]")).not.toBeNull();
});

it("puts the reopen button in the chosen corner, as an icon when chosen", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const choose = async (text: string) => {
    (await until(() => shadow().querySelector<HTMLElement>("[aria-label='Settings']"))).click();
    const item = await until(() =>
      [...shadow().querySelectorAll<HTMLElement>("[role^='menuitem']")].find(
        (element) => element.textContent == text
      )
    );
    item.click();
    await until(() => !shadow().querySelector("[role='menu']"));
  };
  await choose("Top left");
  await choose("Show as icon");
  shadow().querySelector<HTMLElement>("[aria-label='Close']")?.click();
  const reopen = await until(() =>
    shadow().querySelector<HTMLElement>("[aria-label='Open Wordgard DevTools']")
  );
  expect(reopen.textContent).toBe("");
  expect(reopen.querySelector("svg")).not.toBeNull();
  const place = reopen.getBoundingClientRect();
  expect(place.top).toBeLessThan(40);
  expect(place.left).toBeLessThan(40);
  expect(JSON.parse(localStorage.getItem("wordgard-devtools:dock") ?? "{}")).toMatchObject({
    corner: "top-left",
    minimized: true,
  });
});

it("shows the reopen button's tooltip", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => shadow().querySelector<HTMLElement>("[aria-label='Close']"))).click();
  const reopen = await until(() =>
    shadow().querySelector<HTMLElement>("[aria-label='Open Wordgard DevTools']")
  );
  await userEvent.hover(reopen);
  await until(() =>
    [...shadow().querySelectorAll("[data-slot='tooltip-content']")].some(
      (t) => t.textContent == "Open Wordgard DevTools"
    )
  );
});

it("shows the shown tab's guide, with links to Wordgard's reference", async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='About the Structure tab']"))
  ).click();
  const popup = await until(() =>
    shadow().querySelector<HTMLElement>("[data-slot='popover-content']")
  );
  expect(popup.textContent).toContain("tree of nested boxes");
  const link = popup.querySelector<HTMLAnchorElement>("a[href^='https://wordgard.net/docs/ref/']");
  expect(link?.target).toBe("_blank");
  await userEvent.keyboard("{Escape}");
  await until(() => !shadow().querySelector("[data-slot='popover-content'][data-open]"));
  [...shadow().querySelectorAll<HTMLElement>("[role='tab']")]
    .find((t) => t.textContent == "Log")
    ?.click();
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='About the Log tab']"))
  ).click();
  await until(() =>
    shadow()
      .querySelector("[data-slot='popover-content']")
      ?.textContent?.includes("Recorded transactions")
  );
});
