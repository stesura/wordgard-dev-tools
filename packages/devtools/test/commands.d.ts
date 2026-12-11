import type { NodeRun } from "./node-command.ts";

declare module "vitest/browser" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- merges into Vitest's BrowserCommands
  interface BrowserCommands {
    runNode: (script: string) => Promise<NodeRun>;
  }
}
