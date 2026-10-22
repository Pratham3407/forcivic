const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const { fail } = require('../utils/validation');
const { ROLES } = require('../../shared/constants');
const { scopeFilterQuery } = require('../utils/scope');
const { logAudit } = require('../utils/audit');
const Ward = require('../models/Ward');
const Zone = require('../models/Zone');

function parseBoundary(value) {
  let feature;
  try {
    feature = typeof value === 'string' ? JSON.parse(value) : value;
  } catch {
    return null;
  }
  const geometry = feature && feature.geometry ? feature.geometry : feature;
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) return null;
  const rings = geometry.type === 'Polygon'
    ? geometry.coordinates
    : geometry.coordinates.flat();
  if (!Array.isArray(rings) || rings.length === 0 || rings.some((ring) => !Array.isArray(ring) || ring.length < 4)) {
    return null;
  }
  return geometry;
}

function boundaryCenter(geometry) {
  const coordinates = geometry.type === 'Polygon'
    ? geometry.coordinates[0]
    : geometry.coordinates[0][0];
  if (!Array.isArray(coordinates) || coordinates.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const coordinate of coordinates) {
    const [lng, lat] = coordinate;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    minX = Math.min(minX, lng);
    minY = Math.min(minY, lat);
    maxX = Math.max(maxX, lng);
    maxY = Math.max(maxY, lat);
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

// Scope covers stateCode for super_admin and city_admin.
// Aliases for Gujarat ('GJ' and 'GUJARAT') are handled to ensure cross-compatibility.
function stateScope(user) {
  if (!user || !user.stateCode) return null;
  if (user.role === ROLES.SUPER_ADMIN || user.role === ROLES.CITY_ADMIN || user.role === ROLES.DISTRICT_ADMIN || user.role === ROLES.WARD_ADMIN) {
    const raw = String(user.stateCode).trim().toUpperCase();
    const codes = [user.stateCode];
    if (raw === 'GJ') {
      codes.push('GUJARAT', 'Gujarat');
    } else if (raw === 'GUJARAT') {
      codes.push('GJ');
    }
    return { stateCode: { $in: codes } };
  }
  return null;
}

// @desc    Get all admins (scoped to the caller's state/city)
// @route   GET /api/v1/admins
// @access  Private (Super Admin, City Admin)
const getAdmins = async (req, res, next) => {
  try {
    const { role, cityId, includeArea, includeUnassignedZones } = req.query;
    let query = {};
    if (role) query.role = role;

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Admin scope is not configured');
    }
    Object.assign(query, scope);
    if (cityId) {
      if (!mongoose.Types.ObjectId.isValid(cityId)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'cityId must be a valid city identifier');
      }
      query.cityId = cityId;
    }

    // If city_admin, sub-admins (district_admin / ward_admin) are scoped to their city
    if (req.user.role === ROLES.CITY_ADMIN && req.user.cityId) {
      if (role === ROLES.DISTRICT_ADMIN || role === ROLES.WARD_ADMIN) {
        query.cityId = req.user.cityId;
      }
    } else if (req.user.role === ROLES.DISTRICT_ADMIN && req.user.zoneId) {
      query.zoneId = req.user.zoneId;
    } else if (req.user.role === ROLES.WARD_ADMIN && req.user.wardId) {
      if (role === ROLES.CONTRACTOR) {
        const ward = await Ward.findById(req.user.wardId).select('zoneIds department').lean();
        if (!ward || !req.user.department || ward.department !== req.user.department) {
          return res.json([]);
        }
        query.department = req.user.department;
        query.isActive = true;
        query.$or = [
          { zoneIds: { $in: ward.zoneIds || [] } },
          { zoneId: { $in: ward.zoneIds || [] } },
        ];
      } else {
        query.wardId = req.user.wardId;
      }
    }

    const includeGeometry = includeArea === 'true';
    const admins = await Admin.find(query).select('-password').lean();
    admins.forEach((admin) => {
      admin.hasBoundary = Boolean(admin.assignedArea);
      if (!includeGeometry) delete admin.assignedArea;
    });
    if (role === ROLES.DISTRICT_ADMIN) {
      const zoneIds = admins.map((admin) => admin.zoneId).filter(Boolean);
      const zones = await Zone.find({ _id: { $in: zoneIds } })
        .select('_id cityId isActive')
        .lean();
      const zoneById = new Map(zones.map((zone) => [String(zone._id), zone]));
      admins.forEach((admin) => {
        const zone = admin.zoneId ? zoneById.get(String(admin.zoneId)) : null;
        admin.zoneStatus = !zone
          ? 'missing'
          : zone.isActive === false
            ? 'inactive'
            : String(zone.cityId) !== String(admin.cityId)
              ? 'mismatched_city'
              : 'active';
      });
      if (includeUnassignedZones === 'true') {
        const zoneQuery = { ...scope, isActive: true };
        if (query.cityId) zoneQuery.cityId = query.cityId;
        const zones = await Zone.find(zoneQuery).select('_id name cityId stateCode boundary').lean();
        const assignedZoneIds = new Set(
              admins.filter((admin) => admin.zoneId).map((admin) => String(admin.zoneId))
        );
        zones.forEach((zone) => {
              if (assignedZoneIds.has(String(zone._id))) return;
              admins.push({
                _id: `unassigned-zone-${zone._id}`,
                adminId: null,
                name: null,
                email: null,
                role: ROLES.DISTRICT_ADMIN,
                stateCode: zone.stateCode,
                cityId: zone.cityId,
                zoneId: zone._id,
                zoneName: zone.name,
                zoneStatus: 'unassigned',
                hasBoundary: Boolean(zone.boundary),
                boundary: includeArea === 'true' ? zone.boundary : undefined,
              });
        });
      }
    }
    res.json(admins);
  } catch (error) {
    next(error);
  }
};

// @desc    Get single admin
// @route   GET /api/v1/admins/:id
// @access  Private (Super Admin, City Admin)
const getAdminById = async (req, res, next) => {
  try {
    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Admin scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, ...scope }).select('-password');
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }
    res.json(admin);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new admin (scope forced to caller's state/city)
// @route   POST /api/v1/admins
// @access  Private (Super Admin, City Admin)
const createAdmin = async (req, res, next) => {
  try {
    const {
      adminId: reqAdminId, name, email, password, role, assignedArea, department, phone,
      designation, stateCode, cityId, zoneId, zoneIds, wardName, avatarUrl, photoUrl,
      boundaryStatus, boundarySource, boundarySourceUrl,
    } = req.body;
    if (!name || !email || !password) {
      return fail(res, 400, 'MISSING_FIELDS', 'Name, email, and password are required');
    }

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Admin scope is not configured');
    }
    let effectiveRole = [ROLES.CITY_ADMIN, ROLES.DISTRICT_ADMIN, ROLES.WARD_ADMIN, ROLES.CONTRACTOR].includes(role) ? role : ROLES.DISTRICT_ADMIN;

    if (req.user.role === ROLES.DISTRICT_ADMIN) {
      if (effectiveRole !== ROLES.CONTRACTOR) {
        return fail(res, 403, 'FORBIDDEN', 'Zone admins can only create contractors');
      }
    } else if (req.user.role === ROLES.CITY_ADMIN) {
      if (effectiveRole === ROLES.SUPER_ADMIN || effectiveRole === ROLES.CITY_ADMIN) {
        return fail(res, 403, 'FORBIDDEN', 'City admins can only create zone/ward admins or contractors');
      }
    }

    let adminId = reqAdminId;
    if (!adminId) {
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      adminId = `ADM-${new Date().getFullYear()}-${randomNum}`;
    }

    let resolvedCityId = (req.user.role === ROLES.CITY_ADMIN || req.user.role === ROLES.DISTRICT_ADMIN) ? req.user.cityId : (cityId || null);
    let autoGeneratedCity = null;

    if (effectiveRole === ROLES.CITY_ADMIN && cityId && !mongoose.Types.ObjectId.isValid(cityId)) {
      const City = require('../models/City');
      let city = await City.findOne({ name: cityId, stateCode: req.user.stateCode });
      const geometry = assignedArea ? parseBoundary(assignedArea) : null;
      if (assignedArea && !geometry) {
        return fail(res, 422, 'VALIDATION_ERROR', 'assignedArea must contain a valid Polygon or MultiPolygon');
      }
      if (!city) {
        city = await City.create({
          name: cityId,
          stateCode: req.user.stateCode,
          boundary: geometry,
          boundaryStatus: boundaryStatus === 'approximate' ? 'approximate' : geometry ? 'validated' : 'missing',
          boundarySource: boundarySource || (geometry ? 'admin_upload' : ''),
          boundarySourceUrl: boundarySourceUrl || '',
          isActive: true
        });
        autoGeneratedCity = city;
      } else if (geometry) {
        // A repeated city name is an update to the existing GIS record, not a
        // reason to silently retain its old boundary.
        city.boundary = geometry;
        city.boundaryStatus = boundaryStatus === 'approximate' ? 'approximate' : 'validated';
        city.boundarySource = boundarySource || city.boundarySource || 'admin_upload';
        city.boundarySourceUrl = boundarySourceUrl || city.boundarySourceUrl || '';
        city.isActive = true;
        await city.save();
        autoGeneratedCity = city;
      }
      resolvedCityId = city._id;
    }

    let zoneGeometry = null;
    let existingZone = null;
    if (effectiveRole === ROLES.DISTRICT_ADMIN) {
      if (!resolvedCityId) {
        return fail(res, 422, 'VALIDATION_ERROR', 'A city is required');
      }
      if (zoneId) {
        if (!mongoose.Types.ObjectId.isValid(zoneId)) {
          return fail(res, 400, 'INVALID_ZONE', 'zoneId must be a valid zone identifier');
        }
        existingZone = await Zone.findOne({ _id: zoneId, cityId: resolvedCityId, isActive: true });
        if (!existingZone) {
          return fail(res, 422, 'ZONE_OUTSIDE_CITY', 'The selected Zone does not belong to this city or is inactive');
        }
        const assignedAdmin = await Admin.findOne({
          role: ROLES.DISTRICT_ADMIN,
          zoneId: existingZone._id,
          isActive: true,
        }).select('_id').lean();
        if (assignedAdmin) {
          return fail(res, 409, 'ZONE_ALREADY_ASSIGNED', 'This Zone already has an active Zone Admin');
        }
      } else if (!assignedArea) {
        return fail(res, 422, 'VALIDATION_ERROR', 'A geographic zone boundary is required');
      } else {
        zoneGeometry = parseBoundary(assignedArea);
        if (!zoneGeometry || !boundaryCenter(zoneGeometry)) {
          return fail(res, 422, 'VALIDATION_ERROR', 'assignedArea must contain a valid Polygon or MultiPolygon');
        }
      }
    }

    if (effectiveRole === ROLES.CONTRACTOR) {
      const contractorZoneIds = req.user.role === ROLES.DISTRICT_ADMIN ? [req.user.zoneId] : (zoneIds || (zoneId ? [zoneId] : []));
      if (contractorZoneIds.length === 0 || !department) {
        return fail(res, 400, 'MISSING_FIELDS', 'zoneIds and department are required for contractors');
      }
      const Ward = require('../models/Ward');
      // If we need to check Ward conflicts, we could do it here, but typically contractors 
      // can span multiple zones without blocking wards directly unless rules strictly prevent it.
      // We skip strict ward checking here to allow multi-zone contractors.
    } else if (effectiveRole === ROLES.WARD_ADMIN) {
      if (!zoneIds || !Array.isArray(zoneIds) || zoneIds.length === 0 || !department) {
        return fail(res, 400, 'MISSING_FIELDS', 'zoneIds and department are required for ward admins');
      }
      const existingContractor = await Admin.findOne({ role: ROLES.CONTRACTOR, department, zoneId: { $in: zoneIds }, isActive: true });
      if (existingContractor) {
        return fail(res, 409, 'CONFLICT', 'A Contractor is already assigned to this department in one of the selected zones.');
      }
    }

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
      stateCode: req.user.stateCode,
      cityId: resolvedCityId,
      zoneId: effectiveRole === ROLES.CONTRACTOR
        ? (req.user.role === ROLES.DISTRICT_ADMIN ? req.user.zoneId : (zoneIds && zoneIds.length > 0 ? zoneIds[0] : zoneId))
        : (existingZone ? existingZone._id : (zoneId || null)),
      zoneIds: effectiveRole === ROLES.CONTRACTOR ? (req.user.role === ROLES.DISTRICT_ADMIN ? [req.user.zoneId] : (zoneIds || (zoneId ? [zoneId] : []))) : (zoneIds || []),
      avatarUrl: avatarUrl || photoUrl,
    });

    if (effectiveRole === ROLES.WARD_ADMIN && zoneIds && Array.isArray(zoneIds) && cityId) {
      try {
        const Ward = require('../models/Ward');
        const newWard = await Ward.create({
          name: wardName || `Ward for ${name}`,
          zoneIds,
          cityId,
          stateCode: req.user.stateCode,
          department: department || '',
          isActive: true
        });
        admin.wardId = newWard._id;
        await admin.save();
      } catch (err) {
        console.error('Failed to auto-create Ward for admin:', err);
      }
    } else if (effectiveRole === ROLES.DISTRICT_ADMIN && zoneGeometry && resolvedCityId) {
      try {
        const Zone = require('../models/Zone');
        const newZone = await Zone.create({
          name: `Zone for ${name}`,
          cityId: resolvedCityId,
          stateCode: req.user.stateCode,
          boundary: zoneGeometry,
          center: boundaryCenter(zoneGeometry),
          isActive: true
        });
        
        admin.zoneId = newZone._id;
        await admin.save();
      } catch (err) {
        await Admin.deleteOne({ _id: admin._id });
        throw new Error(`Zone provisioning failed: ${err.message}`);
      }
    } else if (effectiveRole === ROLES.CITY_ADMIN && autoGeneratedCity && autoGeneratedCity.boundary) {
      try {
        const Zone = require('../models/Zone');
        const geometry = autoGeneratedCity.boundary;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const coords = geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates[0][0];
        coords.forEach(([lng, lat]) => {
          if (lng < minX) minX = lng;
          if (lng > maxX) maxX = lng;
          if (lat < minY) minY = lat;
          if (lat > maxY) maxY = lat;
        });
        const center = [(minX + maxX) / 2, (minY + maxY) / 2];

        const defaultZoneName = `${autoGeneratedCity.name} Default Zone`;
        const existingDefaultZone = await Zone.findOne({
          cityId: autoGeneratedCity._id,
          name: defaultZoneName,
        });
        if (existingDefaultZone) {
          existingDefaultZone.boundary = geometry;
          existingDefaultZone.center = center;
          existingDefaultZone.stateCode = req.user.stateCode;
          existingDefaultZone.isActive = true;
          await existingDefaultZone.save();
        } else {
          await Zone.create({
            name: defaultZoneName,
            cityId: autoGeneratedCity._id,
            stateCode: req.user.stateCode,
            boundary: geometry,
            center,
            isActive: true
          });
        }
      } catch (err) {
        console.error('Failed to auto-create Default Zone for City:', err);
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

// @desc    Update admin (state is strictly immutable once created)
// @route   PATCH /api/v1/admins/:id
// @access  Private (Super Admin, City Admin)
const updateAdmin = async (req, res, next) => {
  try {
    const { name, email, role, assignedArea, department, phone, designation, cityId, zoneId, zoneIds, isActive, password, avatarUrl, photoUrl } = req.body;

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Admin scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, ...scope });
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    // RBAC: City admin can only modify sub-admins (district_admin / ward_admin) in their city
    if (req.user.role === ROLES.CITY_ADMIN) {
      if (admin.role === ROLES.SUPER_ADMIN || admin.role === ROLES.CITY_ADMIN) {
        return fail(res, 403, 'FORBIDDEN', 'City admin cannot modify super admin or city admin accounts');
      }
      if (req.user.cityId && admin.cityId && String(admin.cityId) !== String(req.user.cityId)) {
        return fail(res, 403, 'FORBIDDEN', 'City admin cannot modify admins from another city');
      }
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
    if (assignedArea) {
      const geometry = parseBoundary(assignedArea);
      if (!geometry || !boundaryCenter(geometry)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'assignedArea must contain a valid Polygon or MultiPolygon');
      }
      admin.assignedArea = assignedArea;
      
      if (admin.role === ROLES.CITY_ADMIN && admin.cityId) {
        const City = require('../models/City');
        await City.updateOne({ _id: admin.cityId }, { $set: { boundary: geometry, isActive: true } });
      } else if (admin.role === ROLES.DISTRICT_ADMIN && admin.cityId) {
        const Zone = require('../models/Zone');
        if (admin.zoneId) {
          const updatedZone = await Zone.findOneAndUpdate(
            { _id: admin.zoneId, cityId: admin.cityId },
            {
              $set: {
                boundary: geometry,
                center: boundaryCenter(geometry),
                stateCode: admin.stateCode,
                isActive: true,
              },
            },
            { new: true }
          );
          if (!updatedZone) {
            return fail(res, 422, 'SCOPE_ERROR', 'Zone Admin is linked to a missing or mismatched zone');
          }
        } else {
          const newZone = await Zone.create({
            name: `Zone for ${admin.name}`,
            cityId: admin.cityId,
            stateCode: admin.stateCode,
            boundary: geometry,
            center: boundaryCenter(geometry),
            isActive: true,
          });
          admin.zoneId = newZone._id;
        }
      }
    }
    if (department) admin.department = department;
    if (phone) admin.phone = phone;
    if (designation) admin.designation = designation;
    if (cityId !== undefined && req.user.role !== ROLES.CITY_ADMIN) {
      if (cityId && !require('mongoose').Types.ObjectId.isValid(cityId)) {
        const City = require('../models/City');
        let city = await City.findOne({ name: cityId, stateCode: req.user.stateCode });
        if (!city) {
          city = new City({
            name: cityId,
            stateCode: req.user.stateCode,
            geometry: { type: 'Point', coordinates: [72.0, 22.0] } // Default fallback
          });
          await city.save();
        }
        admin.cityId = city._id;
      } else {
        admin.cityId = cityId;
      }
    }
    if (zoneId !== undefined) admin.zoneId = zoneId === null || zoneId === '' ? null : zoneId;
    if (typeof isActive === 'boolean') {
      admin.isActive = isActive;
      // Deactivating an account invalidates every outstanding token.
      if (!isActive) admin.tokenVersion = (admin.tokenVersion || 1) + 1;
    }
    if (password) admin.password = password; // pre-save hook re-hashes
    if (avatarUrl || photoUrl) admin.avatarUrl = avatarUrl || photoUrl;

    // Note: stateCode is NEVER updated once created (state immutability rule)

    if (role === ROLES.CITY_ADMIN && !admin.cityId) {
      admin.zoneId = null;
    } else if (role === ROLES.DISTRICT_ADMIN && !admin.zoneId) {
      admin.cityId = null;
    }

    if ((admin.role === ROLES.CONTRACTOR || admin.role === ROLES.WARD_ADMIN) && admin.isActive) {
      const Ward = require('../models/Ward');
      if (admin.role === ROLES.CONTRACTOR) {
        if (!admin.zoneId || !admin.department) {
           return fail(res, 400, 'MISSING_FIELDS', 'zoneId and department are required for contractors');
        }
        const existingWard = await Ward.findOne({ department: admin.department, zoneIds: admin.zoneId, isActive: true });
        if (existingWard) {
          return fail(res, 409, 'CONFLICT', 'A Ward Admin is already assigned to this department for this zone.');
        }
      } else if (admin.role === ROLES.WARD_ADMIN) {
        if (!admin.department) {
           return fail(res, 400, 'MISSING_FIELDS', 'department is required for ward admins');
        }
        const wardDoc = await Ward.findById(admin.wardId);
        if (wardDoc && wardDoc.zoneIds && wardDoc.zoneIds.length > 0) {
           const existingContractor = await Admin.findOne({ role: ROLES.CONTRACTOR, department: admin.department, zoneId: { $in: wardDoc.zoneIds }, isActive: true, _id: { $ne: admin._id } });
           if (existingContractor) {
             return fail(res, 409, 'CONFLICT', 'A Contractor is already assigned to this department in one of the selected zones.');
           }
        }
      }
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
// @access  Private (Super Admin, City Admin)
const deleteAdmin = async (req, res, next) => {
  try {
    // Prevent self-deletion
    if (String(req.user.id) === req.params.id) {
      return fail(res, 400, 'BAD_REQUEST', 'You cannot delete your own admin account');
    }

    const scope = stateScope(req.user);
    if (scope === null) {
      return fail(res, 403, 'FORBIDDEN', 'Admin scope is not configured');
    }

    const admin = await Admin.findOne({ _id: req.params.id, ...scope });
    if (!admin) {
      return fail(res, 404, 'NOT_FOUND', 'Admin not found');
    }

    if (req.user.role === ROLES.CITY_ADMIN) {
      if (admin.role === ROLES.SUPER_ADMIN || admin.role === ROLES.CITY_ADMIN) {
        return fail(res, 403, 'FORBIDDEN', 'City admin cannot delete super admin or city admin accounts');
      }
      if (req.user.cityId && admin.cityId && String(admin.cityId) !== String(req.user.cityId)) {
        return fail(res, 403, 'FORBIDDEN', 'City admin cannot delete admins from another city');
      }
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