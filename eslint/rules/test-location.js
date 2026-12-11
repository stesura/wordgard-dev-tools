/**
 * Stesura's eslint-config rule: a spec or test file sits directly in a `__tests__/` folder beside
 * the code it tests, and a spec is named after a module beside that folder. A `.test` file (an
 * integration test, editors on a page) may span several modules.
 */

import { existsSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const TEST_FILE = /\.(spec|test)\.[cm]?[jt]sx?$/;
const SIBLING_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];

const hasSibling = (folder, name) =>
  SIBLING_EXTENSIONS.some((extension) => existsSync(join(folder, name + extension))) ||
  statSync(join(folder, name), { throwIfNoEntry: false })?.isDirectory() === true;

/** @type {import("eslint").Rule.RuleModule} */
export const testLocationRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Put specs and tests in `__tests__/`, specs named after their module." },
    messages: {
      outsideTests:
        "A spec or test file sits directly in a `__tests__/` folder, beside the code it tests.",
      noSibling:
        "`{{file}}` names no module beside `__tests__/`: name a spec after the module it tests (`<module>.spec.ts`, or `<module>.<scenario>.spec.ts`); a test spanning several modules is `.test.ts`.",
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
    return {
      Program: () => {
        const loc = { line: 1, column: 0 };
        if (basename(folder) !== "__tests__") context.report({ loc, messageId: "outsideTests" });
        else if (match[1] === "spec" && !hasSibling(dirname(folder), file.split(".")[0])) {
          context.report({ loc, messageId: "noSibling", data: { file } });
        }
      },
    };
  },
};
