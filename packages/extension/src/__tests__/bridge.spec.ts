import { PROTOCOL, SOURCE } from "@stesura/wordgard-dev-tools";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fake, resetBrowser } from "../../__mocks__/wxt/browser.ts";
import { startBridge } from "../bridge.ts";

vi.mock("wxt/browser", () => import("../../__mocks__/wxt/browser.ts"));

// The isolated world's `window`, as far as the bridge uses it: its events, and what it posts.
const createPage = () => {
  const posted: unknown[] = [];
  const page = Object.assign(new EventTarget(), {
    posted,
    postMessage: (message: unknown) => posted.push(message),
    __wordgardDevtoolsBridge: undefined,
  });
  return page;
};
let page = createPage();

/** A message event on the page, from `source` (the page itself by default). */
const fromPage = (data: unknown, source: unknown = page) =>
  page.dispatchEvent(Object.assign(new Event("message"), { data, source }));

const port = () => {
  const found = fake.connected.at(-1);
  if (!found) throw new Error("Not connected");
  return found;
};

const kinds = () =>
  page.posted.map((message) =>
    typeof message == "object" && message && "kind" in message ? message.kind : null
  );

beforeEach(() => {
  resetBrowser();
  page = createPage();
  vi.stubGlobal("window", page);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("connects, pings the page, and passes the background's requests to it", () => {
  startBridge();
  expect(fake.connected).toHaveLength(1);
  expect(kinds()).toEqual(["ping"]);
  port().receive({ id: 3, request: { type: "listEditors" } });
  expect(page.posted.at(-1)).toEqual({
    source: SOURCE,
    v: PROTOCOL,
    kind: "request",
    id: 3,
    request: { type: "listEditors" },
  });
});

it("passes the agent's announcements, replies and pushes to the background", () => {
  startBridge();
  const agent = { version: "x", protocol: PROTOCOL };
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "announce", agent });
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "reply", id: 3, reply: { ok: true, value: 1 } });
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "push", push: { type: "editorsChanged" } });
  expect(port().posted).toEqual([
    { type: "announce", v: PROTOCOL, agent },
    { type: "reply", v: PROTOCOL, id: 3, reply: { ok: true, value: 1 } },
    { type: "push", v: PROTOCOL, push: { type: "editorsChanged" } },
  ]);
});

it("ignores other messages: not the agent's, from another window, or its own requests", () => {
  startBridge();
  fromPage({ source: "elsewhere", kind: "push", push: {} });
  fromPage("text");
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "push", push: {} }, {});
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "request", id: 1, request: {} });
  expect(port().posted).toEqual([]);
});

it("tells the page when the background goes, and connects again when injected again", () => {
  startBridge();
  const first = port();
  first.drop();
  expect(kinds()).toEqual(["ping", "detach"]);
  // Nothing goes to a closed port.
  fromPage({ source: SOURCE, v: PROTOCOL, kind: "push", push: { type: "editorsChanged" } });
  expect(first.posted).toEqual([]);
  startBridge();
  expect(fake.connected).toHaveLength(2);
  expect(kinds()).toEqual(["ping", "detach", "ping"]);
});

it("connects again when the page comes back from the back/forward cache", () => {
  startBridge();
  port().drop();
  page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }));
  expect(fake.connected).toHaveLength(1);
  page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  expect(fake.connected).toHaveLength(2);
});
