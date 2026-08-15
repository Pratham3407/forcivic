// India state → city dataset (Section: State/City selection).
//
// Source: CountriesNow (https://countriesnow.space) — free, no API key.
// Architecture: the dataset is fetched ONCE by the backend, persisted to a
// JSON file cache (backend-api/data/india-locations.json) and served to the
// mobile app through our own API. The signup screen therefore never depends
// on a third-party request — it talks only to our backend (fast, predictable,
// works offline once cached).
//
// State names are normalized to the canonical list in shared/constants.js
// (INDIAN_STATES) so validation and the mobile UI share one source of truth.

const fs = require('fs');
const path = require('path');
const { INDIAN_STATES } = require('../../shared/constants');

// Overridable for tests: point at a temp dir with a fixture cache file.
const DATA_DIR = process.env.INDIA_LOCATIONS_CACHE_DIR
  ? path.resolve(process.env.INDIA_LOCATIONS_CACHE_DIR)
  : path.join(__dirname, '..', 'data');
const CACHE_FILE = path.join(DATA_DIR, 'india-locations.json');
const CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // refresh at most every 90 days
const COUNTRIESNOW_BASE = 'https://countriesnow.space/api/v0.1';
const FETCH_TIMEOUT_MS = 20000;

// CountriesNow uses slightly different state spellings than our canonical
// list. Cities are fetched keyed by THEIR spelling, then stored under ours.
const STATE_NAME_FIXES = {
  'Andaman and Nicobar Islands': 'Andaman & Nicobar Islands',
  'Dadra and Nagar Haveli': 'Dadra & Nagar Haveli and Daman & Diu',
  'Daman and Diu': 'Dadra & Nagar Haveli and Daman & Diu',
  'Delhi (National Capital Territory)': 'Delhi',
  'Jammu and Kashmir': 'Jammu & Kashmir',
};

// Maps any spelling (case-insensitive) to the canonical INDIAN_STATES entry —
// e.g. "GUJARAT", "Jammu and Kashmir", "ANDAMAN AND NICOBAR ISLANDS" from
// third-party sources (India Post, Nominatim) all resolve to one canonical
// name. Unmappable input is returned unchanged (callers reject it).
const canonicalStateName = (raw) => {
  if (typeof raw !== 'string' || !raw.trim()) return raw;
  const trimmed = raw.trim();
  if (STATE_NAME_FIXES[trimmed]) return STATE_NAME_FIXES[trimmed];
  const exact = INDIAN_STATES.find((s) => s === trimmed);
  if (exact) return exact;
  const upper = trimmed.toUpperCase();
  const fixKey = Object.keys(STATE_NAME_FIXES).find((k) => k.toUpperCase() === upper);
  if (fixKey) return STATE_NAME_FIXES[fixKey];
  return INDIAN_STATES.find((s) => s.toUpperCase() === upper) || raw;
};

const normalizeStateName = canonicalStateName;

let memory = null; // { [canonicalState]: [city, ...] }
let loadingPromise = null;

async function postJson(endpoint, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${COUNTRIESNOW_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`CountriesNow ${endpoint} -> HTTP ${response.status}`);
    const json = await response.json();
    if (!json.error && json.data !== undefined && json.data !== null) return json.data;
    throw new Error(`CountriesNow ${endpoint} returned no data`);
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFromCountriesNow() {
  const statesData = await postJson('/countries/states', { country: 'India' });
  const rawStates = (statesData.states || []).map((s) => s && s.name).filter(Boolean);

  // Several raw spellings map to one canonical state (Dadra & Daman) — union
  // their city lists.
  const dataset = {};
  for (const rawName of rawStates) {
    const canonical = canonicalStateName(rawName);
    if (!INDIAN_STATES.includes(canonical)) continue; // skip anything unmapped
    const citiesData = await postJson('/countries/state/cities', {
      country: 'India',
      state: rawName,
    });
    const cities = (Array.isArray(citiesData) ? citiesData : [])
      .map((c) => (typeof c === 'string' ? c.trim() : ''))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
    dataset[canonical] = Array.from(new Set([...(dataset[canonical] || []), ...cities])).sort((a, b) =>
      a.localeCompare(b)
    );
  }
  return dataset;
}

function saveCache(dataset) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      CACHE_FILE,
      JSON.stringify({ fetchedAt: new Date().toISOString(), states: dataset }, null, 2),
      'utf8'
    );
  } catch (err) {
    console.error('[Locations] cache write failed:', err.message);
  }
}

function loadCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (!parsed || typeof parsed.states !== 'object') return null;
    const age = Date.now() - new Date(parsed.fetchedAt).getTime();
    return { dataset: parsed.states, fresh: Number.isFinite(age) && age < CACHE_TTL_MS };
  } catch {
    return null;
  }
}

// Loads the dataset into memory: fresh network fetch unless a recent cache
// file exists; a stale file is used only as a fallback when the network fails.
// Never rejects with a user-facing crash — callers get a throw to translate
// into 503 LOCATIONS_UNAVAILABLE.
async function ensureLoaded() {
  if (memory) return memory;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const cached = loadCache();
      if (cached && cached.fresh) {
        memory = cached.dataset;
        return memory;
      }
      try {
        const fresh = await fetchFromCountriesNow();
        if (Object.keys(fresh).length === 0) throw new Error('CountriesNow returned an empty dataset');
        memory = fresh;
        saveCache(fresh);
        return memory;
      } catch (fetchErr) {
        if (cached) {
          console.error('[Locations] network fetch failed, using stale cache:', fetchErr.message);
          memory = cached.dataset;
          return memory;
        }
        throw fetchErr;
      }
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

// Kick the fetch at boot so signups never pay the first-call latency. Failures
// are silent — controllers surface 503 until the dataset is available.
function warmUp() {
  ensureLoaded().catch((err) => {
    console.error('[Locations] warm-up failed (retry on demand):', err.message);
  });
}

function getStates() {
  return INDIAN_STATES.slice();
}

async function getCitiesForState(state) {
  if (typeof state !== 'string' || !INDIAN_STATES.includes(state)) return null;
  await ensureLoaded();
  return (memory[state] || []).slice();
}

async function cityBelongsToState(state, city) {
  if (typeof state !== 'string' || typeof city !== 'string' || !state || !city) return false;
  if (!INDIAN_STATES.includes(state)) return false;
  await ensureLoaded();
  return Array.isArray(memory[state]) && memory[state].includes(city);
}

function isReady() {
  return !!memory;
}

module.exports = {
  ensureLoaded,
  warmUp,
  getStates,
  getCitiesForState,
  cityBelongsToState,
  isReady,
  canonicalStateName,
  normalizeStateName,
  STATE_NAME_FIXES,
};