import { expect, it } from "vitest";
import { whenRendered } from "../dom.ts";

it("waits frames for an element, giving up after the last", async () => {
  let frames = 0;
  const found = document.createElement("div");
  expect(await whenRendered(() => (++frames == 3 ? found : null))).toBe(found);
  expect(frames).toBe(3);
  frames = 0;
  expect(
    await whenRendered(() => {
      frames++;
      return null;
    }, 4)
  ).toBeNull();
  expect(frames).toBe(4);
});
