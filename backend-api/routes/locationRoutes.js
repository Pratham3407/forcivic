const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  reverseGeocode,
  forwardGeocode,
  listStates,
  listCities,
  listDbCities,
  getCityPolygon,
  fetchCityBoundary,
  lookupPincodeController,
} = require('../controllers/locationController');

router.get('/search', forwardGeocode);
router.get('/reverse', reverseGeocode);
router.get('/pincode/:code', lookupPincodeController);
router.get('/states', listStates);
router.get('/cities', listCities);
router.get('/db-cities', listDbCities);
router.get('/city-polygon/:id', getCityPolygon);
router.get('/city-boundary', protect, authorize('super_admin'), fetchCityBoundary);

module.exports = router;
