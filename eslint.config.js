// The rules are copied from Stesura's eslint-config (its guardrails), cut to what this repo uses.
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import eslintConfigPrettier from "eslint-config-prettier";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import commentLength from "eslint-plugin-comment-length";
import importX from "eslint-plugin-import-x";
import jsdoc from "eslint-plugin-jsdoc";
import noUnsanitized from "eslint-plugin-no-unsanitized";
import reactHooks from "eslint-plugin-react-hooks";
import regexp from "eslint-plugin-regexp";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

import { commentLinesRule } from "./eslint/rules/comment-lines.js";
import { testLocationRule } from "./eslint/rules/test-location.js";

const code = "{ts,tsx,js,cjs,mjs}";
const sources = ["**/*.{ts,tsx}"];
const tests = [`**/__tests__/**/*.${code}`, `**/*.spec.${code}`, `**/*.test.${code}`];
// With the test files, the helpers they share.
const testCode = [...tests, `**/test/**/*.${code}`, `**/e2e/**/*.${code}`, `**/__mocks__/**`];
const react = [
  "packages/panel/src/**/*.{ts,tsx}",
  "packages/panel/test/**/*.{ts,tsx}",
  "packages/extension/entrypoints/**/*.{ts,tsx}",
  "packages/extension/src/**/*.{ts,tsx}",
  "demo/src/**/*.{ts,tsx}",
];

// Arrow functions, not `function`. Methods stay allowed: a Rollup hook needs its `this`.
const arrowSyntax = [
  { selector: "FunctionDeclaration", message: "Use an arrow function." },
  {
    selector:
      "FunctionExpression:not(MethodDefinition > FunctionExpression):not(Property[method=true] > FunctionExpression)",
    message: "Use an arrow function.",
  },
];

const effectSyntax = [
  {
    selector:
      "CallExpression:matches([callee.name='useEffect'], [callee.object.name='React'][callee.property.name='useEffect'])",
    message:
      "No `useEffect` for derived state (compute it in render) or an event's work (do it in the handler): prefer an external store, a handler or a ref callback. Where an effect is right, disable with the reason.",
  },
];

const testSyntax = [
  {
    // The executor itself sleeping (`new Promise((r) => setTimeout(r, n))`), not a guard deeper in it.
    selector:
      "NewExpression[callee.name='Promise'] > :function > CallExpression[callee.name='setTimeout'], NewExpression[callee.name='Promise'] > :function > BlockStatement > ExpressionStatement > CallExpression[callee.name='setTimeout']",
    message:
      "No sleeps in tests: fake timers (`vi.useFakeTimers`), or wait for the condition (`vi.waitFor`).",
  },
  {
    selector:
      "CallExpression:matches([callee.object.name='test'][callee.property.name='setTimeout'], [callee.object.name='vi'][callee.property.name='setConfig'])",
    message: "No raised timeouts: a slow test is a finding, fix what makes it slow.",
  },
  {
    // `{ timeout }` options, and Vitest's numeric third argument (`it(name, fn, 10_000)`).
    selector:
      "CallExpression:matches([callee.name=/^(it|test|describe)$/], [callee.object.name=/^(it|test|describe)$/]) > ObjectExpression > Property[key.name='timeout'], CallExpression:matches([callee.name=/^(it|test|describe)$/], [callee.object.name=/^(it|test|describe)$/]) > Literal.arguments:nth-child(3)",
    message: "No raised timeouts: a slow test is a finding, fix what makes it slow.",
  },
];

// What a tool reads as `default`.
const defaultExportHomes = [
  "**/*.config.*",
  "**/*.d.ts",
  "packages/extension/entrypoints/**",
  "**/__mocks__/**",
];

/** The rules no inline comment may disable. */
const neverDisabled = [
  "@typescript-eslint/consistent-type-assertions",
  "@typescript-eslint/no-non-null-assertion",
  "@typescript-eslint/ban-ts-comment",
  "prefer-arrow-callback",
  "import-x/no-default-export",
  "max-params",
  "max-depth",
  "sonarjs/cognitive-complexity",
  "local/comment-lines",
  "local/test-location",
  // Its own rules, or a disable of `no-restricted-disable` would unlock the rest.
  "@eslint-community/eslint-comments/*",
];

const local = { rules: { "comment-lines": commentLinesRule, "test-location": testLocationRule } };

export default defineConfig(
  { ignores: ["**/dist/**", "**/.output/**", "**/.wxt/**", "**/node_modules/**"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Run by Node: tool configs, the lint rules and the scripts.
    files: ["**/*.{js,cjs,mjs}", "**/*.config.ts", "scripts/**"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error", reportUnusedInlineConfigs: "error" },
    plugins: { "@eslint-community/eslint-comments": eslintComments, local },
    rules: {
      "@eslint-community/eslint-comments/no-restricted-disable": ["error", ...neverDisabled],
      "@eslint-community/eslint-comments/require-description": "error",
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "@eslint-community/eslint-comments/no-use": [
        "error",
        { allow: ["eslint-disable-next-line"] },
      ],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      // A `_` parameter keeps its position (a mock's signature); a rest-omit binding drops a key.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "no-restricted-syntax": ["error", ...arrowSyntax],
      "prefer-arrow-callback": "error",
      "local/comment-lines": "error",
    },
  },
  {
    files: sources,
    plugins: {
      "import-x": importX,
      sonarjs,
      unicorn,
      jsdoc,
      regexp,
      "no-unsanitized": noUnsanitized,
      "comment-length": commentLength,
    },
    settings: {
      "import-x/resolver-next": [createTypeScriptImportResolver({ alwaysTryTypes: true })],
    },
    rules: {
      // Narrow with a guard or fix the type.
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/no-use-before-define": [
        "error",
        { functions: false, classes: true, variables: false },
      ],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "max-params": ["error", 4],
      "max-depth": ["error", 4],
      "sonarjs/cognitive-complexity": ["error", 25],
      "comment-length/limit-single-line-comments": ["error", { maxLength: 100 }],
      "comment-length/limit-multi-line-comments": ["error", { maxLength: 100 }],
      "jsdoc/informative-docs": "error",
      "no-warning-comments": [
        "error",
        { terms: ["todo", "fixme", "hack", "xxx", "workaround"], location: "anywhere" },
      ],
      "unicorn/filename-case": ["error", { case: "kebabCase", ignore: [/^__\w+__$/] }],
      "unicorn/prefer-node-protocol": "error",
      "unicorn/prefer-at": "error",
      "unicorn/prefer-string-replace-all": "error",
      "unicorn/prefer-string-starts-ends-with": "error",
      "unicorn/prefer-string-slice": "error",
      "unicorn/prefer-array-find": "error",
      "unicorn/prefer-array-some": "error",
      "unicorn/prefer-includes": "error",
      "unicorn/prefer-set-has": "error",
      "unicorn/prefer-number-properties": "error",
      "unicorn/prefer-keyboard-event-key": "error",
      "unicorn/prefer-modern-dom-apis": "error",
      "unicorn/prefer-dom-node-remove": "error",
      "no-unsanitized/method": "error",
      "no-unsanitized/property": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "regexp/no-super-linear-backtracking": "error",
      "import-x/first": "error",
      "import-x/no-duplicates": ["error", { "prefer-inline": false }],
      "import-x/no-empty-named-blocks": "error",
      "import-x/no-named-default": "error",
      "import-x/no-self-import": "error",
      "import-x/no-useless-path-segments": ["error", { noUselessIndex: true }],
    },
  },
  {
    files: sources,
    ignores: defaultExportHomes,
    rules: { "import-x/no-default-export": "error" },
  },
  // The scripts print, and the page agent's "log to console" actions are its work.
  { files: ["scripts/**", "packages/devtools/src/**"], rules: { "no-console": "off" } },
  {
    files: react,
    extends: [reactHooks.configs.flat.recommended],
    rules: { "no-restricted-syntax": ["error", ...arrowSyntax, ...effectSyntax] },
  },
  // Tests: partial mocks and `!` are allowed.
  {
    files: testCode,
    rules: {
      "@typescript-eslint/consistent-type-assertions": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      // A test imports a second copy of a module by a computed specifier.
      "no-unsanitized/method": "off",
    },
  },
  {
    files: tests,
    plugins: { vitest },
    rules: {
      "no-restricted-syntax": ["error", ...arrowSyntax, ...testSyntax],
      "local/test-location": "error",
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      // Helpers that assert: `until` throws on a timeout, as Playwright's `waitFor` does.
      "vitest/expect-expect": [
        "error",
        { assertFunctionNames: ["expect", "expect*", "assert*", "until", "**.waitFor"] },
      ],
      "vitest/no-conditional-expect": "error",
      "vitest/consistent-test-it": ["error", { fn: "it", withinDescribe: "it" }],
      // Vitest's `expect(value, message)`.
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
      "vitest/no-identical-title": "error",
      "vitest/no-done-callback": "error",
      "vitest/no-duplicate-hooks": "error",
      "vitest/prefer-hooks-on-top": "error",
      "vitest/no-test-return-statement": "error",
      "vitest/no-commented-out-tests": "error",
      "vitest/prefer-to-be": "error",
      "vitest/prefer-to-have-length": "error",
    },
  },
  // Last: switches off formatting rules whatever loaded before it.
  eslintConfigPrettier
);
