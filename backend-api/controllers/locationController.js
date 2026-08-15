// Reverse geocoding proxy (Section 19: keep any geocoding key server-side).
// Proxies OpenStreetMap Nominatim (keyless, fine for demo load) so the mobile
// app never calls a third-party geocoder directly and never embeds a secret.

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';
const REQUEST_TIMEOUT_MS = 6000;
const { getStates, getCitiesForState, normalizeStateName } = require('../utils/indiaLocations');
const { lookupPincode } = require('../utils/pincodeLookup');
const { fail } = require('../utils/validation');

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
    const state = String(req.query.state || '').trim();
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
    const pincode = address.postcode ? String(address.postcode).trim() : null;

    // Nominatim state spellings vary; normalize to our canonical list so the
    // signup flow can validate whatever we send back.
    const stateRaw = address.state || address.state_district || null;
    const state = stateRaw ? normalizeStateName(stateRaw) : null;
    const district = address.county || address.state_district || state || null;
    const city = address.city || address.town || address.village || district || null;

    // When a postcode came back AND it resolves through the India Post lookup,
    // that record is authoritative for the state/city/district combo — a
    // Nominatim label alone is not reliable enough to pre-fill a signup.
    let pincodeValidated = false;
    let validatedLocation = null;
    if (pincode && /^\d{6}$/.test(pincode)) {
      try {
        validatedLocation = await lookupPincode(pincode);
        pincodeValidated = true;
      } catch {
        // Lookup unavailable or pincode unknown — keep the raw Nominatim
        // values; the app treats this as "not validated" and lets the user
        // confirm or correct manually. Never blocks signup.
      }
    }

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

module.exports = { reverseGeocode, listStates, listCities, lookupPincodeController };
