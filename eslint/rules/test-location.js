/**
 * A unit test is `__tests__/<module>.spec.ts`, named after a module beside that folder; an
 * integration or end to end test is `test/*.test.ts` or `e2e/*.test.ts`. Adapted from Stesura's
 * eslint-config, where `.test` files sit in `__tests__/` too.
 */

import { existsSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const TEST_FILE = /\.(spec|test)\.[cm]?[jt]sx?$/;
const SIBLING_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];
const TEST_FOLDERS = new Set(["test", "e2e"]);

const hasSibling = (folder, name) =>
  SIBLING_EXTENSIONS.some((extension) => existsSync(join(folder, name + extension))) ||
  statSync(join(folder, name), { throwIfNoEntry: false })?.isDirectory() === true;

/** @type {import("eslint").Rule.RuleModule} */
export const testLocationRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Put specs in `__tests__/` and tests in `test/` or `e2e/`." },
    messages: {
      specOutside: "A spec sits directly in a `__tests__/` folder, beside the module it tests.",
      testOutside: "A `.test` file sits directly in a package's `test/` or `e2e/` folder.",
      noSibling:
        "`{{file}}` names no module beside `__tests__/`: name a spec after the module it tests (`<module>.spec.ts`, or `<module>.<scenario>.spec.ts`); a test spanning several modules is a `.test.ts` in `test/`.",
    },
    schema: [],
  },
  create: (context) => {
    // The file on disk: a processor's virtual name isn't one.
    const filename = context.physicalFilename;
    const file = basename(filename);
    const match = TEST_FILE.exec(file);
    if (!match) return {};
    const folder = dirname(filename);
    const isSpec = match[1] === "spec";
    return {
      Program: () => {
        const loc = { line: 1, column: 0 };
        if (!isSpec) {
          if (!TEST_FOLDERS.has(basename(folder)))
            context.report({ loc, messageId: "testOutside" });
        } else if (basename(folder) !== "__tests__") {
          context.report({ loc, messageId: "specOutside" });
        } else if (!hasSibling(dirname(folder), file.split(".")[0])) {
          context.report({ loc, messageId: "noSibling", data: { file } });
        }
      },
    };
  },
};
