// India locations dataset tests — offline by design: the child process is
// pointed at a temp cache dir containing a fixture cache file, so no network
// call happens. Run: node tests/locations.test.js

const assert = require('assert');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');

const IS_CHILD = process.argv.includes('--child');
const FIXTURE = {
  fetchedAt: new Date().toISOString(),
  states: {
    Gujarat: ['Ahmedabad', 'Rajkot', 'Surat', 'Vadodara', 'Gandhinagar'],
    Maharashtra: ['Mumbai', 'Nagpur', 'Pune'],
    Jharkhand: ['Dhanbad', 'Jamshedpur', 'Ranchi'],
  },
};
// India Post fixture — 380061 is (Gujarat, Ahmedabad); checkedAt is fresh so the
// lookup is served entirely from the cache file with no network call.
const PINCODE_FIXTURE = {
  savedAt: new Date().toISOString(),
  pincodes: {
    '380061': {
      pincode: '380061',
      state: 'Gujarat',
      city: 'Ahmedabad',
      district: 'Ahmedabad',
      checkedAt: new Date().toISOString(),
    },
    '834001': {
      pincode: '834001',
      state: 'Jharkhand',
      city: 'Ranchi',
      district: 'Ranchi',
      checkedAt: new Date().toISOString(),
    },
  },
};

async function main() {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forlok-loc-'));
  fs.writeFileSync(path.join(cacheDir, 'india-locations.json'), JSON.stringify(FIXTURE), 'utf8');
  fs.writeFileSync(path.join(cacheDir, 'pincodes.json'), JSON.stringify(PINCODE_FIXTURE), 'utf8');

  const run = (args, env) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, args, {
        env: { ...process.env, INDIA_LOCATIONS_CACHE_DIR: cacheDir, PINCODE_CACHE_DIR: cacheDir, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (out += d));
      child.on('close', (code) => resolve({ code, out }));
    });

  const { code, out } = await run([path.join(__dirname, 'locations.test.js'), '--child']);
  fs.rmSync(cacheDir, { recursive: true, force: true });
  console.log(out.trim());
  if (code !== 0) {
    console.error(`locations.test.js FAILED (child exit ${code})`);
    process.exit(1);
  }
  console.log('locations.test.js: all checks passed');
  process.exit(0);
}

async function child() {
  const { ensureLoaded, getStates, getCitiesForState, cityBelongsToState, canonicalStateName, STATE_NAME_FIXES } = require('../utils/indiaLocations');
  const { lookupPincode, isValidPincode } = require('../utils/pincodeLookup');

  await ensureLoaded();

  const states = getStates();
  assert.ok(states.includes('Gujarat'), 'states include Gujarat');
  assert.ok(states.includes('Maharashtra'), 'states include Maharashtra');
  assert.ok(states.length >= 28, `states has >= 28 entries (got ${states.length})`);

  const gujarat = await getCitiesForState('Gujarat');
  assert.ok(Array.isArray(gujarat) && gujarat.length === 5, 'Gujarat cities loaded from fixture');
  for (const c of ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot']) {
    assert.ok(gujarat.includes(c), `Gujarat contains ${c}`);
  }

  const unknown = await getCitiesForState('Atlantis');
  assert.strictEqual(unknown, null, 'unknown state -> null');

  assert.strictEqual(await cityBelongsToState('Gujarat', 'Ahmedabad'), true, 'Gujarat/Ahmedabad valid');
  assert.strictEqual(await cityBelongsToState('Maharashtra', 'Mumbai'), true, 'Maharashtra/Mumbai valid');
  assert.strictEqual(await cityBelongsToState('Gujarat', 'Mumbai'), false, 'Gujarat/Mumbai rejected');
  assert.strictEqual(await cityBelongsToState('Gujarat', ''), false, 'empty city rejected');
  assert.strictEqual(await cityBelongsToState(null, 'Mumbai'), false, 'null state rejected');

  assert.strictEqual(STATE_NAME_FIXES['Delhi (National Capital Territory)'], 'Delhi', 'Delhi name fix');
  assert.strictEqual(STATE_NAME_FIXES['Jammu and Kashmir'], 'Jammu & Kashmir', 'J&K name fix');
  assert.strictEqual(STATE_NAME_FIXES['Dadra and Nagar Haveli'], 'Dadra & Nagar Haveli and Daman & Diu', 'Dadra merge fix');
  assert.strictEqual(STATE_NAME_FIXES['Daman and Diu'], 'Dadra & Nagar Haveli and Daman & Diu', 'Daman merge fix');

  // Case-insensitive canonicalization (India Post / Nominatim spellings).
  assert.strictEqual(canonicalStateName('GUJARAT'), 'Gujarat', 'uppercase GUJARAT canonical');
  assert.strictEqual(canonicalStateName('maharashtra'), 'Maharashtra', 'lowercase maharashtra canonical');
  assert.strictEqual(canonicalStateName('JAMMU AND KASHMIR'), 'Jammu & Kashmir', 'uppercase J&K fixed');
  assert.strictEqual(canonicalStateName('ANDAMAN AND NICOBAR ISLANDS'), 'Andaman & Nicobar Islands', 'uppercase Andaman fixed');
  assert.strictEqual(canonicalStateName('Delhi (National Capital Territory)'), 'Delhi', 'case-variant Delhi fixed');
  assert.strictEqual(canonicalStateName('Atlantis'), 'Atlantis', 'unmappable state passes through');

  // Pincode lookup — served from the fixture cache, no network involved.
  assert.strictEqual(isValidPincode('380061'), true, '6-digit pincode valid');
  assert.strictEqual(isValidPincode('12345'), false, '5-digit pincode invalid');
  assert.strictEqual(isValidPincode('abcdef'), false, 'non-numeric pincode invalid');

  const guj = await lookupPincode('380061');
  assert.strictEqual(guj.state, 'Gujarat', 'cached pincode resolves canonical state');
  assert.strictEqual(guj.city, 'Ahmedabad', 'cached pincode resolves city from India Post district');
  assert.strictEqual(guj.district, 'Ahmedabad', 'cached pincode resolves district');

  const jhk = await lookupPincode('834001');
  assert.strictEqual(jhk.state, 'Jharkhand', 'Ranchi pincode resolves Jharkhand');
  assert.strictEqual(jhk.city, 'Ranchi', 'Ranchi pincode resolves Ranchi city');

  await assert.rejects(() => lookupPincode('123'), (err) => err.code === 'INVALID_PINCODE', 'invalid format throws INVALID_PINCODE');
  await assert.rejects(
    () => lookupPincode('999999'),
    (err) => err.code === 'PINCODE_LOOKUP_FAILED' || err.code === 'PINCODE_NOT_FOUND',
    'uncached pincode degrades gracefully offline (coded error, never a crash)'
  );

  console.log('locations child: all assertions passed');
  process.exit(0);
}

if (IS_CHILD) child().catch((err) => {
  console.error('locations child FAILED:', err.message);
  process.exit(1);
});
else main().catch((err) => {
  console.error('locations.main failed:', err.message);
  process.exit(1);
});