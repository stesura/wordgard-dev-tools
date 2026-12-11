import { expect, it } from "vitest";
import type { LogRow } from "@stesura/wordgard-dev-tools";
import { flags, flushTitle, isSlow, ms, rowMove } from "../log-format.ts";

const row = (patch: Partial<LogRow>): LogRow => ({
  index: 0,
  time: 0,
  userEvent: null,
  appended: false,
  docChanged: false,
  selectionSet: false,
  effects: 0,
  annotations: [],
  dispatchMs: null,
  flushMs: null,
  flush: null,
  agentFlush: false,
  ...patch,
});

it("formats a log row's timings and flags", () => {
  expect(ms(null)).toBe("–");
  expect(ms(2.345)).toBe("2.3");
  expect(ms(999.94)).toBe("999.9");
  expect(ms(1234.5)).toBe("1235");
  expect(isSlow(row({ dispatchMs: 17 }))).toBe(true);
  expect(isSlow(row({ dispatchMs: 3, flushMs: 16 }))).toBe(false);
  expect(flags(row({ docChanged: true, annotations: ["focus"], appended: true }))).toEqual([
    "doc",
    "focus",
    "app",
  ]);
  expect(flushTitle(row({}))).toBe("Not drawn yet");
  expect(flushTitle(row({ flush: 3, agentFlush: true }))).toBe(
    "Flush #3, forced by DevTools' own read"
  );
});

it("moves the selection by a key, clamped to the rows", () => {
  expect(rowMove("ArrowDown", 0, 30)).toBe(1);
  expect(rowMove("ArrowUp", 0, 30)).toBe(0);
  expect(rowMove("PageDown", 25, 30)).toBe(29);
  expect(rowMove("PageUp", 15, 30)).toBe(5);
  expect(rowMove("Home", 15, 30)).toBe(0);
  expect(rowMove("End", 0, 30)).toBe(29);
  // None selected: from past the last.
  expect(rowMove("ArrowUp", -1, 30)).toBe(29);
  expect(rowMove("ArrowDown", -1, 30)).toBe(29);
  expect(rowMove("Enter", 3, 30)).toBeNull();
});
