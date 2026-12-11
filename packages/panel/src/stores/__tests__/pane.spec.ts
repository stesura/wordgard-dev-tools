import { afterEach, expect, it, vi } from "vitest";
import { createPane } from "../pane.ts";

const KEY = "wordgard-devtools:test-pane";

afterEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

it("opens, toggles and saves; runs onOpen only as it opens", () => {
  const onOpen = vi.fn();
  const { pane } = createPane(KEY, false, onOpen);
  expect(pane.open.get()).toBe(false);
  pane.toggle();
  expect(pane.open.get()).toBe(true);
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(createPane(KEY, false).pane.open.get()).toBe(true);
  pane.set(false);
  expect(onOpen).toHaveBeenCalledTimes(1);
});

it("closing returns focus to the button", () => {
  const { pane, button: ref } = createPane(KEY, true);
  const button = document.createElement("button");
  document.body.append(button);
  ref(button);
  pane.close();
  expect(pane.open.get()).toBe(false);
  expect(document.activeElement).toBe(button);
});
