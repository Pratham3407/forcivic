const Admin = require('../models/Admin');
const { fail } = require('../utils/validation');
const { ROLES } = require('../../shared/constants');
const { scopeFilterQuery } = require('../utils/scope');
const { logAudit } = require('../utils/audit');

// A super_admin's scope is their stateCode; every admin JSON response stays
// inside it. No cross-state admin data is ever observable.
function stateScope(user) {
  return user && user.role === ROLES.SUPER_ADMIN && user.stateCode ? { stateCode: user.stateCode } : null;
}

// @desc    Get all admins (scoped to the caller's state)
// @route   GET /api/v1/admins
// @access  Private (Super Admin)
const getAdmins = async (req, res, next) => {
  try {
    const { role } = req.query;
    let query = {};
    if (role) query.role = role;

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Super admin state scope is not configured');
    }
    Object.assign(query, scope);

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
    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Super admin state scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, stateCode: scope.stateCode }).select('-password');
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }
    res.json(admin);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new admin (scope forced to the caller's state)
// @route   POST /api/v1/admins
// @access  Private (Super Admin)
const createAdmin = async (req, res, next) => {
  try {
    const { name, email, password, role, assignedArea, department, phone, designation, stateCode, cityId, zoneId, zoneIds, wardName } = req.body;

    if (!name || !email || !password) {
      return fail(res, 400, 'MISSING_FIELDS', 'Name, email, and password are required');
    }

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Super admin state scope is not configured');
    }
    let effectiveRole = role === ROLES.CITY_ADMIN || role === ROLES.DISTRICT_ADMIN || role === ROLES.WARD_ADMIN ? role : ROLES.DISTRICT_ADMIN;

    // Generate unique adminId
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const adminId = `ADM-${new Date().getFullYear()}-${randomNum}`;

    const admin = await Admin.create({
      adminId,
      name,
      email,
      password, // Pre-save hook hashes it
      role: effectiveRole,
      assignedArea,
      department,
      phone,
      designation,
      // Scope fields are ALWAYS derived from the caller's state + explicit
      // city/zone assignment — never trusted as free-form text.
      stateCode: scope.stateCode,
      cityId: cityId || null,
      zoneId: zoneId || null,
    });

    if (effectiveRole === ROLES.WARD_ADMIN && zoneIds && Array.isArray(zoneIds) && cityId) {
      try {
        const Ward = require('../models/Ward');
        const newWard = await Ward.create({
          name: wardName || `Ward for ${name}`,
          zoneIds,
          cityId,
          stateCode: scope.stateCode,
          department: department || '',
          isActive: true
        });
        admin.wardId = newWard._id;
        await admin.save();
      } catch (err) {
        console.error('Failed to auto-create Ward for admin:', err);
      }
    }

    const doc = admin.toObject();
    delete doc.password;
    res.status(201).json(doc);

    logAudit({
      req,
      action: 'admin.created',
      entityType: 'Admin',
      entityId: admin._id,
      after: { adminId, name, role: effectiveRole, stateCode: admin.stateCode, cityId: admin.cityId, zoneId: admin.zoneId },
      note: `Admin created by ${req.user.role} within state ${scope.stateCode}`,
    });
  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 400, 'DUPLICATE', 'An admin with this email or ID already exists');
    }
    next(error);
  }
};

// @desc    Update admin (scope immutable from within the same state)
// @route   PATCH /api/v1/admins/:id
// @access  Private (Super Admin)
const updateAdmin = async (req, res, next) => {
  try {
    const { name, email, role, assignedArea, department, phone, designation, cityId, zoneId, zoneIds, isActive, password } = req.body;

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Super admin state scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, stateCode: scope.stateCode });
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    const beforeSnapshot = {
      name: admin.name,
      role: admin.role,
      cityId: admin.cityId,
      zoneId: admin.zoneId,
      isActive: admin.isActive,
    };

    if (name) admin.name = name;
    if (email) admin.email = email;
    // Only city/district roles are assignable — a Super Admin can never mint or
    // self-demote through this endpoint (super_admin is provisioning-only).
    if (role && role !== ROLES.SUPER_ADMIN) admin.role = role;
    if (assignedArea) admin.assignedArea = assignedArea;
    if (department) admin.department = department;
    if (phone) admin.phone = phone;
    if (designation) admin.designation = designation;
    if (cityId !== undefined) admin.cityId = cityId;
    if (zoneId !== undefined) admin.zoneId = zoneId === null || zoneId === '' ? null : zoneId;
    if (typeof isActive === 'boolean') {
      admin.isActive = isActive;
      // Deactivating an account invalidates every outstanding token.
      if (!isActive) admin.tokenVersion = (admin.tokenVersion || 1) + 1;
    }
    if (password) admin.password = password; // pre-save hook re-hashes

    // A role change → scope fields must follow the new role's expectations.
    if (role === ROLES.CITY_ADMIN && !admin.cityId) {
      admin.zoneId = null;
    } else if (role === ROLES.DISTRICT_ADMIN && !admin.zoneId) {
      admin.cityId = null;
    }

    await admin.save();

    const doc = admin.toObject();
    delete doc.password;
    res.json(doc);

    logAudit({
      req,
      action: 'admin.updated',
      entityType: 'Admin',
      entityId: admin._id,
      before: beforeSnapshot,
      after: { name: admin.name, role: admin.role, cityId: admin.cityId, zoneId: admin.zoneId, isActive: admin.isActive },
      note: `Admin profile updated by ${req.user.role}`,
    });
  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 400, 'DUPLICATE', 'An admin with this email already exists');
    }
    next(error);
  }
};

// @desc    Delete admin (deactivating is preferred; hard-delete is scoped)
// @route   DELETE /api/v1/admins/:id
// @access  Private (Super Admin)
const deleteAdmin = async (req, res, next) => {
  try {
    // Prevent self-deletion
    if (String(req.user.id) === req.params.id) {
      return fail(res, 400, 'BAD_REQUEST', 'You cannot delete your own admin account');
    }

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Super admin state scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, stateCode: scope.stateCode });
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    await admin.deleteOne();
    res.json({ message: 'Admin deleted successfully' });

    logAudit({
      req,
      action: 'admin.deleted',
      entityType: 'Admin',
      entityId: admin._id,
      before: { adminId: admin.adminId, name: admin.name, role: admin.role, stateCode: admin.stateCode },
      note: `Admin account hard-deleted by ${req.user.role} (self-deletion is blocked)`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdmins,
  getAdminById,
  createAdmin,
  updateAdmin,
  deleteAdmin,
};