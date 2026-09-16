const Admin = require('../models/Admin');
const Worker = require('../models/Worker');
const ProfileRequest = require('../models/ProfileRequest');

// Helper to get the correct model based on role
const getModel = (role) => {
  return (role === 'district_admin' || role === 'city_admin') ? Admin : Worker;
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
    const { name, phone, contact, address, aadharNumber, designation } = req.body;
    
    // Normalize phone/contact depending on if it's admin or worker
    const requestedChanges = {};
    if (name) requestedChanges.name = name;
    if (phone) requestedChanges.phone = phone; // Admin uses phone
    if (contact) requestedChanges.contact = contact; // Worker uses contact
    if (address) requestedChanges.address = address;
    if (aadharNumber) requestedChanges.aadharNumber = aadharNumber;
    if (designation && req.user.role !== 'civilian') requestedChanges.designation = designation;

    if (Object.keys(requestedChanges).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid fields provided for update' });
    }

    // If city_admin (Super Admin), update immediately
    if (req.user.role === 'city_admin') {
      const updatedUser = await Admin.findByIdAndUpdate(
        req.user.id,
        { $set: requestedChanges },
        { new: true }
      ).select('-password');
      
      return res.json({
        success: true,
        message: 'Profile updated successfully',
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
        requesterModel: (req.user.role === 'district_admin' || req.user.role === 'city_admin') ? 'Admin' : 'Worker',
        requestedChanges
      });
    }

    res.json({
      success: true,
      message: 'Profile update request submitted for approval by City Admin',
      pendingRequest: existingRequest ? existingRequest.requestedChanges : requestedChanges
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all pending profile requests (Super Admin only)
// @route   GET /api/v1/profile/requests
// @access  Private (city_admin)
const getPendingRequests = async (req, res, next) => {
  try {
    const requests = await ProfileRequest.find({ status: 'pending' })
      .populate('requesterId', 'name email workerId adminId role department') // populate basic info
      .sort('-createdAt');
      
    res.json({
      success: true,
      count: requests.length,
      data: requests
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
      const Model = request.requesterModel === 'Admin' ? Admin : Worker;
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
