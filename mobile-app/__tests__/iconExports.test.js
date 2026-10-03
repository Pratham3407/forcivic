/**
 * The lucide allow-list is hand-maintained, so it drifts from its consumers.
 *
 * Importing a name the allow-list does not export is NOT a build error: Metro
 * and Babel both hand back `undefined`, and the failure only surfaces later as
 * NativeWind's JSX runtime throwing
 * "Cannot read properties of undefined (reading 'displayName')" from
 * `maybeHijackSafeAreaProvider` -- at element-creation time, inside a vendored
 * node_modules file, with no mention of the icon that is actually missing.
 *
 * This walks the source tree, collects every named import from the allow-list,
 * and asserts each one is really exported. It also asserts each allow-list entry
 * resolves to a real component, so a renamed upstream icon is caught here rather
 * than as a blank square on device.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const ALLOW_LIST = path.join(SRC, 'components', 'icons', 'lucide.ts');

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
};

// `import { A, B as C } from "../components/icons/lucide"` in any quoting style.
const IMPORT_RE =
  /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"][^'"]*components\/icons\/lucide['"]/g;

describe('lucide icon allow-list', () => {
  const exported = new Set();

  beforeAll(() => {
    const source = fs.readFileSync(ALLOW_LIST, 'utf8');
    for (const m of source.matchAll(/export\s*\{\s*default\s+as\s+(\w+)\s*\}/g)) {
      exported.add(m[1]);
    }
  });

  it('parses at least as many exports as the file declares', () => {
    const source = fs.readFileSync(ALLOW_LIST, 'utf8');
    expect(exported.size).toBe(source.match(/export\s*\{/g).length);
  });

  it('exports every icon that application code imports', () => {
    const missing = [];

    for (const file of walk(SRC)) {
      if (path.resolve(file) === path.resolve(ALLOW_LIST)) continue;

      const source = fs.readFileSync(file, 'utf8');
      for (const m of source.matchAll(IMPORT_RE)) {
        for (const spec of m[1].split(',')) {
          const name = spec.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
          if (name && !exported.has(name)) {
            missing.push(`${path.relative(ROOT, file)} -> ${name}`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('points every entry at an icon module the installed package ships', () => {
    // Checked on disk rather than by requiring: these modules pull in
    // react-native, whose ESM source is Flow-typed and cannot be loaded outside
    // the Jest transform.
    const source = fs.readFileSync(ALLOW_LIST, 'utf8');
    const entries = [...source.matchAll(
      /export\s*\{\s*default\s+as\s+(\w+)\s*\}\s*from\s*['"]lucide-react-native\/icons\/([\w-]+)['"]/g,
    )];

    expect(entries.length).toBe(exported.size);

    const missing = [];
    for (const [, name, mod] of entries) {
      // Metro resolves the "react-native"/esm condition; Jest maps the same
      // subpath to cjs. Both must exist or the icon breaks in one runtime only.
      for (const dir of ['cjs', 'esm']) {
        const file = path.join(ROOT, 'node_modules', 'lucide-react-native', 'dist', dir, 'icons', `${mod}.${dir === 'cjs' ? 'js' : 'mjs'}`);
        if (!fs.existsSync(file)) missing.push(`${name} -> ${path.relative(ROOT, file)}`);
      }
    }

    expect(missing).toEqual([]);
  });
});