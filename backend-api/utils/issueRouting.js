const Zone = require('../models/Zone');
const City = require('../models/City');
const State = require('../models/State');
const Ward = require('../models/Ward');
const { lookupPincode } = require('./pincodeLookup');

// Geo-routing for a newly reported issue into its administrative tier.
// Resolution order (server-side only — the client can never choose its tier):
//   1. Zone boundary match   -> routingStatus 'routed'    (zoneId + scope set)
//   2. Nearest zone center   -> routingStatus 'nearest'   (within NEAREST_ZONE_MAX_METERS)
//   3. Pincode lookup        -> routingStatus 'geolocated' (state/city known, no
//                                                              zone boundary in the DB yet)
//   4. Nothing resolvable    -> routingStatus 'unrouted'   (queued; no admin claims it)
//
// Coordinates are GeoJSON [longitude, latitude] (Mongo convention). A
// `pincodeRecord` override is accepted so tests can inject an offline lookup.
const NEAREST_ZONE_MAX_METERS = 25000;

const NO_TIER = {
  state: '',
  stateCode: '',
  city: '',
  cityId: null,
  zoneId: null,
  wardId: null,
  routingStatus: 'unrouted',
};

async function tierFromZone(zone, routingStatus) {
  let cityName = '';
  if (zone.cityId) {
    const city = await City.findById(zone.cityId).lean();
    cityName = city ? city.name : '';
  }
  let stateName = zone.stateCode;
  const state = await State.findOne({ code: zone.stateCode }).lean();
  if (state) stateName = state.name;
  return {
    state: stateName,
    stateCode: zone.stateCode,
    city: cityName,
    cityId: zone.cityId || null,
    zoneId: zone._id,
    wardId: null,
    routingStatus,
  };
}

async function tierFromPincode(pincodeRecord) {
  if (!pincodeRecord) return null;
  const city = String(pincodeRecord.city || '').trim();
  const state = String(pincodeRecord.state || '').trim();
  if (!city || !state) return null;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const statePattern = new RegExp(`^${esc(state)}$`, 'i');
  let stateCode = state.toUpperCase();
  try {
    const canon = await State.findOne({
      $or: [{ name: statePattern }, { code: statePattern }],
    }).lean();
    if (canon && canon.code) stateCode = canon.code;
  } catch {
    stateCode = state.toUpperCase();
  }
  let cityId = null;
  try {
    const cityDoc = await City.findOne({ name: city, stateCode }).lean();
    cityId = cityDoc ? cityDoc._id : null;
  } catch {
    cityId = null;
  }
  return {
    state,
    stateCode,
    city,
    cityId,
    zoneId: null,
    wardId: null,
    routingStatus: 'geolocated',
  };
}

async function routeIssueToTier({ pincode, longitude, latitude, pincodeRecord, department } = {}) {
  const lon = Number(longitude);
  const lat = Number(latitude);
  const hasCoords = Number.isFinite(lon) && Number.isFinite(lat);
  const point = hasCoords ? { type: 'Point', coordinates: [lon, lat] } : null;

  try {
    if (point) {
      const zone = await Zone.findOne({
        isActive: true,
        boundary: { $geoIntersects: { $geometry: point } },
      }).lean();

      if (zone) {
        let ward = null;
        if (department) {
          ward = await Ward.findOne({
            isActive: true,
            zoneIds: zone._id,
            department,
          }).lean();
        }
        
        const tier = await tierFromZone(zone, 'routed');
        if (ward) tier.wardId = ward._id;
        return tier;
      }



      // A city boundary is not an administrative issue scope. Try the nearest
      // active zone before falling back to city-only routing so points inside a
      // city but just outside/alongside a zone polygon still reach the correct
      // Zone Admin dashboard.
      const nearest = await Zone.findOne({
        isActive: true,
        center: {
          $near: { $geometry: point, $maxDistance: NEAREST_ZONE_MAX_METERS },
        },
      }).lean();
      if (nearest) {
        return tierFromZone(nearest, 'nearest');
      }

      const city = await City.findOne({
        isActive: true,
        boundary: { $geoIntersects: { $geometry: point } }
      }).lean();

      if (city) {
        let stateName = city.stateCode;
        const state = await State.findOne({ code: city.stateCode }).lean();
        if (state) stateName = state.name;

        return {
          state: stateName,
          stateCode: city.stateCode,
          city: city.name,
          cityId: city._id,
          zoneId: null,
          wardId: null,
          routingStatus: 'city_routed'
        };
      }
    }

    const lookup =
      pincodeRecord ||
      (String(pincode || '').length === 6 ? await lookupPincode(String(pincode)).catch(() => null) : null);
    if (lookup && lookup.state && lookup.city) {
      return tierFromPincode(lookup);
    }
  } catch {
    // Geo-query failures (e.g. no 2dsphere index in a test DB) must never block
    // reporting — fall through to unrouted.
  }

  return { ...NO_TIER };
}

module.exports = { routeIssueToTier, NEAREST_ZONE_MAX_METERS, NO_TIER };