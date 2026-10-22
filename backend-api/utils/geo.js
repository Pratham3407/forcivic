const POLYGON_TYPES = new Set(['Polygon', 'MultiPolygon']);

function isPosition(value) {
  return Array.isArray(value)
    && value.length >= 2
    && Number.isFinite(value[0])
    && Number.isFinite(value[1])
    && value[0] >= -180
    && value[0] <= 180
    && value[1] >= -90
    && value[1] <= 90;
}

function extractGeometry(input) {
  let value = input;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  if (value.type === 'Feature') return extractGeometry(value.geometry);
  if (value.type === 'FeatureCollection') {
    return (value.features || []).map(extractGeometry).find(Boolean) || null;
  }
  if (value.type === 'GeometryCollection') {
    return (value.geometries || []).map(extractGeometry).find(Boolean) || null;
  }
  return POLYGON_TYPES.has(value.type)
    ? { type: value.type, coordinates: value.coordinates }
    : null;
}

function validRing(ring) {
  return Array.isArray(ring)
    && ring.length >= 4
    && ring.every(isPosition)
    && ring[0][0] === ring[ring.length - 1][0]
    && ring[0][1] === ring[ring.length - 1][1];
}

function signedRingArea(ring) {
  return ring.reduce((sum, point, index) => {
    const next = ring[(index + 1) % ring.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0) / 2;
}

function validateGeometry(geometry) {
  const errors = [];
  const polygons = geometry && geometry.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry && geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : null;

  if (!polygons || polygons.length === 0) {
    return { ok: false, errors: ['Geometry must be a Polygon or MultiPolygon'], warnings: [] };
  }
  polygons.forEach((polygon, polygonIndex) => {
    if (!Array.isArray(polygon) || polygon.length === 0) {
      errors.push(`Polygon ${polygonIndex} has no rings`);
      return;
    }
    polygon.forEach((ring, ringIndex) => {
      if (!validRing(ring)) {
        errors.push(`Polygon ${polygonIndex} ring ${ringIndex} is not a closed valid ring`);
      }
    });
    if (validRing(polygon[0]) && signedRingArea(polygon[0]) === 0) {
      errors.push(`Polygon ${polygonIndex} encloses no area`);
    }
  });
  return { ok: errors.length === 0, errors, warnings: [] };
}

module.exports = { extractGeometry, validateGeometry };
