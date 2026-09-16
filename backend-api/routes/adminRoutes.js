const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  getAdmins,
  getAdminById,
  createAdmin,
  updateAdmin,
  deleteAdmin
} = require('../controllers/adminController');

// All admin routes should only be accessible by the super admin (city_admin)
router.use(protect);
router.use(authorize('city_admin'));

router.route('/')
  .get(getAdmins)
  .post(createAdmin);

router.route('/:id')
  .get(getAdminById)
  .patch(updateAdmin)
  .delete(deleteAdmin);

module.exports = router;
