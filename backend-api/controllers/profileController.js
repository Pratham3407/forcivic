const Admin = require('../models/Admin');
const ProfileRequest = require('../models/ProfileRequest');
const { ROLES } = require('../../shared/constants');

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.CITY_ADMIN, ROLES.DISTRICT_ADMIN, ROLES.WARD_ADMIN, ROLES.CONTRACTOR];

// Helper to get the correct model based on role
const getModel = (role) => {
  return Admin;
};

// @desc    Get user profile
// @route   GET /api/v1/profile
// @access  Private
const getProfile = async (req, res, next) => {
  try {
    const Model = getModel(req.user.role);
    const user = await Model.findById(req.user.id).select('-password');
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    // Also fetch any pending profile requests for this user
    const pendingRequest = await ProfileRequest.findOne({ requesterId: req.user.id, status: 'pending' });

    res.json({
      success: true,
      data: user,
      pendingRequest: pendingRequest ? pendingRequest.requestedChanges : null
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile or create a request
// @route   PUT /api/v1/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, contact, address, aadharNumber, designation, stateCode, cityId, avatarUrl } = req.body;

    // Normalize phone/contact depending on if it's admin or worker
    const requestedChanges = {};
    if (name) requestedChanges.name = name;
    if (phone) requestedChanges.phone = phone; // Admin uses phone
    if (contact) requestedChanges.contact = contact; // Worker uses contact
    if (address) requestedChanges.address = address;
    if (aadharNumber) requestedChanges.aadharNumber = aadharNumber;
    if (designation && req.user.role !== 'civilian') requestedChanges.designation = designation;
    if (stateCode) requestedChanges.stateCode = stateCode;
    if (cityId) requestedChanges.cityId = cityId;

    // A profile picture is a personal preference and must not be blocked
    // behind the approval workflow used for official profile fields. Use an
    // own-property check so a user can also clear an existing picture.
    const hasAvatarUpdate = Object.prototype.hasOwnProperty.call(req.body || {}, 'avatarUrl');
    const avatarChanges = hasAvatarUpdate ? { avatarUrl: avatarUrl || '' } : {};

    if (Object.keys(requestedChanges).length === 0 && !hasAvatarUpdate) {
      return res.status(400).json({ success: false, message: 'No valid fields provided for update' });
    }

    // Profile pictures update immediately for every admin role. Official
    // profile fields continue to use the existing approval workflow.
    let updatedUser = null;
    const updatesImmediately =
      req.user.role === ROLES.SUPER_ADMIN || req.user.role === ROLES.CITY_ADMIN;
    if (hasAvatarUpdate && !updatesImmediately) {
      updatedUser = await Admin.findByIdAndUpdate(
        req.user.id,
        { $set: avatarChanges },
        { new: true }
      ).select('-password');
    }

    // Super Admins update all submitted fields immediately (provisioning-tier account).
    if (updatesImmediately) {
      updatedUser = await Admin.findByIdAndUpdate(
        req.user.id,
        { $set: { ...requestedChanges, ...avatarChanges } },
        { new: true }
      ).select('-password');

      return res.json({
        success: true,
        message: 'Profile updated successfully',
        data: updatedUser
      });
    }

    if (Object.keys(requestedChanges).length === 0) {
      return res.json({
        success: true,
        message: 'Profile picture updated successfully',
        data: updatedUser
      });
    }

    // Otherwise (district_admin or worker), create a request
    // Check if there's already a pending request
    const existingRequest = await ProfileRequest.findOne({ requesterId: req.user.id, status: 'pending' });
    if (existingRequest) {
      // Update the existing request
      existingRequest.requestedChanges = { ...existingRequest.requestedChanges, ...requestedChanges };
      await existingRequest.save();
    } else {
      // Create new request
      await ProfileRequest.create({
        requesterId: req.user.id,
        requesterModel: 'Admin',
        requestedChanges
      });
    }

    res.json({
      success: true,
      message: 'Profile update request submitted for approval by City Admin',
      data: updatedUser,
      pendingRequest: existingRequest ? existingRequest.requestedChanges : requestedChanges
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all pending profile requests (scoped to the caller's admin scope)
// @route   GET /api/v1/profile/requests
// @access  Private (super_admin | city_admin)
const getPendingRequests = async (req, res, next) => {
  try {
    const requests = await ProfileRequest.find({ status: 'pending' }).sort('-createdAt').lean();

    // Scope the queue: super_admin sees their state's requests; city_admin sees
    // only their city's (via the requester's denormalized scope). Cross-scope
    // requests are invisible (never counted).
    const inScope = [];
    for (const request of requests) {
      const Model = Admin;
      const account = await Model.findById(request.requesterId)
        .select('stateCode cityId zoneId role _id name email workerId adminId department')
        .lean();
      if (!account) continue;
      const sameState =
        req.user.role === ROLES.SUPER_ADMIN &&
        String(account.stateCode || '') === String(req.user.stateCode || '');
      const sameCity =
        req.user.role === ROLES.CITY_ADMIN &&
        String(account.cityId || '') === String(req.user.cityId || '');
      if (!sameState && !sameCity) continue;
      inScope.push({ ...request, requester: account });
    }

    res.json({
      success: true,
      count: inScope.length,
      data: inScope,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Review (approve/reject) a profile request
// @route   PUT /api/v1/profile/requests/:id
// @access  Private (city_admin)
const reviewRequest = async (req, res, next) => {
  try {
    const { action } = req.body; // 'approve' or 'reject'
    
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid action. Must be approve or reject.' });
    }

    const request = await ProfileRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Request is already ${request.status}` });
    }

    request.status = action === 'approve' ? 'approved' : 'rejected';
    request.reviewedBy = req.user.id;
    await request.save();

    // If approved, apply the changes to the user
    if (action === 'approve') {
      const Model = Admin;
      await Model.findByIdAndUpdate(
        request.requesterId,
        { $set: request.requestedChanges }
      );
    }

    res.json({
      success: true,
      message: `Request ${action}d successfully`,
      data: request
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getPendingRequests,
  reviewRequest
};
