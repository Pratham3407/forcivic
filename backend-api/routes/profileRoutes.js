const express = require('express');
const router = express.Router();
const { getProfile, updateProfile, getPendingRequests, reviewRequest } = require('../controllers/profileController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
  .get(protect, getProfile)
  .put(protect, updateProfile);

router.route('/requests')
  .get(protect, authorize('super_admin', 'city_admin'), getPendingRequests);

router.route('/requests/:id')
  .put(protect, authorize('super_admin', 'city_admin'), reviewRequest);

module.exports = router;
