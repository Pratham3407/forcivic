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

// All admin-management routes are provisioning-only: super_admin (state-level)
// creates/edits/deletes state & city & zone admins below them.
router.use(protect);
router.use(authorize('super_admin'));

router.route('/')
  .get(getAdmins)
  .post(createAdmin);

router.route('/:id')
  .get(getAdminById)
  .patch(updateAdmin)
  .delete(deleteAdmin);

module.exports = router;
