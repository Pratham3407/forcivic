// Location / reverse-geocoding helpers (pure functions — no React Native imports,
// so they stay unit-testable in plain Node).

import { isValidPincode } from '../utils/validation';
import { api } from './api';

// Only reverse-geocode when the user has moved meaningfully AND the last call
// happened at least a debounce interval ago — avoids firing a network call for
// every tiny GPS wobble. A failed attempt can be retried sooner (see
// RETRY_INTERVAL_MS) so a transient outage doesn't leave the pincode stuck.
// Debounce window for address/pincode edits before a geocode request fires.
export const GEOCODE_DEBOUNCE_MS = 650;

// Normalize a forward-geocode response into a single authoritative location.
// Throws a typed error on failure instead of silently keeping stale coords.
export function normalizeGeocodeResult(raw) {
  if (!raw || typeof raw.latitude !== 'number' || typeof raw.longitude !== 'number') {
    return null;
  }
  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    pincode: raw.pincode && isValidPincode(String(raw.pincode)) ? String(raw.pincode) : null,
    state: raw.state || null,
    city: raw.city || null,
    district: raw.district || null,
    displayName: raw.displayName || null,
  };
}

// Shared forward-geocoding entry point (D1): a manually entered address or
// pincode is the authoritative source for coordinates. Used by BOTH the
// signup flow and the report flow — never bid farewell to a second path.
// Returns { latitude, longitude, pincode, state, city, district, displayName }
// or throws an Error with code GEOCODE_NOT_FOUND / GEOCODE_TOO_SHORT.
export async function resolveTypedLocation(query) {
  const q = String(query || '').trim();
  if (q.length < 3) {
    const err = new Error('Enter at least 3 characters (street, area, city or pincode).');
    err.code = 'GEOCODE_TOO_SHORT';
    throw err;
  }
  let raw;
  try {
    raw = await api.geocodeAddress(q);
  } catch (err) {
    if (err && (err.code === 'GEOCODE_NOT_FOUND' || err.code === 'PINCODE_NOT_FOUND')) {
      const e = new Error('No location matches that address or pincode. Try a nearby street, area or your pincode.');
      e.code = 'GEOCODE_NOT_FOUND';
      throw e;
    }
    throw err; // network / 5xx errors surface as-is to the caller
  }
  const result = normalizeGeocodeResult(raw);
  if (!result) {
    const e = new Error('No location matches that address or pincode. Try a nearby street, area or your pincode.');
    e.code = 'GEOCODE_NOT_FOUND';
    throw e;
  }
  return result;
}

export const REVERSE_GEOCODE_THRESHOLD_METERS = 300;
export const REVERSE_GEOCODE_MIN_INTERVAL_MS = 30000;
export const REVERSE_GEOCODE_RETRY_INTERVAL_MS = 15000;

// Haversine distance between two { latitude, longitude } points in meters.
export function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Returns true when a new reverse-geocoding call is warranted.
export function shouldReverseGeocode(prevPoint, nextPoint, lastAttemptAt, { lastFailed = false } = {}) {
  if (!nextPoint) return false;
  if (!prevPoint) return true; // first known fix — always geocode
  const moved = distanceMeters(prevPoint, nextPoint);
  const elapsed = lastAttemptAt ? Date.now() - lastAttemptAt : Infinity;
  if (lastFailed) return elapsed >= REVERSE_GEOCODE_RETRY_INTERVAL_MS;
  return moved >= REVERSE_GEOCODE_THRESHOLD_METERS && elapsed >= REVERSE_GEOCODE_MIN_INTERVAL_MS;
}

// Extract a valid Indian 6-digit PIN code from an address-like object.
// Returns a string, or null if missing/invalid — never stores an invalid code.
export function extractPincode(address) {
  if (!address) return null;
  const raw = address.postalCode || address.postcode || address.zip || address.PIN;
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  return isValidPincode(str) ? str : null;
}

// Normalize an issue's coordinates to { latitude, longitude }.
// Handles both the mobile mock shape ({ coordinates: { lat, lng } }) and the
// backend GeoJSON shape ({ location: { type, coordinates: [lng, lat] } }).
export function getIssueCoords(issue = {}) {
  if (!issue) return null;

  const c = issue.coordinates;
  if (c && typeof c.latitude === 'number' && typeof c.longitude === 'number') {
    return { latitude: c.latitude, longitude: c.longitude };
  }

  const loc = issue.location && issue.location.coordinates;
  if (Array.isArray(loc) && loc.length >= 2) {
    const [lng, lat] = loc;
    if (typeof lng === 'number' && typeof lat === 'number') {
      return { latitude: lat, longitude: lng };
    }
  }

  if (typeof issue.latitude === 'number' && typeof issue.longitude === 'number') {
    return { latitude: issue.latitude, longitude: issue.longitude };
  }

  return null;
}

// Bearing in degrees (0 = north) between two points — used by the web canvas
// fallback map to hint the map orientation toward the user.
export function bearingDegrees(a, b) {
  if (!a || !b) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLng = toRad(b.longitude - a.longitude);
  const y = Math.sin(dLng) * Math.cos(toRad(b.latitude));
  const x =
    Math.cos(toRad(a.latitude)) * Math.sin(toRad(b.latitude)) -
    Math.sin(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// Centroid of a set of issues' coordinates — used by the web canvas fallback to
// center on the issues when no GPS fix is available yet (never fake pins).
// Returns { latitude, longitude } or null when no issue has valid coordinates.
export function centroidOfIssueCoords(issues) {
  if (!Array.isArray(issues)) return null;
  let lat = 0;
  let lng = 0;
  let count = 0;
  issues.forEach((issue) => {
    const c = getIssueCoords(issue);
    if (c) {
      lat += c.latitude;
      lng += c.longitude;
      count += 1;
    }
  });
  if (count === 0) return null;
  return { latitude: lat / count, longitude: lng / count };
}

// Bounding box over all placeable issue coordinates. Returns null when nothing
// has valid coordinates. Shared by the camera-fit helpers below.
function collectBounds(issues) {
  if (!Array.isArray(issues)) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let count = 0;
  issues.forEach((issue) => {
    const c = getIssueCoords(issue);
    if (!c) return;
    if (c.latitude < minLat) minLat = c.latitude;
    if (c.latitude > maxLat) maxLat = c.latitude;
    if (c.longitude < minLng) minLng = c.longitude;
    if (c.longitude > maxLng) maxLng = c.longitude;
    count += 1;
  });
  if (count === 0) return null;
  return { minLat, maxLat, minLng, maxLng, count };
}

export const FIT_MIN_DELTA = 0.01;
export const FIT_MAX_DELTA = 10;
export const FIT_PADDING_FACTOR = 1.4;

// A { latitude, longitude, latitudeDelta, longitudeDelta } region that frames
// the given issues with padding — so the native map never sits on a
// country-scale viewport when there are markers to show but no GPS fix yet.
// Returns null when no issue has valid coordinates.
export function fitRegionFromIssues(issues, { minDelta = FIT_MIN_DELTA, maxDelta = FIT_MAX_DELTA, paddingFactor = FIT_PADDING_FACTOR } = {}) {
  const b = collectBounds(issues);
  if (!b) return null;
  const latitude = (b.minLat + b.maxLat) / 2;
  const longitude = (b.minLng + b.maxLng) / 2;
  const mPerDegLng = 111320 * Math.cos((latitude * Math.PI) / 180);
  const spanLngDeg = (b.maxLng - b.minLng) * mPerDegLng / 111320;
  const spanDeg = Math.max(b.maxLat - b.minLat, spanLngDeg);
  const delta = Math.max(minDelta, Math.min(maxDelta, spanDeg * paddingFactor));
  return { latitude, longitude, latitudeDelta: delta, longitudeDelta: delta };
}

export const FIT_MIN_ZOOM_METERS = 300;
export const FIT_MAX_ZOOM_METERS = 20000;

// Height-in-meters that keeps the whole issue set on the web canvas map
// (which is centered on the issue centroid when there's no GPS). Clamped so a
// single marker still gets a useful neighborhood view instead of 0 zoom.
export function issuesFitZoomMeters(issues, { minMeters = FIT_MIN_ZOOM_METERS, maxMeters = FIT_MAX_ZOOM_METERS, paddingFactor = FIT_PADDING_FACTOR } = {}) {
  const b = collectBounds(issues);
  if (!b) return minMeters;
  const lat = (b.minLat + b.maxLat) / 2;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const spanLatM = (b.maxLat - b.minLat) * 111320;
  const spanLngM = (b.maxLng - b.minLng) * mPerDegLng;
  const meters = Math.max(spanLatM, spanLngM) * paddingFactor;
  return Math.max(minMeters, Math.min(maxMeters, meters));
}
