/**
 * A comment is at most `max` lines. A `//` run, a block comment and a doc comment each count
 * once; a doc comment's TSDoc tags don't count. Copied from Stesura's eslint-config.
 */

const PURE = /^\s*[@#]__(PURE|NO_SIDE_EFFECTS)__\s*$/;
const ESLINT_DIRECTIVE = /^\s*eslint-(disable(-next-line|-line)?|enable)(\s|$)/;
// Only a block comment configures: in a `//` line, "global state…" is prose.
const ESLINT_CONFIG = /^\s*(eslint(-env)?|globals?|exported)(\s|$)/;
const TS_DIRECTIVE = /^\s*@ts-(expect-error|ignore|nocheck|check)\b/;
// `/// <reference …>`: the comment's value keeps the third slash.
const TRIPLE_SLASH = /^\/\s*<reference\b/;
// `@scope/name` at a line's start is prose, not a tag: a tag name ends at whitespace or the line's end.
const TAG = /^@[a-zA-Z][\w-]*(\s|$)/;

// A copied licence stays as its author wrote it.
const LICENCE = /\bCopyright \(c\)/;

const exempt = (comment) =>
  PURE.test(comment.value) ||
  LICENCE.test(comment.value) ||
  ESLINT_DIRECTIVE.test(comment.value) ||
  TS_DIRECTIVE.test(comment.value) ||
  (comment.type == "Block" ? ESLINT_CONFIG.test(comment.value) : TRIPLE_SLASH.test(comment.value));

// A block's lines, without their leading `*`; an empty line (a bare ` *`, opener or closer) doesn't count.
const blockLines = (comment) =>
  comment.value.split(/\r?\n/).map((line) => line.replace(/^\s*\*?/, "").trim());

const countBlock = (comment) => {
  const lines = blockLines(comment);
  // A doc comment's value starts with its second `*`. After the first tag, everything is tag content.
  const firstTag = comment.value.startsWith("*") ? lines.findIndex((line) => TAG.test(line)) : -1;
  const description = firstTag == -1 ? lines : lines.slice(0, firstTag);
  return description.filter((line) => line != "").length;
};

/** @type {import("eslint").Rule.RuleModule} */
export const commentLinesRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Keep a comment to a few lines." },
    messages: {
      tooLong:
        "A comment is at most {{max}} lines ({{count}} here): say it shorter, or move the explanation to a plan in docs/.",
    },
    schema: [
      {
        type: "object",
        properties: { max: { type: "integer", minimum: 1 } },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ max: 4 }],
  },
  create: (context) => {
    const [{ max }] = context.options;
    const { sourceCode } = context;
    // Nothing but whitespace before it on its line: a trailing `//` after code starts a run of its own.
    const ownLine = (comment) =>
      sourceCode.lines[comment.loc.start.line - 1].slice(0, comment.loc.start.column).trim() == "";
    const report = (first, last, count) => {
      if (count > max)
        context.report({
          loc: { start: first.loc.start, end: last.loc.end },
          messageId: "tooLong",
          data: { max, count },
        });
    };
    return {
      Program: () => {
        const comments = sourceCode
          .getAllComments()
          .filter((comment) => comment.type != "Shebang" && !exempt(comment));
        let run = [];
        const closeRun = () => {
          if (run.length > 0)
            report(run[0], run.at(-1), run.filter((comment) => comment.value.trim() != "").length);
          run = [];
        };
        for (const comment of comments) {
          if (comment.type == "Block") {
            closeRun();
            report(comment, comment, countBlock(comment));
            continue;
          }
          const previous = run.at(-1);
          if (
            !previous ||
            previous.loc.start.line != comment.loc.start.line - 1 ||
            !ownLine(comment)
          )
            closeRun();
          run.push(comment);
        }
        closeRun();
      },
    };
  },
};
