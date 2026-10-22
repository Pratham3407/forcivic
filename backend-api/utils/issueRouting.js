const Zone = require('../models/Zone');
const City = require('../models/City');
const State = require('../models/State');
const Ward = require('../models/Ward');
const { lookupPincode } = require('./pincodeLookup');

// Geo-routing for a newly reported issue into its administrative tier.
// Resolution order (server-side only — the client can never choose its tier):
//   1. Zone boundary match   -> routingStatus 'routed'    (zoneId + scope set)
//   2. Nearest zone center   -> routingStatus 'nearest'   (within NEAREST_ZONE_MAX_METERS)
//   3. City boundary         -> routingStatus 'city_routed' (city known, but no
//                                                              zone could be selected)
//   4. Pincode lookup        -> routingStatus 'geolocated' (state/city known, no
//                                                              city boundary in the DB)
//   5. Nothing resolvable    -> routingStatus 'unrouted' (queued; no admin claims it)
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
    const cityPattern = new RegExp(`^${esc(city)}$`, 'i');
    const cityDoc = await City.findOne({
      stateCode,
      $or: [{ name: cityPattern }, { district: cityPattern }],
    }).lean();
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
      // Zone polygons are the authoritative operational scope. Check them
      // before city polygons because manually drawn city boundaries may
      // overlap; choosing a containing city first can hide the correct zone.
      const containingCities = await City.find({
        isActive: true,
        boundary: { $geoIntersects: { $geometry: point } },
      }).select('_id stateCode name').lean();
      const containingCityIds = containingCities.map((city) => city._id);
      // A zone boundary is the authoritative operational scope. Do not require
      // the point to also be inside the city polygon: manually drawn city
      // boundaries can be stale or differ slightly from the zone boundary.
      // When polygons overlap, prefer zones belonging to a containing city.
      const exactZones = await Zone.find({
        isActive: true,
        boundary: { $geoIntersects: { $geometry: point } },
      }).lean();
      if (exactZones.length > 0) {
        const zoneCityIds = [...new Set(exactZones.map((zone) => String(zone.cityId)).filter(Boolean))];
        const activeCities = await City.find({
          _id: { $in: zoneCityIds },
          isActive: true,
        }).select('_id').lean();
        const activeCityIds = new Set(activeCities.map((city) => String(city._id)));
        const validZones = exactZones.filter((zone) => activeCityIds.has(String(zone.cityId)));
        if (validZones.length === 0) {
          return { ...NO_TIER };
        }

        // Valid configurations should not overlap zones. If legacy/manual
        // data does, use the most specific (smallest-area) polygon rather
        // than letting Mongo return an arbitrary city/zone.
        const cityZones = containingCityIds.length > 0
          ? validZones.filter((candidate) =>
            containingCityIds.some((cityId) => String(cityId) === String(candidate.cityId))
          )
          : validZones;
        const candidateCityIds = new Set(validZones.map((candidate) => String(candidate.cityId)));
        // Without a containing city, an overlapping zone from multiple cities
        // is ambiguous; never assign it arbitrarily to a nearby jurisdiction.
        if (containingCityIds.length === 0 && candidateCityIds.size > 1) {
          return { ...NO_TIER, routingStatus: 'unrouted' };
        }
        const candidatesForSelection = containingCityIds.length > 0 ? cityZones : validZones;
        if (candidatesForSelection.length === 0) {
          return { ...NO_TIER };
        }
        const zone = candidatesForSelection
          .map((candidate) => ({
            candidate,
            area: polygonCoordinateArea(candidate.boundary),
          }))
          .sort((a, b) => a.area - b.area)[0].candidate;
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

      // Resolve the containing city first. Zone selection must be constrained
      // to that city; otherwise a nearby zone from another city can claim an
      // issue that the city admin correctly sees through cityId.
      const containingCity = containingCities[0] || null;
      // A nearest-zone fallback is safe only after a containing city has
      // identified the responsible jurisdiction. Never let an unscoped
      // nearest search assign an issue to another city's zone.
      const cityZoneFilter = containingCity ? { cityId: containingCity._id } : null;

      // A city boundary is not an administrative issue scope. Try the nearest
      // active zone before falling back to city-only routing so points inside a
      // city but just outside/alongside a zone polygon still reach the correct
      // Zone Admin dashboard.
      const nearest = cityZoneFilter
        ? await Zone.findOne({
          isActive: true,
          ...cityZoneFilter,
          center: {
            $near: { $geometry: point, $maxDistance: NEAREST_ZONE_MAX_METERS },
          },
        }).lean()
        : null;
      if (nearest) {
        return tierFromZone(nearest, 'nearest');
      }

      if (containingCity) {
        let stateName = containingCity.stateCode;
        const state = await State.findOne({ code: containingCity.stateCode }).lean();
        if (state) stateName = state.name;

        return {
          state: stateName,
          stateCode: containingCity.stateCode,
          city: containingCity.name,
          cityId: containingCity._id,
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
  } catch (error) {
    // Geo-query failures (e.g. no 2dsphere index in a test DB) must never block
    // reporting — fall through to unrouted.
    console.warn('[IssueRouting] Geo-routing failed; using fallback routing:', error.message);
  }

  return { ...NO_TIER };
}

function polygonCoordinateArea(boundary) {
  const rings = boundary?.type === 'Polygon'
    ? boundary.coordinates
    : boundary?.type === 'MultiPolygon'
      ? boundary.coordinates.flat()
      : [];
  return rings.reduce((total, ring) => {
    let area = 0;
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      area += x1 * y2 - x2 * y1;
    }
    return total + Math.abs(area) / 2;
  }, 0);
}

module.exports = { routeIssueToTier, NEAREST_ZONE_MAX_METERS, NO_TIER };