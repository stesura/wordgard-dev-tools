/** Keys as a JS accessor (`.doc.content[0]`): the State tab's paths, copied or logged. */
export const accessor = (keys: readonly string[]) =>
  keys
    .map((key) =>
      /^\d+$/.test(key)
        ? `[${key}]`
        : /^[A-Za-z_$][\w$]*$/.test(key)
          ? `.${key}`
          : `[${JSON.stringify(key)}]`
    )
    .join("");
