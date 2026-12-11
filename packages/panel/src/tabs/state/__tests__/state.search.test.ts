import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";
import { line, button, setup, cleanup, live } from "./state-fixture.ts";

afterEach(cleanup);

it("searches keys and values, opening what holds the match", async () => {
  await setup();
  button("Collapse all")?.click();
  await until(() => !line("$/doc/type"));
  const input = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the state']")
  );
  await userEvent.click(input);
  await userEvent.keyboard("hi");
  // A value: its objects open, and it's focused.
  await until(() =>
    line("$/doc/content/0/content/0/param")?.className.includes("bg-yellow-500/40")
  );
  expect(line("$/doc/content/0/content/0/param")?.getAttribute("aria-selected")).toBe("true");
  expect(input.closest("div")?.textContent).toMatch(/1\/\d/);
  await userEvent.clear(input);
  await userEvent.keyboard("selection");
  // A key.
  await until(() => line("$/selection")?.className.includes("bg-yellow-500/40"));
  await userEvent.keyboard("{Escape}");
  await until(() => !line("$/selection")?.className.includes("bg-yellow-500"));
});

it("scrolls a search match far down the list into view", async () => {
  // Far more lines than fit: the match is drawn only once scrolled to.
  const paragraphs = Array.from({ length: 150 }, (_, n) => `<p>p${n}</p>`).join("");
  live.wg = Wordgard.create({
    parent: document.body,
    doc: `${paragraphs}<p>needle</p>`,
    config: [basicSchema(), wordgardDevtools()],
  });
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("State"))).click();
  await until(() => line("$/doc/type"));
  const match = "$/doc/content/150/content/0/param";
  expect(line(match)).toBeNull();
  const input = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the state']")
  );
  await userEvent.click(input);
  await userEvent.keyboard("needle");
  const found = await until(() => line(match));
  const tree = await until(() => shadow().querySelector<HTMLElement>("[aria-label='State']"));
  await until(() => {
    const shown = found.getBoundingClientRect();
    const view = tree.getBoundingClientRect();
    return shown.top >= view.top - 0.5 && shown.bottom <= view.bottom + 0.5;
  });
  expect(tree.scrollTop).toBeGreaterThan(0);
});

it("outlines the current search match, not only by a stronger tint", async () => {
  await setup();
  const input = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the state']")
  );
  await userEvent.click(input);
  await userEvent.keyboard("type");
  const lines = () => [
    ...shadow().querySelectorAll<HTMLElement>("[aria-label='State'] [data-line]"),
  ];
  const current = await until(() => lines().find((l) => l.className.includes("bg-yellow-500/40")));
  const others = lines().filter((l) => l.className.includes("bg-yellow-500/20"));
  expect(others.length).toBeGreaterThan(0);
  const outline = getComputedStyle(current);
  expect([outline.outlineStyle, outline.outlineWidth, outline.outlineOffset]).toEqual([
    "solid",
    "2px",
    "-2px",
  ]);
  expect(outline.outlineColor).not.toBe("rgba(0, 0, 0, 0)");
  // Others: an outline only forced colours draw.
  for (const other of others) expect(getComputedStyle(other).outlineColor).toBe("rgba(0, 0, 0, 0)");
});
