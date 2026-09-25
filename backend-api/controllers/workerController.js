const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const Issue = require('../models/Issue');
const { fail } = require('../utils/validation');
const { logAudit } = require('../utils/audit');

// @desc    Get all workers
// @route   GET /api/v1/workers
// @access  Private (Admin)
const getWorkers = async (req, res, next) => {
  try {
    const { department, status, zoneId } = req.query;
    let query = {};
    if (department) query.department = department;
    if (status) query.status = status;

    if (req.user && req.user.role === 'district_admin') {
      query.zoneAdminId = req.user.id;
    } else if (zoneId) {
      query.zoneAdminId = zoneId;
    }

    const workers = await Worker.find(query).select('-password');
    
    // Compute workload dynamically based on assigned issues for each worker
    // A more advanced approach would use an aggregation pipeline, but this is sufficient.
    const workerIds = workers.map(w => String(w._id));
    const activeIssues = await Issue.find({
      'assignedWorker.workerId': { $in: workerIds },
      status: { $in: ['Assigned', 'In Progress'] }
    }).select('assignedWorker.workerId');

    const issueCounts = {};
    activeIssues.forEach(issue => {
      const id = String(issue.assignedWorker.workerId);
      issueCounts[id] = (issueCounts[id] || 0) + 1;
    });

    const enrichedWorkers = workers.map(worker => {
      const doc = worker.toObject();
      const activeIssueCount = issueCounts[String(worker._id)] || 0;
      doc.activeIssuesCount = activeIssueCount;
      // Workload assumption: 5 issues is 100% capacity
      doc.workload = Math.min(Math.round((activeIssueCount / 5) * 100), 100);
      return doc;
    });

    res.json(enrichedWorkers);
  } catch (error) {
    next(error);
  }
};

// @desc    Get worker by ID
// @route   GET /api/v1/workers/:id
// @access  Private (Admin)
const getWorkerById = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id).select('-password');
    if (!worker) {
      return fail(res, 404, 'NOT_FOUND', 'Worker not found');
    }

    if (req.user && req.user.role === 'district_admin' && String(worker.zoneAdminId) !== String(req.user.id)) {
      return fail(res, 403, 'FORBIDDEN', 'Not authorized to access this worker');
    }

    const doc = worker.toObject();
    
    // Fetch assigned active issues
    doc.assignedIssuesData = await Issue.find({
      'assignedWorker.workerId': worker._id,
      status: { $in: ['Assigned', 'In Progress'] }
    }).select('ticketId title category priorityScore status locationName createdAt');

    doc.activeIssuesCount = doc.assignedIssuesData.length;
    doc.workload = Math.min(Math.round((doc.activeIssuesCount / 5) * 100), 100);

    res.json(doc);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new worker
// @route   POST /api/v1/workers
// @access  Private (City Admin)
const createWorker = async (req, res, next) => {
  try {
    const { name, contact, department, address, aadharNumber, password, assignedArea, photoUrl, zoneAdminId: bodyZoneAdminId } = req.body;

    if (!name || !contact || !department || !password) {
      return fail(res, 400, 'MISSING_FIELDS', 'Name, contact, department, and password are required');
    }

    const zoneAdminId = (req.user && req.user.role === 'district_admin') ? req.user.id : bodyZoneAdminId;

    // Denormalize scope from the owning zone admin (Phase 2): a worker's
    // state/city/zone come from their zoneAdmin, so scope queries are index-only.
    let workerScope = { stateCode: '', cityId: null, zoneId: null };
    if (zoneAdminId) {
      const Admin = require('../models/Admin');
      const zoneAdmin = await Admin.findById(zoneAdminId).select('stateCode cityId zoneId').lean();
      if (zoneAdmin) {
        workerScope = {
          stateCode: zoneAdmin.stateCode || '',
          cityId: zoneAdmin.cityId || null,
          zoneId: zoneAdmin.zoneId || null,
        };
      }
    }

    // Generate a unique worker ID (e.g. WRK-2026-1234)
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const workerId = `WRK-${new Date().getFullYear()}-${randomNum}`;

    const worker = await Worker.create({
      workerId,
      name,
      contact,
      department,
      password,
      address,
      aadharNumber,
      assignedArea,
      photoUrl,
      zoneAdminId,
      stateCode: workerScope.stateCode,
      cityId: workerScope.cityId,
      zoneId: workerScope.zoneId,
    });

    const doc = worker.toObject();
    delete doc.password;
    res.status(201).json(doc);

    logAudit({
      req,
      action: 'worker.created',
      entityType: 'Worker',
      entityId: worker._id,
      after: { workerId, department, stateCode: worker.stateCode, cityId: worker.cityId, zoneId: worker.zoneId },
      note: `Worker provisioned by ${req.user.role} (scope inherited from zoneAdmin ${zoneAdminId || 'none'})`,
    });
  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 400, 'DUPLICATE', 'A worker with this ID or contact already exists');
    }
    next(error);
  }
};

// @desc    Update worker
// @route   PATCH /api/v1/workers/:id
// @access  Private (Admin)
const updateWorker = async (req, res, next) => {
  try {
    const { name, contact, department, status, address, aadharNumber, assignedArea, photoUrl } = req.body;

    const worker = await Worker.findById(req.params.id);
    if (!worker) {
      return fail(res, 404, 'NOT_FOUND', 'Worker not found');
    }

    if (req.user && req.user.role === 'district_admin' && String(worker.zoneAdminId) !== String(req.user.id)) {
      return fail(res, 403, 'FORBIDDEN', 'Not authorized to modify this worker');
    }

    const beforeSnapshot = {
      name: worker.name,
      contact: worker.contact,
      department: worker.department,
      status: worker.status,
    };

    if (name) worker.name = name;
    if (contact) worker.contact = contact;
    if (department) worker.department = department;
    if (status) worker.status = status;
    if (address) worker.address = address;
    if (aadharNumber) worker.aadharNumber = aadharNumber;
    if (assignedArea !== undefined) worker.assignedArea = assignedArea;
    if (photoUrl !== undefined) worker.photoUrl = photoUrl;

    await worker.save();
    
    const doc = worker.toObject();
    delete doc.password;
    res.json(doc);

    logAudit({
      req,
      action: 'worker.updated',
      entityType: 'Worker',
      entityId: worker._id,
      before: beforeSnapshot,
      after: { name: worker.name, contact: worker.contact, department: worker.department, status: worker.status },
      note: `Worker profile updated by ${req.user.role}`,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete worker
// @route   DELETE /api/v1/workers/:id
// @access  Private (City Admin)
const deleteWorker = async (req, res, next) => {
  try {
    const worker = await Worker.findById(req.params.id);
    if (!worker) {
      return fail(res, 404, 'NOT_FOUND', 'Worker not found');
    }

    if (req.user && req.user.role === 'district_admin' && String(worker.zoneAdminId) !== String(req.user.id)) {
      return fail(res, 403, 'FORBIDDEN', 'Not authorized to delete this worker');
    }

    await worker.deleteOne();
    res.json({ message: 'Worker removed' });

    logAudit({
      req,
      action: 'worker.deleted',
      entityType: 'Worker',
      entityId: worker._id,
      before: { workerId: worker.workerId, name: worker.name, department: worker.department },
      note: `Worker account removed by ${req.user.role}`,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get worker fleet statistics
// @route   GET /api/v1/workers/stats
// @access  Private (Admin)
const getWorkerStats = async (req, res, next) => {
  try {
    const workers = await Worker.find();
    
    const totalWorkers = workers.length;
    const available = workers.filter(w => w.status === 'active' || w.status === 'AVAILABLE').length; // Map frontend status 'AVAILABLE' or backend 'active'
    const onLeave = workers.filter(w => w.status === 'on_leave' || w.status === 'ON LEAVE').length;
    // 'BUSY' status isn't explicitly in schema ENUM usually, but we can compute it if workload is > 80%, or just use Active minus Available. Let's just return basic counts for now.

    const deptCounts = {};
    workers.forEach(w => {
      deptCounts[w.department] = (deptCounts[w.department] || 0) + 1;
    });

    res.json({
      totalWorkers,
      statusBreakdown: {
        active: available,
        onLeave: onLeave,
      },
      departmentCounts: deptCounts
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWorkers,
  getWorkerById,
  createWorker,
  updateWorker,
  deleteWorker,
  getWorkerStats
};
