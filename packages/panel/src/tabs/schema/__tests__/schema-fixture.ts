import { Node, Plot } from "wordgard/doc";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

export const live: { wg: Wordgard | null; mounted: MountedDevtools | null } = {
  wg: null,
  mounted: null,
};

export const card = (key: string) => shadow().querySelector<HTMLElement>(`[data-type='${key}']`);

export const Callout = Plot.define("Callout", {
  blockContent: Node.Group.Textblock,
  group: Node.Group.Content,
  shape: { element: "aside" },
});

export const setup = async () => {
  live.wg = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [basicSchema(), wordgardDevtools({ name: "s" })],
  });
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Schema"))).click();
  return until(() => card("node-Paragraph"));
};

export const section = (name: string) =>
  shadow().querySelector<HTMLElement>(`section[aria-label='${name}']`);

export const toggle = (scope: ParentNode, text: string) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find(
    (b) => b.textContent == text
  );

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  live.wg?.dom.remove();
  live.wg = null;
  localStorage.clear();
};
