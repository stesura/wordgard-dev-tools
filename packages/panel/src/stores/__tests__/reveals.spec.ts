import { expect, it, vi } from "vitest";
import type { Tab } from "../../tabs/tabs.ts";
import { createReveals } from "../reveals.ts";

const setup = () => {
  const tabs: Tab[] = [];
  const reveals = createReveals((tab) => tabs.push(tab));
  const heard = vi.fn();
  reveals.api.onReveal(heard);
  return { ...reveals, tabs, heard };
};

it("switches to each reveal's tab and tells the listeners", () => {
  const { api, tabs, heard } = setup();
  api.showNode(1, [0]);
  api.showType(1, "heading");
  api.showField(1, 2);
  api.showExtensions(1);
  api.showLogEntry(1, 5);
  api.showDom(1, [1]);
  expect(tabs).toEqual(["structure", "schema", "fields", "extensions", "log", "dom"]);
  expect(heard).toHaveBeenCalledTimes(6);
});

it("gives a reveal once, to its own editor's tab", () => {
  const { api } = setup();
  api.showNode(1, [0, 2]);
  api.showType(1, "strong", "mark");
  api.showField(1, 3);
  api.showExtensions(1);
  api.showLogEntry(1, 7);
  api.showDom(1, [4]);
  expect(api.takeReveal(2)).toBeNull();
  expect(api.takeFieldReveal(2)).toBeNull();
  expect(api.takeReveal(1)).toEqual([0, 2]);
  expect(api.takeReveal(1)).toBeNull();
  expect(api.takeTypeReveal(1)).toEqual({ kind: "mark", name: "strong" });
  expect(api.takeTypeReveal(1)).toBeNull();
  expect(api.takeFieldReveal(1)).toBe(3);
  expect(api.takeFieldReveal(1)).toBeNull();
  expect(api.takeExtensionsReveal(1)).toBe(true);
  expect(api.takeExtensionsReveal(1)).toBe(false);
  expect(api.takeLogReveal(1)).toBe(7);
  expect(api.takeLogReveal(1)).toBeNull();
  expect(api.takeDomReveal(1)).toEqual([4]);
  expect(api.takeDomReveal(1)).toBeNull();
});

it("asks for a node's decorations only when shown with them, and a later node forgets it", () => {
  const { api } = setup();
  expect(api.takeDecorationsReveal(1)).toBe(false);
  api.showNode(1, [0], { decorations: true });
  expect(api.takeDecorationsReveal(1)).toBe(true);
  expect(api.takeDecorationsReveal(1)).toBe(false);
  api.showNode(1, [0], { decorations: true });
  api.showNode(1, [1]);
  expect(api.takeDecorationsReveal(1)).toBe(false);
});

it("aims at a node without switching or telling, until notified", () => {
  const { api, aim, notify, tabs, heard } = setup();
  api.showNode(1, [0], { decorations: true });
  aim(2, [3]);
  expect(tabs).toEqual(["structure"]);
  expect(heard).toHaveBeenCalledTimes(1);
  expect(api.takeDecorationsReveal(1)).toBe(false);
  notify();
  expect(heard).toHaveBeenCalledTimes(2);
  expect(api.takeReveal(2)).toEqual([3]);
});

it("stops telling a listener once unsubscribed", () => {
  const { api } = setup();
  const listener = vi.fn();
  const stop = api.onReveal(listener);
  api.showExtensions(1);
  stop();
  api.showExtensions(1);
  expect(listener).toHaveBeenCalledOnce();
});
