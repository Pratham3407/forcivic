// Reverse geocoding proxy (Section 19: keep any geocoding key server-side).
// Proxies OpenStreetMap Nominatim (keyless, fine for demo load) so the mobile
// app never calls a third-party geocoder directly and never embeds a secret.

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';
const REQUEST_TIMEOUT_MS = 6000;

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

    res.json({
      latitude: parseFloat(lat),
      longitude: parseFloat(lng),
      pincode,
      address,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { reverseGeocode };
