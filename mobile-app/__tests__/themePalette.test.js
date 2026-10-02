const fs = require("fs");
const path = require("path");
const {
  SEMANTIC_TOKENS,
  resolveTokens,
} = require("../src/theme/palette");

const CSS = fs.readFileSync(
  path.join(__dirname, "..", "global.css"),
  "utf8",
);

function cssBlock(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = CSS.match(new RegExp(escaped + "\\s*\\{([^}]*)\\}"));
  if (!match) throw new Error(`global.css has no ${selector} block`);
  const tokens = {};
  for (const declaration of match[1].split(";")) {
    const parts = declaration.match(
      /--color-([a-z0-9-]+):\s*(\d+)\s+(\d+)\s+(\d+)/i,
    );
    if (parts) {
      tokens[parts[1]] =
        "#" +
        [parts[2], parts[3], parts[4]]
          .map((v) => Number(v).toString(16).padStart(2, "0"))
          .join("");
    }
  }
  return tokens;
}

const LIGHT = cssBlock(":root");
const DARK = cssBlock(".dark:root");

describe("theme palette", () => {
  it("mirrors every token declared in global.css", () => {
    expect(Object.keys(SEMANTIC_TOKENS).sort()).toEqual(Object.keys(LIGHT).sort());
  });

  it("matches the light values exactly", () => {
    for (const [name, value] of Object.entries(SEMANTIC_TOKENS)) {
      expect(`${name}:${value.light}`).toBe(`${name}:${LIGHT[name]}`);
    }
  });

  it("matches the dark values exactly", () => {
    for (const [name, value] of Object.entries(SEMANTIC_TOKENS)) {
      expect(`${name}:${value.dark}`).toBe(`${name}:${DARK[name]}`);
    }
  });

  it("declares a dark counterpart for every light token", () => {
    expect(Object.keys(DARK).sort()).toEqual(Object.keys(LIGHT).sort());
  });

  it("uses six-digit lowercase hex", () => {
    for (const value of Object.values(SEMANTIC_TOKENS)) {
      expect(value.light).toMatch(/^#[0-9a-f]{6}$/);
      expect(value.dark).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("resolves a flat token map per scheme", () => {
    const light = resolveTokens("light");
    const dark = resolveTokens("dark");
    expect(light.primary).toBe(SEMANTIC_TOKENS.primary.light);
    expect(dark.primary).toBe(SEMANTIC_TOKENS.primary.dark);
    expect(light.primary).not.toBe(dark.primary);
    // Every token the Tailwind config exposes must exist here too, otherwise a
    // `className` could resolve a colour this table cannot.
    expect(Object.keys(light).sort()).toEqual(Object.keys(LIGHT).sort());
  });
});