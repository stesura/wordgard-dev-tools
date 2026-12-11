import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { item, rightClick, shadow, until } from "../../../__tests__/helpers.ts";
import { card, setup, cleanup, live } from "./schema-fixture.ts";

afterEach(cleanup);

it("shows the selected type's spec as JSON beside the list", async () => {
  const paragraph = await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  expect(spec()?.textContent).toContain("Select a node type");
  paragraph.click();
  await until(() => spec()?.textContent?.includes("Paragraphnode"));
  expect(spec()?.querySelector("pre")?.textContent).toContain('"inlineContent": true');
  (await until(() => card("mark-Strong"))).click();
  await until(() => spec()?.textContent?.includes("Strongmark"));
  const logged: unknown[][] = [];
  const log = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  spec()
    ?.querySelector<HTMLButtonElement>(`[aria-label="Log the Strong mark type to the console"]`)
    ?.click();
  await until(() => logged.some((args) => args[0] == "[wordgard-devtools] the Strong mark type"));
  log.mockRestore();
  (await until(() => card("group-Textblock"))).click();
  await until(() => spec()?.textContent?.includes("Textblocknode group"));
});

it("closes the JSON pane, and shows it again on a double click or from a card's menu", async () => {
  const paragraph = await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  (
    await until(() => spec()?.querySelector<HTMLButtonElement>("[aria-label='Close the JSON']"))
  ).click();
  await until(() => !spec());
  paragraph.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await until(() => spec()?.textContent?.includes("Paragraphnode"));
  spec()?.querySelector<HTMLButtonElement>("[aria-label='Close the JSON']")?.click();
  await until(() => !spec());

  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  const strong = await until(() => card("mark-Strong"));
  rightClick(strong);
  (await until(() => item("Show JSON"))).click();
  await until(() => spec()?.textContent?.includes("Strongmark"));
  // The pane is open: no "Show JSON".
  rightClick(strong);
  await until(() => item("Log JSON"));
  expect(item("Show JSON")).toBeUndefined();
  (await until(() => item("Log JSON"))).click();
  await until(() =>
    logged.some((args) => args[0] == "[wordgard-devtools] the Strong mark type's spec")
  );
  rightClick(strong);
  (await until(() => item("Copy JSON"))).click();
  await until(() => copied.some((text) => text.includes('"name": "Strong"')));
  // A group has no live object to log: only its JSON.
  const group = await until(() => card("group-Content"));
  rightClick(group);
  await until(() => item("Log JSON"));
  expect(item("Log to console")).toBeUndefined();
  (await until(() => item("Log JSON"))).click();
  await until(() => logged.some((args) => args[0] == "[wordgard-devtools] the Content node group"));
  vi.restoreAllMocks();
});

it("saves the JSON pane closed, and shows it again from the Nodes bar", async () => {
  await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  const show = () =>
    shadow().querySelector<HTMLButtonElement>(
      "section[aria-label='Nodes'] [aria-label='Show the JSON']"
    );
  expect(show()).toBeNull();
  (
    await until(() => spec()?.querySelector<HTMLButtonElement>("[aria-label='Close the JSON']"))
  ).click();
  await until(() => !spec());
  expect(localStorage.getItem("wordgard-devtools:schema-json")).toBe("false");
  live.mounted?.unmount();
  live.wg?.dom.remove();

  await setup();
  expect(spec()).toBeNull();
  (await until(show)).click();
  await until(() => spec());
  expect(show()).toBeNull();
  expect(localStorage.getItem("wordgard-devtools:schema-json")).toBe("true");
});

it("switches a type's JSON between its spec and what applies", async () => {
  const paragraph = await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  const toggle = (name: string) =>
    [...(spec()?.querySelectorAll<HTMLButtonElement>("button[aria-pressed]") ?? [])].find(
      (button) => button.textContent == name
    );
  paragraph.click();
  (await until(() => toggle("Effective"))).click();
  // Not in Paragraph's spec: noted.
  await until(() => spec()?.textContent?.includes('"isolating": false,  // default'));
  expect(spec()?.textContent).toContain("// from the schema");
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  spec()?.querySelector<HTMLButtonElement>("[aria-label='Copy the JSON']")?.click();
  // The values, without the comments.
  await until(() => copied.some((text) => JSON.parse(text).isolating === false));
  // The view stays with the next type; a group has only one.
  (await until(() => card("mark-Strong"))).click();
  await until(() => spec()?.textContent?.includes('"spanning"'));
  (await until(() => card("group-Content"))).click();
  await until(() => spec()?.textContent?.includes("Contentnode group"));
  expect(toggle("Effective")).toBeUndefined();
  vi.restoreAllMocks();
});

it("explains each section from its bar", async () => {
  await setup();
  const popup = () => shadow().querySelector<HTMLElement>("[data-slot='popover-content']");
  const sections = [
    {
      label: "About the nodes",
      text: "Each node type in the schema",
      link: "#doc.Plot.Spec.defining",
    },
    { label: "About the marks", text: "Each mark type", link: "#doc.Mark.Spec.inclusive" },
    {
      label: "About the node groups",
      text: "Groups are used to specify parent-child relationships between nodes",
      link: "#doc.Node.Group.Textblock",
    },
  ];
  for (const { label, text, link } of sections) {
    (
      await until(() => shadow().querySelector<HTMLButtonElement>(`[aria-label='${label}']`))
    ).click();
    await until(() => popup()?.textContent?.includes(text));
    // Terms link to their entry in Wordgard's reference.
    expect(popup()?.querySelector(`a[href$='${link}']`)).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await until(() => !popup());
  }
});

it("explains spec and effective, for a node type or a mark type, and not for a group", async () => {
  const paragraph = await setup();
  const spec = () => shadow().querySelector<HTMLElement>("[aria-label='Spec']");
  const guide = () =>
    spec()?.querySelector<HTMLButtonElement>("[aria-label='About spec and effective']");
  const popup = () => shadow().querySelector<HTMLElement>("[data-slot='popover-content']");
  paragraph.click();
  (await until(() => guide())).click();
  await until(() => popup()?.textContent?.includes("Spec is the node type as defined"));
  await userEvent.keyboard("{Escape}");
  await until(() => !popup());
  (await until(() => card("mark-Strong"))).click();
  (await until(() => guide())).click();
  await until(() => popup()?.textContent?.includes("Spec is the mark type as defined"));
  await userEvent.keyboard("{Escape}");
  await until(() => !popup());
  (await until(() => card("group-Content"))).click();
  await until(() => spec()?.textContent?.includes("Contentnode group"));
  expect(guide()).toBeNull();
});
