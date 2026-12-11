import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  line,
  button,
  setup,
  panelOf,
  pick,
  banner,
  closeButton,
  broken,
  cleanup,
} from "./state-fixture.ts";

afterEach(cleanup);

it("downloads the state as a JSON file", async () => {
  const editor = await setup();
  const blobs: Blob[] = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    if (blob instanceof Blob) blobs.push(blob);
    return "blob:state";
  });
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const created = vi.spyOn(document, "createElement");
  (await until(() => button("Download the state as a JSON file"))).click();
  await until(() => blobs.length == 1);
  expect(clicked).toHaveBeenCalledOnce();
  const link = created.mock.results
    .map((result) => result.value)
    .find((value) => value instanceof HTMLAnchorElement);
  expect(link?.download).toMatch(/^wordgard-state-.*\.json$/);
  expect(JSON.parse(await (blobs[0] ?? new Blob()).text()).doc).toEqual(editor.state.doc.toJSON());
});

it("replaces the state from a file, with a banner that stays until closed", async () => {
  const editor = await setup();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const doc = {
      type: "Doc",
      content: [{ type: "Paragraph", content: [{ type: "Text", param: "Replaced" }] }],
    };
    pick(new File([JSON.stringify({ doc, selection: { type: "text", anchor: 1 } })], "state.json"));
    await vi.waitUntil(() => banner()?.getAttribute("role") == "status");
    expect(banner()?.textContent).toContain("State replaced from state.json");
    expect(banner()?.parentElement?.className).toContain("green");
    expect(editor.state.doc.textContent()).toBe("Replaced");
    // No timer closes it.
    vi.advanceTimersByTime(60_000);
    expect(banner()).not.toBeNull();
    expect(banner()?.closest("[data-closing]")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
  // The button is outside the live region: announced, it would be read out.
  expect(banner()?.querySelector("button")).toBeNull();
  await userEvent.click(await until(() => closeButton()));
  // Closing: its height eases to nothing, then it goes; focus goes to the tree.
  const closing = await until(() => banner()?.closest<HTMLElement>("[data-closing]"));
  expect(getComputedStyle(closing).transitionProperty).toContain("grid-template-rows");
  expect(shadow().activeElement?.getAttribute("aria-label")).toBe("State");
  await until(() => !banner());
  expect(shadow().activeElement?.getAttribute("aria-label")).toBe("State");
});

it("replaces a banner with the next one", async () => {
  await setup();
  pick(broken());
  await until(() => banner()?.textContent?.includes("broken.json isn't JSON"));
  pick(new File(["[1"], "other.json"));
  await until(() => banner()?.textContent?.includes("other.json isn't JSON"));
  expect(panelOf()?.querySelectorAll("p[role='alert']")).toHaveLength(1);
});

it("closes the banner when the tab is hidden", async () => {
  await setup();
  pick(broken());
  await until(() => banner());
  (await until(() => tab("Structure"))).click();
  // The tab stays mounted, hidden: the banner goes as it hides.
  await until(() => !banner());
  (await until(() => tab("State"))).click();
  await until(() => line("$/doc/type"));
  expect(banner()).toBeNull();
});

it("closes the banner when the editor changes", async () => {
  await setup();
  const second = Wordgard.create({
    parent: document.body,
    doc: "<p>Second</p>",
    config: [basicSchema(), wordgardDevtools({ name: "second" })],
  });
  try {
    pick(broken());
    await until(() => banner());
    const choose = async (second: boolean) => {
      (await until(() => shadow().querySelector<HTMLElement>("[aria-label='Editor']"))).click();
      (
        await until(() =>
          [...shadow().querySelectorAll<HTMLElement>("[role='option']")].find(
            (option) => Boolean(option.textContent?.includes("second")) == second
          )
        )
      ).click();
    };
    await choose(true);
    await until(() => line("$/doc/content/0/content/0/param")?.textContent?.includes("Second"));
    expect(banner()).toBeNull();
    await choose(false);
    await until(() => line("$/doc/content/0/content/0/param")?.textContent?.includes("Hi"));
    expect(banner()).toBeNull();
  } finally {
    second.dom.remove();
  }
});

it("closes the banner when the panel closes", async () => {
  await setup();
  pick(broken());
  await until(() => banner());
  (await until(() => shadow().querySelector<HTMLElement>("[aria-label='Close']"))).click();
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Open Wordgard DevTools']"))
  ).click();
  // Back on the State tab, the banner gone.
  await until(() => line("$/doc/type"));
  expect(banner()).toBeNull();
});

it("refuses a file that isn't a state of the schema, with a red banner", async () => {
  const editor = await setup();
  const before = editor.state.doc;
  vi.spyOn(console, "error").mockImplementation(() => {});
  pick(broken());
  await until(() => banner()?.textContent?.includes("broken.json isn't JSON"));
  expect(banner()?.getAttribute("role")).toBe("alert");
  expect(banner()?.parentElement?.className).toContain("destructive");
  const doc = {
    type: "Doc",
    content: [{ type: "Paragraph", content: [{ type: "Paragraph", content: [] }] }],
  };
  pick(new File([JSON.stringify({ doc, selection: { type: "text", anchor: 1 } })], "nested.json"));
  await until(() => banner()?.textContent?.includes("Couldn't replace the state"));
  expect(editor.state.doc).toBe(before);
});
