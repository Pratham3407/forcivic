const assert = require('assert');
const {
  fetchCityBoundary,
} = require('../controllers/locationController');

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

const boundary = {
  type: 'Polygon',
  coordinates: [[
    [72.5, 22.5],
    [72.6, 22.5],
    [72.6, 22.6],
    [72.5, 22.6],
    [72.5, 22.5],
  ]],
};

async function invoke(query) {
  const res = response();
  let nextError;
  await fetchCityBoundary({ query }, res, (error) => {
    nextError = error;
  });
  return { res, nextError };
}

async function main() {
  const originalFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      async json() {
        return [
          {
            display_name: 'Wrong City, Gujarat, India',
            address: { city: 'Wrong City', state: 'Gujarat' },
            geojson: boundary,
            osm_type: 'relation',
            osm_id: 1,
          },
          {
            display_name: 'Test City, Gujarat, India',
            address: { city: 'Test City', state: 'Gujarat' },
            geojson: boundary,
            osm_type: 'relation',
            osm_id: 2,
          },
        ];
      },
    });

    const match = await invoke({ name: 'Test City', stateCode: 'GJ' });
    assert.strictEqual(match.nextError, undefined);
    assert.strictEqual(match.res.body.name, 'Test City');
    assert.strictEqual(match.res.body.boundarySource, 'nominatim');
    assert.strictEqual(match.res.body.boundaryStatus, 'approximate');
    assert.strictEqual(match.res.body.boundarySourceUrl, 'https://www.openstreetmap.org/relation/2');

    global.fetch = async () => ({
      ok: true,
      async json() {
        return [{
          display_name: 'Test City, Gujarat, India',
          address: { city: 'Test City', state: 'Gujarat' },
          geojson: { type: 'Point', coordinates: [72.55, 22.55] },
        }];
      },
    });
    const missing = await invoke({ name: 'Test City', stateCode: 'GJ' });
    assert.ok(missing.nextError);
    assert.strictEqual(missing.nextError.code, 'BOUNDARY_NOT_FOUND');

    global.fetch = async () => ({
      ok: true,
      async json() {
        return [
          {
            display_name: 'Test City, Gujarat, India',
            address: { city: 'Test City', state: 'Gujarat' },
            geojson: boundary,
          },
          {
            display_name: 'Test City, Gujarat, India (alternate)',
            address: { city: 'Test City', state: 'Gujarat' },
            geojson: boundary,
          },
        ];
      },
    });
    const ambiguous = await invoke({ name: 'Test City', stateCode: 'GJ' });
    assert.ok(ambiguous.nextError);
    assert.strictEqual(ambiguous.nextError.code, 'BOUNDARY_AMBIGUOUS');

    console.log('locationBoundary.test.js: passed');
  } finally {
    global.fetch = originalFetch;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
