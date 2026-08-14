const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { getNotifications, markNotificationRead, markAllRead } = require('../controllers/notificationController');

// All notification routes are user-scoped — identity comes from the JWT only.
router.get('/', protect, authorize('civilian'), getNotifications);
router.patch('/read-all', protect, authorize('civilian'), markAllRead);
router.patch('/:id/read', protect, authorize('civilian'), markNotificationRead);

module.exports = router;
