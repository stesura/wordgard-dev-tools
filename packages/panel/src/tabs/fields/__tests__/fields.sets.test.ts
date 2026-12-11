import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Leaf } from "wordgard/doc";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  row,
  pane,
  tracking,
  bump,
  setup,
  notes,
  list,
  selectedField,
  cleanup,
  live,
} from "./fields-fixture.ts";

afterEach(cleanup);

it("shows a set field's entries, links them to the Structure, and flags it unmapped", async () => {
  const editor = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [basicSchema(), notes, wordgardDevtools({ name: "s", fields: { notes } })],
  });
  live.wg = editor;
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Fields"))).click();
  (await until(() => row("notes"))).click();
  expect(row("notes")?.textContent).toContain("RangeSet(1)");
  await tracking();
  editor.dispatch({ changes: { from: 1, insert: [Leaf.text("XY")] } });
  const badge = await until(() => pane()?.querySelector<HTMLElement>("[data-set-verdict]"));
  expect(badge.dataset.setVerdict).toBe("moved");
  expect(badge.textContent).toBe("kept, not mapped");
  const entries = await until(() => pane()?.querySelector("[aria-label='Entries']"));
  expect(pane()?.textContent).toContain("RangeSet: 1 ranges");
  expect(entries.textContent).toContain('{"text":"hi"');
  [...entries.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent == "1–3")
    ?.click();
  await until(() => tab("Structure")?.getAttribute("aria-selected") == "true");
  // Position 1, before the text: the paragraph.
  await until(
    () => shadow().querySelector("[data-path='0']")?.getAttribute("aria-selected") == "true"
  );
});

it("filters the fields by a search, again as they change", async () => {
  const editor = await setup();
  const options = () =>
    [...shadow().querySelectorAll("[aria-label='State fields'] [role='option']")].map((option) =>
      option.getAttribute("data-field")
    );
  const total = options().length;
  const input = await until(() =>
    shadow().querySelector<HTMLInputElement>("[aria-label='Search the fields']")
  );
  await userEvent.click(input);
  await userEvent.keyboard("COUNT");
  await until(() => options().length == 1);
  expect(options()).toEqual(["counter"]);
  expect(shadow().textContent).toContain(`1 of ${total} fields`);
  // Down goes to the first field shown.
  list()?.focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(selectedField()).toBe("counter");

  await userEvent.clear(input);
  await userEvent.type(input, "98765");
  await until(() => shadow().textContent?.includes("No fields match."));
  // Searched again on each load: the counter's new value matches.
  editor.dispatch({ effects: bump.of(98765) });
  await until(() => options().includes("counter"));

  await userEvent.click(input);
  await userEvent.keyboard("{Escape}");
  await until(() => options().length == total);
});
