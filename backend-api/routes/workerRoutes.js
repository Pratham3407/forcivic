const express = require('express');
const router = express.Router();
const {
  getWorkers,
  getWorkerById,
  createWorker,
  updateWorker,
  deleteWorker,
  getWorkerStats
} = require('../controllers/workerController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Workers stats needs to be before /:id so it doesn't get parsed as an ID
router.get('/stats', protect, authorize('district_admin', 'city_admin', 'super_admin'), getWorkerStats);

router.route('/')
  .get(protect, authorize('district_admin', 'city_admin', 'super_admin'), getWorkers)
  .post(protect, authorize('city_admin', 'super_admin'), createWorker);

router.route('/:id')
  .get(protect, authorize('district_admin', 'city_admin', 'super_admin'), getWorkerById)
  .patch(protect, authorize('district_admin', 'city_admin', 'super_admin'), updateWorker)
  .delete(protect, authorize('city_admin', 'super_admin'), deleteWorker);

module.exports = router;
