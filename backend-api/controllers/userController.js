const User = require('../models/User');

// @desc    Get current user profile
// @route   GET /api/v1/users/me
// @access  Protected
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      res.status(404);
      throw new Error('User profile not found');
    }
    res.json(user);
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

module.exports = { getMe, getLeaderboard };
