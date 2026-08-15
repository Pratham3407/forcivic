// Indian pincode lookup (Section: automatic location detection at signup).
//
// Source: India Post via postalpincode.in (https://api.postalpincode.in) —
// free, no API key, no rate-limit contract. Lookups are cached to a JSON file
// (backend-api/data/pincodes.json) so a repeated pincode never hits the
// network again, and signups still work if the service is down (cache read
// falls back to the file, and callers degrade gracefully).
//
// Result values are canonical: state goes through normalizeStateName so a
// spelling from a third party maps to our INDIAN_STATES list; city/district
// come from India Post's District field (the authoritative administrative
// division for a pincode).

const fs = require('fs');
const path = require('path');
const { normalizeStateName } = require('./indiaLocations');

const PINCODE_RE = /^\d{6}$/;
const LOOKUP_BASE = 'https://api.postalpincode.in/pincode';
const FETCH_TIMEOUT_MS = 8000;

// Overridable for tests: point at a temp dir with a fixture cache file.
const DATA_DIR = process.env.PINCODE_CACHE_DIR
  ? path.resolve(process.env.PINCODE_CACHE_DIR)
  : path.join(__dirname, '..', 'data');
const CACHE_FILE = path.join(DATA_DIR, 'pincodes.json');
// Cached entries are revalidated against the network at most once per window.
const CACHE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

// Found entries only — unknown pincodes are never cached (they may become
// valid later; re-checking costs one request).
let memory = null; // { [pincode]: { pincode, state, city, district, checkedAt } }

function isValidPincode(code) {
  return typeof code === 'string' && PINCODE_RE.test(code);
}

function lookupError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function saveCache() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ savedAt: new Date().toISOString(), pincodes: memory }, null, 2), 'utf8');
  } catch (err) {
    console.error('[Pincode] cache write failed:', err.message);
  }
}

function loadCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (parsed && typeof parsed.pincodes === 'object') memory = parsed.pincodes;
  } catch (err) {
    console.error('[Pincode] cache read failed:', err.message);
  }
}

function isFresh(entry) {
  const checked = entry && new Date(entry.checkedAt).getTime();
  return Number.isFinite(checked) && Date.now() - checked < CACHE_TTL_MS;
}

async function fetchFromIndiaPost(code) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(`${LOOKUP_BASE}/${code}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'ForLokCivic/1.0 (SIH-25031 hackathon demo)' },
        signal: controller.signal,
      });
    } catch (netErr) {
      // Network/abort errors must surface as the coded LOOKUP_FAILED so
      // callers can degrade gracefully (never block signup on an outage).
      throw lookupError('PINCODE_LOOKUP_FAILED', `India Post lookup failed: ${netErr.message}`);
    }
    if (!response.ok) throw lookupError('PINCODE_LOOKUP_FAILED', `India Post lookup returned HTTP ${response.status}`);
    const body = await response.json();
    const entry = Array.isArray(body) ? body[0] : body;
    if (!entry || entry.Status !== 'Success' || !Array.isArray(entry.PostOffice) || entry.PostOffice.length === 0) {
      throw lookupError('PINCODE_NOT_FOUND', `No records found for pincode ${code}`);
    }
    const office = entry.PostOffice[0];
    const district = String(office.District || '').trim();
    const state = normalizeStateName(String(office.State || '').trim());
    if (!district || !state) {
      throw lookupError('PINCODE_LOOKUP_FAILED', 'India Post returned incomplete data');
    }
    return { pincode: code, state, city: district, district, checkedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timeout);
  }
}

// Resolves a 6-digit pincode to { pincode, state, city, district }.
// Throws coded errors for callers to translate:
//   INVALID_PINCODE      -> 400
//   PINCODE_NOT_FOUND    -> 404/422 (exists-nowhere check)
//   PINCODE_LOOKUP_FAILED -> 502/graceful degradation (service unreachable)
// A found pincode whose India Post entry is still fresh is always served from
// cache (single in-memory flight per process).
async function lookupPincode(code) {
  if (!isValidPincode(code)) {
    throw lookupError('INVALID_PINCODE', 'Pincode must be exactly 6 digits');
  }
  if (!memory) loadCache();
  const cached = memory && memory[code];
  if (cached && isFresh(cached)) return cached;
  const fresh = await fetchFromIndiaPost(code);
  if (!memory) memory = {};
  memory[code] = fresh;
  saveCache();
  return fresh;
}

module.exports = { lookupPincode, isValidPincode, PINCODE_CACHE_FILE: CACHE_FILE };