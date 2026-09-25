// One-way sync: /shared/constants.js (canonical, CommonJS — the Node backend
// requires it) -> local ESM copies for the consumers that can't `require` it:
//   - mobile-app/src/shared/constants.js   (Metro-local copy)
//   - web-app/Admin/src/shared/constants.js (Vite-local copy; the dev server
//     serves source files as native ESM, and a .js CJS file loaded from outside
//     the app root can't name-export module.exports)
// This script regenerates both deterministically so they can never drift.
//
// The only intentional difference: FLAG_REASONS. The canonical file keeps the
// flat key list (backend validates against it); the generated copies enrich
// each key with a UI label + icon (key ORDER and KEYS still come from the
// canonical list, so the backend enum can't drift).
//
//   Usage: node scripts/sync-shared-constants.js            (regenerate)
//          node scripts/sync-shared-constants.js --check    (CI guard; exits 1 on drift)

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'shared', 'constants.js');
const DESTINATIONS = [
  path.join(ROOT, 'mobile-app', 'src', 'shared', 'constants.js'),
  path.join(ROOT, 'web-app', 'Admin', 'src', 'shared', 'constants.js'),
];

// UI enrichment for the generated copies (single source of truth lives HERE).

// UI enrichment for the mobile copy (single source of truth lives HERE).
const FLAG_REASON_META = {
  spam_duplicate: { label: 'Spam or duplicate', icon: 'delete' },
  offensive: { label: 'Offensive or inappropriate', icon: 'report' },
  wrong_location: { label: 'Wrong location or details', icon: 'location_off' },
  fake_report: { label: 'Fake or misleading report', icon: 'visibility_off' },
  other: { label: 'Other', icon: 'more_vert' },
};

const HEADER = `// AUTO-GENERATED from /shared/constants.js — do NOT edit by hand.
// Regenerate from the repo root with:
//   node scripts/sync-shared-constants.js
// (CI also runs that with --check so a hand-edit fails the build.)
// Values mirror the canonical CommonJS copy exactly; only FLAG_REASONS is
// enriched with UI label + icon (keys still come from the canonical list).

`;

function extractFlagKeys(text) {
  const m = text.match(/const FLAG_REASONS\s*=\s*\[([^\]]*)\]/);
  if (!m) return [];
  const keys = [];
  const re = /['"]([^'"]+)['"]/g;
  let hit;
  while ((hit = re.exec(m[1]))) keys.push(hit[1]);
  return keys;
}

function buildFlagReasons(keys) {
  return keys
    .map((key) => {
      const meta = FLAG_REASON_META[key] || { label: key, icon: 'report' };
      return `  { key: '${key}', label: '${meta.label}', icon: '${meta.icon}' },`;
    })
    .join('\n');
}

function generate(source) {
  const flagKeys = extractFlagKeys(source);
  let out = HEADER;
  let depth = 0;
  let skippingExports = false;
  for (const line of source.split(/\r?\n/)) {
    if (!skippingExports && /^\s*module\.exports\s*=/.test(line)) {
      skippingExports = true;
      continue;
    }
    if (skippingExports) {
      // module.exports is a single object statement in the source; skip its
      // lines until the closing }.
      if (/^\s*\}\s*;?\s*$/.test(line)) skippingExports = false;
      continue;
    }
    if (depth === 0 && /^\s*const FLAG_REASONS\s*=/.test(line)) {
      out += `export const FLAG_REASONS = [\n${buildFlagReasons(flagKeys)}\n];\n`;
    } else if (depth === 0 && /^const ([A-Z_][A-Z0-9_]*)\s*=/.test(line)) {
      out += line.replace(/^const /, 'export const ') + '\n';
    } else if (depth === 0 && /^function ([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/.test(line)) {
      out += line.replace(/^function /, 'export function ') + '\n';
    } else {
      out += line + '\n';
    }
    // Track brace depth AFTER emitting, so the NEXT line's top-level check
    // sees the brace count inherited from prior lines.
    depth += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
  }
  return out.replace(/\n{3,}/g, '\n\n');
}

const source = fs.readFileSync(SRC, 'utf8');
const generated = generate(source);

const labelFor = (dest) =>
  path.relative(ROOT, dest).replace(/\\/g, '/');

if (process.argv.includes('--check')) {
  let drift = false;
  for (const dest of DESTINATIONS) {
    let current = '';
    try {
      current = fs.readFileSync(dest, 'utf8');
    } catch {
      console.error(`sync-shared-constants: missing ${labelFor(dest)}.`);
      drift = true;
      continue;
    }
    if (current !== generated) {
      console.error(`sync-shared-constants: DRIFT in ${labelFor(dest)}.`);
      drift = true;
    } else {
      console.log(`sync-shared-constants: ${labelFor(dest)} is in sync.`);
    }
  }
  if (drift) {
    console.error('Run `node scripts/sync-shared-constants.js` from the repo root, then commit.');
    process.exit(1);
  }
  process.exit(0);
}

for (const dest of DESTINATIONS) {
  const destDir = path.dirname(dest);
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(dest, generated);
  console.log(`Regenerated ${labelFor(dest)} from shared/constants.js.`);
}

// Verify every canonical export made it into the generated files.
const canonical = require(SRC);
const missing = Object.keys(canonical).filter(
  (key) => !new RegExp(`export (const|function) ${key}\\b`).test(generated)
);
if (missing.length > 0) {
  console.error(`Missing exports in generated files: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Verified all ${Object.keys(canonical).length} canonical exports present.`);
process.exit(0);