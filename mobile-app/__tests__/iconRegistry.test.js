const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..", "src");
const APP = path.join(__dirname, "..", "App.js");

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const sources = [APP, ...walk(SRC)].map((file) => ({
  file,
  text: fs.readFileSync(file, "utf8"),
}));

describe("icon registry coverage", () => {
  const { ICON_REGISTRY, FALLBACK_ICON, getIcon, hasIcon } = require("../src/components/icons/registry");
  const { CATEGORIES } = require("../src/shared/constants");

  it("keeps every CATEGORIES[].icon from the shared taxonomy resolvable", () => {
    const missing = CATEGORIES.filter((c) => !hasIcon(c.icon)).map((c) => c.id);
    expect(missing).toEqual([]);
  });

  it("gives every shared category a visual with a Lucide component and tone", () => {
    const { getCategoryVisual } = require("../src/constants/categoryVisuals");
    for (const category of CATEGORIES) {
      const visual = getCategoryVisual(category.id);
      // Lucide icons are forwardRef components (objects), not plain functions.
      expect(visual.icon).toBeTruthy();
      expect(typeof visual.icon).not.toBe("string");
      expect(visual.icon.$$typeof ?? typeof visual.icon).toBeDefined();
      expect(typeof visual.tone).toBe("string");
      expect(visual.tone.length).toBeGreaterThan(0);
    }
  });

  it("falls back instead of returning undefined for unknown or empty names", () => {
    expect(getIcon("definitely_not_an_icon")).toBe(FALLBACK_ICON);
    expect(getIcon(undefined)).toBe(FALLBACK_ICON);
    expect(getIcon(null)).toBe(FALLBACK_ICON);
    expect(hasIcon("definitely_not_an_icon")).toBe(false);
  });

  it("covers every literal <Icon name=\"...\" /> in the app", () => {
    const missing = [];
    for (const { file, text } of sources) {
      // Skip the facade and the registry: their doc comments mention the very
      // syntax being scanned.
      if (file.endsWith(path.join("components", "Icon.js"))) continue;
      if (file.endsWith(path.join("components", "icons", "registry.ts"))) continue;
      const relative = path.relative(path.join(__dirname, ".."), file);
      for (const match of text.matchAll(/<Icon(?:Badge)?\s[^>]*?name="([^"]+)"/g)) {
        if (!hasIcon(match[1])) missing.push(`${relative}: ${match[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("covers every icon string literal referenced by a dynamic name expression", () => {
    // BottomNav/FlagModal/priority/notifications/profile/report screens all pass
    // icon names through variables, so the literal scan above cannot see them.
    const declared = new Set(Object.keys(ICON_REGISTRY));
    const suspects = [];

    for (const { file, text } of sources) {
      const relative = path.relative(path.join(__dirname, ".."), file);
      if (file.endsWith(path.join("components", "icons", "registry.ts"))) continue;
      if (file.endsWith(path.join("components", "Icon.js"))) continue;

      // `name={'literal'}` and `icon: 'literal'` / `icon="literal"` forms.
      for (const match of text.matchAll(/\bname=\{['"]([^'"]+)['"]\}/g)) {
        suspects.push({ at: `${relative}`, value: match[1] });
      }
      for (const match of text.matchAll(/\bicon:\s*['"]([^'"]+)['"]/g)) {
        suspects.push({ at: relative, value: match[1] });
      }
      for (const match of text.matchAll(/\bicon="([^"]+)"/g)) {
        suspects.push({ at: relative, value: match[1] });
      }
    }

    const missing = suspects
      .filter((s) => !declared.has(s.value))
      .map((s) => `${s.at}: ${s.value}`);
    expect(missing).toEqual([]);
  });
});