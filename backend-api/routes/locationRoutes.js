const express = require('express');
const router = express.Router();
const {
  reverseGeocode,
  forwardGeocode,
  listStates,
  listCities,
  listDbCities,
  getCityPolygon,
  lookupPincodeController,
} = require('../controllers/locationController');

router.get('/search', forwardGeocode);
router.get('/reverse', reverseGeocode);
router.get('/pincode/:code', lookupPincodeController);
router.get('/states', listStates);
router.get('/cities', listCities);
router.get('/db-cities', listDbCities);
router.get('/city-polygon/:id', getCityPolygon);

module.exports = router;
