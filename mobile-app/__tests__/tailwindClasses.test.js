/**
 * Guards against a whole class of bug that is invisible at runtime.
 *
 * NativeWind resolves `className` through a generated stylesheet. A utility that
 * does not exist in that stylesheet is silently dropped -- no warning, no thrown
 * error, no failing test. The view just renders with whatever the remaining
 * classes say. So a typo (`text-basecontent`), a renamed token
 * (`bg-surface-100`), or a spacing step that was never in the scale
 * (`h-5.5`) produces a screen that is quietly wrong on device while every other
 * check stays green.
 *
 * This compiles the real Tailwind stylesheet from `global.css` +
 * `tailwind.config.js` and asserts every class literal in the source actually
 * resolved, so the typo fails on the commit that introduces it.
 */
const fs = require('fs');
const path = require('path');

process.env.NATIVEWIND_OS = 'ios';

const postcss = require('postcss');
const tailwindcss = require('tailwindcss');
const tailwindConfig = require('../tailwind.config.js');

const ROOT = path.join(__dirname, '..');

/**
 * Files that store class literals outside any className attribute, mapped to the
 * declaration whose region holds them. Scanning these whole-file would sweep up
 * imports and enum values ("primary", "lucide-react-native"), so only the
 * relevant region is read.
 */
const LITERAL_REGIONS = new Map([
  ['src/constants/categoryVisuals.ts', 'TONE_CLASSES'],
]);

/** Recursively collect source files we can extract className literals from. */
function sourceFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, acc);
    else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

/**
 * Pull class literals out of source, from three places only:
 *
 *   className="a b c"      the JSX form
 *   cx('a', cond && 'b')   the joiner used by every primitive, matched with a
 *                          balanced-paren scan so multi-line calls work
 *   LITERAL_REGIONS        the tone map, which stores bare class strings
 *
 * Deliberately conservative: it reads string literals only, so a class assembled
 * by interpolation is skipped rather than guessed at. That is why the tone map
 * and the primitives must keep their classes written out in full.
 */
function extractClassNames(source, { region = null } = {}) {
  const found = new Set();
  const add = (text) => {
    for (const token of text.split(/\s+/)) {
      if (token && !token.includes('$') && !token.includes('{')) found.add(token);
    }
  };
  const quoted = /['"]([a-z0-9][a-z0-9:_./[\]%-]*(?:\s+[a-z0-9:_./[\]%-]+)*)['"]/g;

  if (region) {
    const start = source.indexOf(region);
    if (start === -1) throw new Error(`region marker ${region} not found`);
    const end = source.indexOf('\n};', start);
    let q;
    while ((q = quoted.exec(source.slice(start, end === -1 ? undefined : end))) !== null) {
      add(q[1]);
    }
    return found;
  }

  const attr = /className\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = attr.exec(source)) !== null) add(m[1] ?? m[2]);

  // Balanced-paren scan around each cx( call.
  const open = /cx\(/g;
  while ((m = open.exec(source)) !== null) {
    let depth = 0;
    let i = m.index + m[0].length - 1;
    for (; i < source.length; i += 1) {
      const ch = source[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = source.slice(m.index + m[0].length, i);
    let q;
    while ((q = quoted.exec(body)) !== null) add(q[1]);
    open.lastIndex = i;
  }
  return found;
}

let compiledCss = '';

beforeAll(async () => {
  // Absolute content globs: Tailwind resolves relative globs against
  // process.cwd(), which is not guaranteed to be the app root under jest.
  const css = fs.readFileSync(path.join(ROOT, 'global.css'), 'utf8');
  const result = await postcss([
    tailwindcss({
      ...tailwindConfig,
      content: [
        path.join(ROOT, 'App.{js,jsx,ts,tsx}'),
        path.join(ROOT, 'src/**/*.{js,jsx,ts,tsx}'),
      ],
    }),
  ]).process(css, { from: path.join(ROOT, 'global.css') });
  compiledCss = result.css;
}, 60000);

/** Tailwind backslash-escapes `. / [ ] : # %` in selectors. */
function selectorFor(cls) {
  return '.' + cls.replace(/[.*+?^${}()|[\]\\/:#%]/g, '\\$&');
}

/**
 * Is this class present as a *complete* selector, rather than as the prefix of a
 * longer class name? The character following it decides: `.flex-1` must not be
 * accepted because `.flex-1-col` exists.
 *
 * Whitespace matters because the NativeWind preset emits unminified CSS when
 * NATIVEWIND_OS is set, so the separator after a selector is usually a space.
 */
function isCompiled(cls) {
  const selector = selectorFor(cls);
  const at = compiledCss.indexOf(selector);
  if (at === -1) return false;
  const next = compiledCss[at + selector.length];
  return next === undefined || /[\s{}:;,]/.test(next);
}

describe('Tailwind classNames resolve', () => {
  const files = sourceFiles(path.join(ROOT, 'src')).concat([
    path.join(ROOT, 'App.js'),
  ]);

  it('compiles a stylesheet that includes real utilities', () => {
    expect(compiledCss.length).toBeGreaterThan(1000);
    // A content-glob mistake would leave only preflight + variables behind.
    expect(isCompiled('flex-1')).toBe(true);
    expect(isCompiled('text-body')).toBe(true);
  });

  it('resolves every class literal in src/ and App.js', () => {
    const unresolved = [];
    let checked = 0;

    for (const file of files) {
      const relative = rel(file);
      const classes = extractClassNames(fs.readFileSync(file, 'utf8'), {
        region: LITERAL_REGIONS.get(relative) ?? null,
      });
      for (const cls of classes) {
        checked += 1;
        if (!isCompiled(cls)) unresolved.push(`${relative}: ${cls}`);
      }
    }

    expect(checked).toBeGreaterThan(100);
    // NativeWind silently drops an unknown utility, so an unresolved literal is a
    // real defect rather than a style nit.
    expect(unresolved).toEqual([]);
  });

  it('does not treat an unknown utility as compiled', () => {
    // Guards the guard: if the matcher were broken, the test above would
    // silently approve every class in the codebase.
    expect(isCompiled('h-5.5')).toBe(false);
    expect(isCompiled('text-basecontent')).toBe(false);
    expect(isCompiled('bg-surface-100')).toBe(false);
  });
});