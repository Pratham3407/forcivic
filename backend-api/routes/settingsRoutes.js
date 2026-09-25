const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { getSettings, updateSettings } = require('../controllers/settingsController');

// Any authenticated admin may read the effective escalation config. Only the
// super_admin (state-level) may persist runtime overrides to `escalation.defaults`.
router.get('/', protect, authorize('super_admin', 'city_admin', 'district_admin'), getSettings);
router.put('/', protect, authorize('super_admin'), updateSettings);

module.exports = router;