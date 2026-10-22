const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Admin = require('../models/Admin');

const JWT_SECRET = process.env.JWT_SECRET || 'forcivic_jwt_secret_dev_2026';

// Role -> account collection. Every JWT must resolve to a live account whose
// `isActive` is true and whose `tokenVersion` matches the token's `v` claim —
// otherwise the request is refused. This is what makes role-scope revocations
// and account deactivation (Phase 2 RBAC) actually take effect.
const ACCOUNT_MODELS = {
  civilian: User,
  super_admin: Admin,
  city_admin: Admin,
  district_admin: Admin,
  ward_admin: Admin,
  contractor: Admin,
};

const escalate = (res, status, code, message) => {
  res.status(status);
  const err = new Error(message);
  err.code = code;
  return err;
};

async function loadAccount(role, id) {
  const Model = ACCOUNT_MODELS[role];
  if (!Model || !id) return null;
  return Model.findById(id).lean();
}

const protect = async (req, res, next) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    return next(escalate(res, 401, 'NO_TOKEN', 'Not authorized, no token provided'));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const account = await loadAccount(decoded.role, decoded.id);

    if (!account) {
      return next(escalate(res, 401, 'ACCOUNT_NOT_FOUND', 'Authenticated account no longer exists'));
    }
    if (account.isActive === false) {
      return next(escalate(res, 401, 'ACCOUNT_DISABLED', 'This account has been deactivated. Contact the state admin.'));
    }
    if ((decoded.v ?? 0) !== (account.tokenVersion ?? 1)) {
      return next(escalate(res, 401, 'SESSION_EXPIRED', 'Session is no longer valid. Please log in again.'));
    }

    req.user = {
      id: decoded.id,
      contact: decoded.contact,
      email: decoded.email,
      workerId: decoded.workerId,
      role: decoded.role,
      pincode: decoded.pincode,
      // Scope fields come from the live account (never stale token claims) so a
      // scope reassignment takes effect immediately without waiting for expiry.
      stateCode: account.stateCode || decoded.stateCode || '',
      cityId: account.cityId || null,
      zoneId: account.zoneId || null,
      wardId: account.wardId || null,
      department: account.department || decoded.department || '',
      isActive: account.isActive,
      tokenVersion: account.tokenVersion,
    };

    // Legacy backstop: district admins whose scope is still a raw GeoJSON
    // polygon string in assignedArea (pre-Phase-2 zone seeds).
    if ((decoded.role === 'district_admin' || decoded.role === 'city_admin') && account.assignedArea && String(account.assignedArea).startsWith('{')) {
      try {
        req.user.assignedAreaGeo = JSON.parse(account.assignedArea);
      } catch {
        // ignore malformed polygons; scope falls back to zoneId only
      }
    }

    return next();
  } catch (error) {
    if (error.code) return next(error);
    return next(escalate(res, 401, 'INVALID_TOKEN', 'Not authorized, token failed'));
  }
};

// Attach req.user when a valid Bearer token is present, but never reject.
// Used on public read endpoints (e.g. GET /issues) so hasUpvoted can be derived
// from the authenticated identity when available without forcing login.
const optionalProtect = async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const decoded = jwt.verify(req.headers.authorization.split(' ')[1], JWT_SECRET);
      const account = await loadAccount(decoded.role, decoded.id);
      const tokenIsCurrent =
        account &&
        account.isActive !== false &&
        (decoded.v ?? 0) === (account.tokenVersion ?? 1);
      if (!tokenIsCurrent) return next();

      req.user = {
        id: decoded.id,
        contact: decoded.contact,
        email: decoded.email,
        workerId: decoded.workerId,
        role: decoded.role,
        pincode: account.pincode || decoded.pincode,
        stateCode: account.stateCode || decoded.stateCode || '',
        cityId: account.cityId || null,
        zoneId: account.zoneId || null,
        wardId: account.wardId || null,
        department: account.department || decoded.department || '',
      };

      if (
        (decoded.role === 'district_admin' || decoded.role === 'city_admin') &&
        account.assignedArea &&
        String(account.assignedArea).startsWith('{')
      ) {
        try {
          req.user.assignedAreaGeo = JSON.parse(account.assignedArea);
        } catch {
          // Ignore malformed legacy polygons; the live ID scope remains authoritative.
        }
      }
    } catch (error) {
      // ignore invalid/expired token on optional routes
    }
  }
  next();
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      return next(new Error(`Role '${req.user?.role}' is not authorized to access this route`));
    }
    next();
  };
};

module.exports = { protect, optionalProtect, authorize, loadAccount, JWT_SECRET };