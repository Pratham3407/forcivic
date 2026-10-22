// Reverse geocoding proxy (Section 19: keep any geocoding key server-side).
// Proxies OpenStreetMap Nominatim (keyless, fine for demo load) so the mobile
// app never calls a third-party geocoder directly and never embeds a secret.

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';
const SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const REQUEST_TIMEOUT_MS = 6000;
const { getStates, getCitiesForState, normalizeStateName } = require('../utils/indiaLocations');
const { lookupPincode } = require('../utils/pincodeLookup');
const { fail } = require('../utils/validation');
const { extractGeometry, validateGeometry } = require('../utils/geo');

function matchesRequestedBoundary(result, name, stateName) {
  const address = result && result.address && typeof result.address === 'object' ? result.address : {};
  const requestedName = name.toLowerCase();
  const requestedState = stateName.toLowerCase();
  const entityNames = [
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.county,
    address.city_district,
  ].filter(Boolean).map((value) => String(value).toLowerCase());
  const resultState = String(address.state || '').toLowerCase();
  const nameMatches = entityNames.some((value) => value === requestedName)
    || String(result.display_name || '').toLowerCase().startsWith(`${requestedName},`);
  const stateMatches = !requestedState || !resultState || resultState === requestedState;
  return nameMatches && stateMatches;
}

// Shared normalization for Nominatim address objects. Reverse and forward
// geocoders must produce the same layout so the app has ONE geocoding shape.
function normalizeNominatimAddress(address) {
  const stateRaw = address.state || address.state_district || null;
  const state = stateRaw ? normalizeStateName(stateRaw) : null;
  const district = address.county || address.state_district || state || null;
  const city = address.city || address.town || address.village || district || null;
  const pincode = address.postcode ? String(address.postcode).trim() : null;
  return { state, district, city, pincode };
}

// India Post is authoritative for pincode -> state/city/district labels;
// Nominatim supplies the coordinates. When one is missing we prefer the other.
async function validatePincodeAgainstIndiaPost(pincode) {
  if (!pincode || !/^\d{6}$/.test(pincode)) {
    return { validatedLocation: null, pincodeValidated: false };
  }
  try {
    const validatedLocation = await lookupPincode(pincode);
    return { validatedLocation, pincodeValidated: true };
  } catch {
    return { validatedLocation: null, pincodeValidated: false };
  }
}

// @desc    Canonical Indian states/UTs (no dataset dependency — shared list)
// @route   GET /api/v1/location/states
// @access  Public
const listStates = (req, res) => {
  res.json({ states: getStates() });
};

// @desc    Cities for a state, from the cached India dataset
// @route   GET /api/v1/location/cities?state=Gujarat
// @access  Public
const listCities = async (req, res, next) => {
  try {
    let state = String(req.query.state || '').trim();
    
    // Quick map for demo purposes
    if (state.toUpperCase() === 'GJ') state = 'Gujarat';
    if (state.toUpperCase() === 'MH') state = 'Maharashtra';
    if (state.toUpperCase() === 'DL') state = 'Delhi';
    if (state.toUpperCase() === 'KA') state = 'Karnataka';
    
    if (!state) {
      return fail(res, 400, 'VALIDATION_ERROR', 'state query parameter is required');
    }
    let cities;
    try {
      cities = await getCitiesForState(state);
    } catch {
      return fail(res, 503, 'LOCATIONS_UNAVAILABLE', 'City dataset is not available right now. Please try again shortly.');
    }
    if (cities === null) {
      return fail(res, 404, 'UNKNOWN_STATE', `Unknown state "${state}". Choose from the list of Indian states/UTs`);
    }
    res.json({ state, cities });
  } catch (error) {
    next(error);
  }
};

// @desc    Cities from the DB (returns id and name)
// @route   GET /api/v1/location/db-cities
// @access  Public
const listDbCities = async (req, res, next) => {
  try {
    const City = require('../models/City');
    const rawState = String(req.query.state || '').trim();
    if (!rawState) {
      return fail(res, 400, 'VALIDATION_ERROR', 'state query parameter is required');
    }
    const state = rawState.toUpperCase() === 'GUJARAT' ? 'GJ' : rawState.toUpperCase();
    const cities = await City.find({
      isActive: true,
      stateCode: state,
    }).select('name stateCode').sort({ name: 1 }).lean();
    res.json({ cities });
  } catch (error) {
    next(error);
  }
};

// @desc    Fetch a specific City's GIS boundary polygon from the database
// @route   GET /api/v1/location/city-polygon/:id
// @access  Public (or Private)
const getCityPolygon = async (req, res, next) => {
  try {
    const City = require('../models/City');
    const city = await City.findById(req.params.id).lean();
    if (!city) {
      return fail(res, 404, 'NOT_FOUND', 'City not found in GIS database');
    }
    res.json(city);
  } catch (error) {
    next(error);
  }
};

const fetchCityBoundary = async (req, res, next) => {
  try {
    const name = String(req.query.name || '').trim();
    const rawState = String(req.query.stateCode || req.query.state || '').trim();
    const stateCode = rawState.toUpperCase() === 'GUJARAT' ? 'GJ' : rawState.toUpperCase();
    if (!name) return fail(res, 400, 'VALIDATION_ERROR', 'name query parameter is required');
    const stateName = stateCode === 'GJ' ? 'Gujarat' : rawState;
    const query = stateName ? `${name}, ${stateName}, India` : `${name}, India`;
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      'accept-language': 'en',
      polygon_geojson: '1',
      addressdetails: '1',
      limit: '5',
      countrycodes: 'in',
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let data;
    try {
      const response = await fetch(`${SEARCH_URL}?${params.toString()}`, {
        headers: {
          'User-Agent': 'ForLokCivic/1.0 (boundary ingestion)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!response.ok) return fail(res, 502, 'GEOCODE_FAILED', 'The boundary service is not available right now.');
      data = await response.json();
    } finally {
      clearTimeout(timeout);
    }
    const candidates = (Array.isArray(data) ? data : [])
      .filter((result) => matchesRequestedBoundary(result, name, stateName))
      .map((result) => ({ result, geometry: extractGeometry(result.geojson) }))
      .map((candidate) => ({ ...candidate, check: validateGeometry(candidate.geometry) }))
      .filter((candidate) => candidate.check.ok);
    if (candidates.length > 1) {
      return fail(res, 409, 'BOUNDARY_AMBIGUOUS', `Multiple usable boundaries were found for "${name}". Select or upload one explicitly.`);
    }
    if (candidates.length === 1) {
      const { result, geometry, check } = candidates[0];
      return res.json({
        name,
        stateCode,
        displayName: result.display_name || name,
        geometry,
        boundaryStatus: 'approximate',
        boundarySource: 'nominatim',
        boundarySourceUrl: result.osm_type && result.osm_id
          ? `https://www.openstreetmap.org/${result.osm_type}/${result.osm_id}`
          : `${SEARCH_URL}?q=${encodeURIComponent(query)}`,
        warnings: [
          'This OpenStreetMap boundary is approximate and must be reviewed before use.',
          ...check.warnings,
        ],
      });
    }
    return fail(res, 404, 'BOUNDARY_NOT_FOUND', `No usable polygon boundary was found for "${name}".`);
  } catch (error) {
    next(error);
  }
};

// @desc    Resolve a 6-digit Indian pincode to state/city/district
// @route   GET /api/v1/location/pincode/:code
// @access  Public
const lookupPincodeController = async (req, res, next) => {
  try {
    const code = String(req.params.code || '').trim();
    let result;
    try {
      result = await lookupPincode(code);
    } catch (err) {
      if (err.code === 'INVALID_PINCODE') {
        return fail(res, 400, 'INVALID_PINCODE', 'Pincode must be exactly 6 digits');
      }
      if (err.code === 'PINCODE_NOT_FOUND') {
        return fail(res, 404, 'PINCODE_NOT_FOUND', `No records found for pincode ${code}`);
      }
      return fail(res, 502, 'PINCODE_LOOKUP_FAILED', 'Pincode lookup service is not available right now. Please try again shortly.');
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
};

function isValidCoord(value, min, max) {
  const num = parseFloat(value);
  return Number.isFinite(num) && num >= min && num <= max;
}

// @desc    Reverse geocode lat/lng to a postal code (Indian PIN)
// @route   GET /api/v1/location/reverse?lat=23.37&lng=85.32
// @access  Public
const reverseGeocode = async (req, res, next) => {
  try {
    const { lat, lng } = req.query;

    if (!isValidCoord(lat, -90, 90) || !isValidCoord(lng, -180, 180)) {
      const err = new Error('lat and lng must be valid decimal coordinates.');
      err.code = 'INVALID_PARAMETERS';
      res.status(400);
      throw err;
    }

    const url = `${NOMINATIM_URL}?format=jsonv2&accept-language=en&lat=${parseFloat(lat)}&lon=${parseFloat(lng)}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let data;
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'ForLokCivic/1.0 (SIH-25031 hackathon demo)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        res.status(502);
        throw new Error('Reverse-geocoding service returned an error.');
      }
      data = await response.json();
    } catch (fetchErr) {
      if (res.statusCode === 200) res.status(502);
      throw fetchErr;
    } finally {
      clearTimeout(timeout);
    }

    const address = (data && data.address) || {};
    const { pincode, state, district, city } = normalizeNominatimAddress(address);
    const { validatedLocation, pincodeValidated } = await validatePincodeAgainstIndiaPost(pincode);

    res.json({
      latitude: parseFloat(lat),
      longitude: parseFloat(lng),
      pincode,
      pincodeValidated,
      state: validatedLocation ? validatedLocation.state : state,
      city: validatedLocation ? validatedLocation.city : city,
      district: validatedLocation ? validatedLocation.district : district,
      address,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Forward geocode a free-text Indian address/pincode into coordinates
// @route   GET /api/v1/location/search?q=<query>
// @access  Public
const forwardGeocode = async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 3) {
      return fail(res, 400, 'INVALID_PARAMETERS', 'q must be at least 3 characters (street, area, city or pincode).');
    }

    const isPincode = /^\d{6}$/.test(q);
    const params = new URLSearchParams({
      q,
      format: 'jsonv2',
      'accept-language': 'en',
      addressdetails: '1',
      limit: '3',
      countrycodes: 'in',
    });
    const url = `${SEARCH_URL}?${params.toString()}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let data;
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'ForLokCivic/1.0 (SIH-25031 hackathon demo)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        res.status(502);
        throw new Error('Forward-geocoding service returned an error.');
      }
      data = await response.json();
    } catch (fetchErr) {
      if (res.statusCode === 200) res.status(502);
      throw fetchErr;
    } finally {
      clearTimeout(timeout);
    }

    const results = Array.isArray(data) ? data : [];
    const best = results[0] || null;
    if (!best) {
      return fail(
        res,
        404,
        isPincode ? 'PINCODE_NOT_FOUND' : 'GEOCODE_NOT_FOUND',
        `No location found for "${q}".`,
      );
    }

    const address = best.address && typeof best.address === 'object' ? best.address : {};
    const { pincode, state, district, city } = normalizeNominatimAddress(address);
    const pincodeSource = pincode || (isPincode ? q : null);
    const { validatedLocation, pincodeValidated } = await validatePincodeAgainstIndiaPost(pincodeSource);

    res.json({
      latitude: parseFloat(best.lat),
      longitude: parseFloat(best.lon),
      displayName: best.display_name || null,
      pincode: pincodeSource,
      pincodeValidated,
      state: validatedLocation ? validatedLocation.state : state,
      city: validatedLocation ? validatedLocation.city : city,
      district: validatedLocation ? validatedLocation.district : district,
      address,
      matches: results.length,
      source: 'nominatim',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  reverseGeocode,
  forwardGeocode,
  listStates,
  listCities,
  listDbCities,
  getCityPolygon,
  fetchCityBoundary,
  lookupPincodeController,
};
