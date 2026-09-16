const Admin = require('../models/Admin');
const { fail } = require('../utils/validation');

// @desc    Get all admins
// @route   GET /api/v1/admins
// @access  Private (Super Admin)
const getAdmins = async (req, res, next) => {
  try {
    const { role } = req.query;
    let query = {};
    if (role) query.role = role;

    const admins = await Admin.find(query).select('-password');
    res.json(admins);
  } catch (error) {
    next(error);
  }
};

// @desc    Get single admin
// @route   GET /api/v1/admins/:id
// @access  Private (Super Admin)
const getAdminById = async (req, res, next) => {
  try {
    const admin = await Admin.findById(req.params.id).select('-password');
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }
    res.json(admin);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new admin
// @route   POST /api/v1/admins
// @access  Private (Super Admin)
const createAdmin = async (req, res, next) => {
  try {
    const { name, email, password, role, assignedArea, department, phone, designation } = req.body;

    if (!name || !email || !password) {
      return fail(res, 400, 'MISSING_FIELDS', 'Name, email, and password are required');
    }

    // Generate unique adminId
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const adminId = `ADM-${new Date().getFullYear()}-${randomNum}`;

    const admin = await Admin.create({
      adminId,
      name,
      email,
      password, // Pre-save hook hashes it
      role: role || 'district_admin',
      assignedArea,
      department,
      phone,
      designation
    });

    const doc = admin.toObject();
    delete doc.password;
    res.status(201).json(doc);
  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 400, 'DUPLICATE', 'An admin with this email or ID already exists');
    }
    next(error);
  }
};

// @desc    Update admin
// @route   PATCH /api/v1/admins/:id
// @access  Private (Super Admin)
const updateAdmin = async (req, res, next) => {
  try {
    const { name, email, role, assignedArea, department, phone, designation } = req.body;

    const admin = await Admin.findById(req.params.id);
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    if (name) admin.name = name;
    if (email) admin.email = email;
    if (role) admin.role = role;
    if (assignedArea) admin.assignedArea = assignedArea;
    if (department) admin.department = department;
    if (phone) admin.phone = phone;
    if (designation) admin.designation = designation;

    await admin.save();

    const doc = admin.toObject();
    delete doc.password;
    res.json(doc);
  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 400, 'DUPLICATE', 'An admin with this email already exists');
    }
    next(error);
  }
};

// @desc    Delete admin
// @route   DELETE /api/v1/admins/:id
// @access  Private (Super Admin)
const deleteAdmin = async (req, res, next) => {
  try {
    // Prevent self-deletion
    if (req.user && req.user._id && String(req.user._id) === req.params.id) {
      return fail(res, 400, 'BAD_REQUEST', 'You cannot delete your own admin account');
    }

    const admin = await Admin.findById(req.params.id);
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    await admin.deleteOne();
    res.json({ message: 'Admin deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdmins,
  getAdminById,
  createAdmin,
  updateAdmin,
  deleteAdmin
};
