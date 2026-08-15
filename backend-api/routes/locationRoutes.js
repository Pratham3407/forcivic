const express = require('express');
const router = express.Router();
const {
  reverseGeocode,
  listStates,
  listCities,
  lookupPincodeController,
} = require('../controllers/locationController');

router.get('/reverse', reverseGeocode);
router.get('/pincode/:code', lookupPincodeController);
router.get('/states', listStates);
router.get('/cities', listCities);

module.exports = router;
