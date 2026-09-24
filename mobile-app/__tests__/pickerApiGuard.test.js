import fs from 'fs';
import path from 'path';

// Static guard against the runtime crash fixed in
// `mobile-app: fix ImagePicker mediaTypes crash on capture`.
// expo-image-picker only ships `MediaType` as a TYPE (erased at runtime) plus
// the deprecated `MediaTypeOptions` value — referencing either at runtime
// yields `undefined.Images` and throws "Cannot read property 'Images' of
// undefined". We use plain string arrays instead. This test scans every
// runnable source file (skipping __tests__/ and node_modules/) and fails if
// anyone reintroduces a runtime reference, including inside comments.
//
// NOTE: no lint config exists in mobile-app, so this Jest test is the guard.

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const EXTRA_FILES = [path.join(ROOT, 'App.js')];

const PATTERNS = [/ImagePicker\s*\.\s*MediaType\b/g, /\bMediaTypeOptions\b/g];

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      files.push(...collectSourceFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

describe('expo-image-picker deprecation guard', () => {
  const files = [...collectSourceFiles(SRC), ...EXTRA_FILES];

  it('finds source files to scan', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('%s has no runtime MediaType / MediaTypeOptions reference', (file) => {
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    const hits = [];
    PATTERNS.forEach((re) => {
      for (const match of source.matchAll(re)) hits.push(match[0]);
    });
    expect(hits).toEqual([]);
  });
});