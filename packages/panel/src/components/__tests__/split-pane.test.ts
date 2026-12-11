import { afterEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../../index.ts";
import { settled, shadow, tab, until } from "../../__tests__/helpers.ts";

let wg: Wordgard | null = null;
let mounted: MountedDevtools | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  wg?.dom.remove();
  wg = null;
  localStorage.clear();
});

it("resizes the side pane, which never collapses, and keeps its size", async () => {
  wg = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [basicSchema(), wordgardDevtools()],
  });
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 500, collapsed: false })
  );
  mounted = mountDevtools();
  await mounted.ready;
  const handle = await until(() =>
    shadow().querySelector<HTMLElement>("[data-slot='resizable-handle']")
  );
  const pane = await until(() => shadow().querySelector<HTMLElement>("[aria-label='Node']"));
  const vertical = handle.getAttribute("aria-orientation") == "horizontal";
  const size = () =>
    vertical ? pane.getBoundingClientRect().height : pane.getBoundingClientRect().width;
  handle.focus();
  // To the end: the content as large as it goes, the pane at its minimum, not collapsed.
  await userEvent.keyboard("{End}");
  await until(() => size() > 0 && size() <= (vertical ? 81 : 201));
  expect(size()).toBeGreaterThanOrEqual(vertical ? 79 : 199);
  await until(() => localStorage.getItem("wordgard-devtools:pane"));
});

it("keeps a wide tab's content mounted when tabs switch", async () => {
  await page.viewport(1200, 800);
  try {
    wg = Wordgard.create({
      parent: document.body,
      doc: "<p>Hi</p>",
      config: [basicSchema(), wordgardDevtools()],
    });
    mounted = mountDevtools();
    await mounted.ready;
    const structure = await until(() =>
      shadow().querySelector<HTMLElement>("[aria-label='Document structure']")
    );
    // Side by side: the handle is a vertical line.
    expect(
      shadow().querySelector("[data-slot='resizable-handle']")?.getAttribute("aria-orientation")
    ).toBe("vertical");
    tab("State")?.click();
    await until(() => shadow().querySelector("[aria-label='State'] [data-line]"));
    tab("Structure")?.click();
    await settled();
    expect(shadow().querySelector("[aria-label='Document structure']")).toBe(structure);
  } finally {
    await page.viewport(414, 896);
  }
});
