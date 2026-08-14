const express = require('express');
const router = express.Router();
const { getMe, updateMe, getLeaderboard } = require('../controllers/userController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Mobile app = civilian only. Profile routes are protected + role-restricted so
// an admin token can never read or edit a civilian profile.
router.get('/me', protect, authorize('civilian'), getMe);
router.patch('/me', protect, authorize('civilian'), updateMe);
router.get('/leaderboard', getLeaderboard); // public read

module.exports = router;
