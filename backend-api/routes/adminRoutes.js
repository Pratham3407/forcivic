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

// All admin-management routes are provisioning: super_admin (state-level)
// creates/edits/deletes city & zone admins; city_admin manages zone & ward admins in their city.
router.use(protect);
router.use(authorize('super_admin', 'city_admin', 'district_admin', 'ward_admin'));

router.route('/')
  .get(getAdmins)
  .post(createAdmin);

router.route('/:id')
  .get(getAdminById)
  .patch(updateAdmin)
  .delete(deleteAdmin);

module.exports = router;
