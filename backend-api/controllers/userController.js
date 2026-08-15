const User = require('../models/User');
const { sanitizeUser } = require('./authController');
const { isValidPincode, fail } = require('../utils/validation');
const { INDIAN_STATES, JHARKHAND_DISTRICTS } = require('../../shared/constants');
const { cityBelongsToState } = require('../utils/indiaLocations');

// Fields a citizen may edit themselves. Protected fields (id, contact, role,
// points, verifiedReports) are enforced here on the server, not just hidden in
// the UI.
const EDITABLE_FIELDS = ['name', 'pincode', 'avatarUrl', 'district', 'state', 'city'];

// @desc    Get current user profile (from the authenticated JWT only)
// @route   GET /api/v1/users/me
// @access  Protected (civilian)
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return fail(res, 404, 'NOT_FOUND', 'User profile not found');
    }
    res.json(sanitizeUser(user));
  } catch (error) {
    next(error);
  }
};

// @desc    Update permitted profile fields for the current user
// @route   PATCH /api/v1/users/me
// @access  Protected (civilian)
const updateMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return fail(res, 404, 'NOT_FOUND', 'User profile not found');
    }

    // Reject any attempt to change identity/role/earned fields, even if a
    // malicious client includes them in the body.
    const bodyKeys = Object.keys(req.body || {});
    const protectedAttempts = bodyKeys.filter((k) => !EDITABLE_FIELDS.includes(k));
    if (protectedAttempts.length > 0) {
      return fail(
        res,
        403,
        'FORBIDDEN_FIELD',
        `Cannot edit protected field(s): ${protectedAttempts.join(', ')}`
      );
    }

    const { name, pincode, avatarUrl, district, state, city } = req.body || {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName || cleanName.length > 80) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Name must be 1-80 characters');
      }
      user.name = cleanName;
    }
    if (pincode !== undefined) {
      if (!isValidPincode(pincode)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Enter a valid 6-digit pincode');
      }
      user.pincode = String(pincode);
      // NOTE: pincode never re-derives district — the citizen chooses their
      // district explicitly (signup + here). No automatic assumptions.
    }
    if (district !== undefined) {
      if (!JHARKHAND_DISTRICTS.includes(district)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Unknown district. Choose from the list of Jharkhand districts');
      }
      user.district = district;
    }
    if (state !== undefined) {
      if (!INDIAN_STATES.includes(state)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Unknown state. Choose from the list of Indian states/UTs');
      }
      // A state change must not leave a mismatched city behind. If the user's
      // current city is not in the new state, they must pick one in this
      // request — the client clears the city on state change, so this only
      // fires on API-level abuse.
      const priorCity = city !== undefined ? String(city).trim() : user.city || '';
      if (state !== user.state && priorCity) {
        let belongs;
        try {
          belongs = await cityBelongsToState(state, priorCity);
        } catch {
          return fail(res, 503, 'LOCATIONS_UNAVAILABLE', 'City dataset is not available right now. Please try again shortly.');
        }
        if (!belongs) {
          return fail(res, 422, 'VALIDATION_ERROR', `Choose a city in ${state} — "${priorCity}" does not belong there`);
        }
      }
      user.state = state;
    }
    if (city !== undefined) {
      const cleanCity = String(city).trim();
      if (!cleanCity || cleanCity.length > 100) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Choose a city from the list');
      }
      const effectiveState = state !== undefined ? state : user.state;
      let belongs;
      try {
        belongs = await cityBelongsToState(effectiveState, cleanCity);
      } catch {
        return fail(res, 503, 'LOCATIONS_UNAVAILABLE', 'City dataset is not available right now. Please try again shortly.');
      }
      if (!belongs) {
        return fail(res, 422, 'VALIDATION_ERROR', `"${cleanCity}" is not a city in ${effectiveState}. Choose a city from the list`);
      }
      user.city = cleanCity;
    }
    if (avatarUrl !== undefined) {
      if (typeof avatarUrl !== 'string' || avatarUrl.length > 500) {
        return fail(res, 422, 'VALIDATION_ERROR', 'avatarUrl must be a string (max 500 chars)');
      }
      user.avatarUrl = avatarUrl.trim();
    }

    await user.save();
    res.json(sanitizeUser(user));
  } catch (error) {
    next(error);
  }
};

// @desc    Get district leaderboard
// @route   GET /api/v1/users/leaderboard
// @access  Public
const getLeaderboard = async (req, res, next) => {
  try {
    const { district = 'Ranchi' } = req.query;
    const users = await User.find({ district }).sort({ points: -1 }).limit(10);

    const leaderboard = users.map((u, idx) => ({
      id: String(u._id),
      rank: idx + 1,
      name: u.name,
      points: u.points,
      verified: u.verifiedReports,
      district: u.district,
    }));

    res.json(leaderboard);
  } catch (error) {
    next(error);
  }
};

module.exports = { getMe, updateMe, getLeaderboard };
