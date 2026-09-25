// Forward-geocoding endpoint tests — offline by design: Nominatim is stubbed
// via global.fetch and the India Post pincode validation is served from a
// fixture cache (PINCODE_CACHE_DIR), so no network call happens.
// Run: node tests/forwardGeocode.test.js

const assert = require('assert');
const path = require('path');
const os = require('os');
const fs = require('fs');

// Must be set BEFORE requiring the controller so pincodeLookup's module-level
// DATA_DIR/CACHE_FILE point at our fixture cache.
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forlok-fwdloc-'));
process.env.PINCODE_CACHE_DIR = cacheDir;
fs.writeFileSync(
  path.join(cacheDir, 'pincodes.json'),
  JSON.stringify({
    savedAt: new Date().toISOString(),
    pincodes: {
      '380001': {
        pincode: '380001',
        state: 'Gujarat',
        city: 'Ahmedabad',
        district: 'Ahmedabad',
        checkedAt: new Date().toISOString(),
      },
    },
  }),
  'utf8',
);

// ---- Nominatim stub -------------------------------------------------------
let fetchCalls = [];
let fetchResponse = null;
let fetchError = null;
global.fetch = async (url, options) => {
  fetchCalls.push({ url: url.toString(), options });
  if (fetchError) throw fetchError;
  return { ok: true, status: 200, json: async () => fetchResponse };
};

const { forwardGeocode } = require('../controllers/locationController');

function makeRes() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.sentPayload = payload;
      return this;
    },
  };
}

async function invoke(query) {
  const req = { query };
  const res = makeRes();
  let error = null;
  const next = (e) => {
    error = e;
  };
  await forwardGeocode(req, res, next);
  return { res, error };
}

const ROAD_RESULT = {
  lat: '23.022505',
  lon: '72.5713621',
  display_name: 'MG Road, Ahmedabad, Gujarat, India',
  address: {
    road: 'MG Road',
    city: 'Ahmedabad',
    state: 'Gujarat',
    postcode: '380001',
    country: 'India',
  },
};

let passed = 0;
const ok = (name) => {
  passed += 1;
  console.log(`  ok  ${name}`);
};

// ---- Tests ----------------------------------------------------------------
async function main() {
  // Reject queries shorter than 3 characters without hitting Nominatim.
  {
    fetchCalls = [];
    const { res, error } = await invoke({ q: 'ab' });
    assert.ok(error, 'short query should throw');
    assert.strictEqual(error.code, 'INVALID_PARAMETERS', 'short query -> INVALID_PARAMETERS');
    assert.strictEqual(res.statusCode, 400, 'short query -> 400');
    assert.strictEqual(fetchCalls.length, 0, 'short query must not call Nominatim');
    ok('q shorter than 3 chars -> 400 INVALID_PARAMETERS, no upstream call');
  }

  // Happy path: q geocodes, India Post validates the pincode canonically.
  {
    fetchResponse = [ROAD_RESULT];
    fetchError = null;
    fetchCalls = [];
    const { res, error } = await invoke({ q: 'MG Road, Ahmedabad' });
    assert.strictEqual(error, null, 'geocode success should not throw');
    assert.strictEqual(res.statusCode, 200, 'geocode -> 200');
    const p = res.sentPayload;
    assert.strictEqual(p.latitude, 23.022505, 'latitude parsed as float');
    assert.strictEqual(p.longitude, 72.5713621, 'longitude parsed as float');
    assert.strictEqual(p.displayName, 'MG Road, Ahmedabad, Gujarat, India', 'display name passed through');
    assert.strictEqual(p.pincode, '380001', 'pincode from address');
    assert.strictEqual(p.pincodeValidated, true, 'pincode validated against India Post cache');
    assert.strictEqual(p.state, 'Gujarat', 'state canonicalized via India Post');
    assert.strictEqual(p.city, 'Ahmedabad', 'city from India Post district');
    assert.strictEqual(p.district, 'Ahmedabad', 'district from India Post');
    assert.strictEqual(p.source, 'nominatim', 'source flagged');
    assert.strictEqual(p.matches, 1, 'matches count reflects result length');
    // Nominatim query parameters (India-only, address details, limit 3).
    const url = fetchCalls[0].url;
    for (const expected of ['countrycodes=in', 'format=jsonv2', 'addressdetails=1', 'limit=3', 'accept-language=en']) {
      assert.ok(url.includes(expected), `request carries ${expected}`);
    }
    assert.strictEqual(new URL(url).searchParams.get('q'), 'MG Road, Ahmedabad', 'request carries the query');
    assert.strictEqual(fetchCalls[0].options.headers['User-Agent'], 'ForLokCivic/1.0 (SIH-25031 hackathon demo)', 'sets a User-Agent');
    ok('address query -> 200 with coordinates + canonical India Post labels');
  }

  // Address that Nominatim cannot resolve -> GEOCODE_NOT_FOUND.
  {
    fetchResponse = [];
    fetchError = null;
    fetchCalls = [];
    const { res, error } = await invoke({ q: 'Xyz Nowhere Lane' });
    assert.ok(error, 'empty result should throw');
    assert.strictEqual(error.code, 'GEOCODE_NOT_FOUND', 'address miss -> GEOCODE_NOT_FOUND');
    assert.strictEqual(res.statusCode, 404, 'address miss -> 404');
    ok('unresolvable address -> 404 GEOCODE_NOT_FOUND');
  }

  // Pincode that India Post does not know -> PINCODE_NOT_FOUND.
  {
    fetchResponse = [];
    fetchError = null;
    fetchCalls = [];
    const { res, error } = await invoke({ q: '999999' });
    assert.ok(error, 'empty result should throw');
    assert.strictEqual(error.code, 'PINCODE_NOT_FOUND', 'pincode miss -> PINCODE_NOT_FOUND');
    assert.strictEqual(res.statusCode, 404, 'pincode miss -> 404');
    ok('unknown pincode -> 404 PINCODE_NOT_FOUND');
  }

  // No postcode in the address -> Nominatim labels stand, pincodeValidated false.
  {
    fetchResponse = [{
      lat: '22.572645',
      lon: '88.363895',
      display_name: 'Park Street, Kolkata, West Bengal, India',
      address: { road: 'Park Street', county: 'Kolkata', state: 'West Bengal', country: 'India' },
    }];
    fetchError = null;
    fetchCalls = [];
    const { res, error } = await invoke({ q: 'Park Street Kolkata' });
    assert.strictEqual(error, null, 'no-postcode result should not throw');
    const p = res.sentPayload;
    assert.strictEqual(p.pincode, null, 'pincode absent when address has none');
    assert.strictEqual(p.pincodeValidated, false, 'no pincode -> unvalidated');
    assert.strictEqual(p.state, 'West Bengal', 'state falls back to Nominatim');
    assert.strictEqual(p.city, 'Kolkata', 'city falls back to Nominatim county');
    assert.strictEqual(p.district, 'Kolkata', 'district falls back to Nominatim');
    ok('no postcode -> Nominatim labels, pincodeValidated false');
  }

  // Nominatim network failure -> 502 surfaced through the error path.
  {
    fetchResponse = null;
    fetchError = new Error('upstream unreachable');
    fetchCalls = [];
    const { res, error } = await invoke({ q: 'MG Road' });
    assert.ok(error, 'network failure should throw');
    assert.strictEqual(res.statusCode, 502, 'upstream failure -> 502');
    ok('Nominatim network failure -> 502 via error middleware');

    // Non-OK upstream response is also a 502.
    fetchError = null;
    global.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
    fetchCalls = [];
    const { res: res2, error: error2 } = await invoke({ q: 'MG Road' });
    assert.ok(error2, 'non-ok should throw');
    assert.strictEqual(res2.statusCode, 502, 'non-ok upstream -> 502');
    ok('Nominatim non-OK response -> 502');
    global.fetch = async (url, options) => {
      fetchCalls.push({ url: url.toString(), options });
      if (fetchError) throw fetchError;
      return { ok: true, status: 200, json: async () => fetchResponse };
    };
  }

  fs.rmSync(cacheDir, { recursive: true, force: true });
  console.log(`\nforwardGeocode.test.js: ${passed} checks passed`);
  process.exit(0);
}

main().catch((err) => {
  console.error('forwardGeocode.test.js FAILED:', err.message);
  process.exit(1);
});