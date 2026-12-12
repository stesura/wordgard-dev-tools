import type { Path } from "@stesura/wordgard-dev-tools";

/**
 * A node object's path in the document (`doc`, then `content` and an index, down), or null for
 * other values.
 */
export const nodePathOf = (keys: string[]): Path | null => {
  if (keys[0] != "doc") return null;
  const path: number[] = [];
  for (let i = 1; i < keys.length; i += 2) {
    const index = Number(keys[i + 1]);
    if (keys[i] != "content" || !Number.isInteger(index)) return null;
    path.push(index);
  }
  return path;
};
