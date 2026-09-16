const Issue = require('../models/Issue');

// @desc    Get dashboard analytics
// @route   GET /api/v1/analytics/dashboard
// @access  Private (Admin)
const getDashboardAnalytics = async (req, res, next) => {
  try {
    // Currently, the frontend calculates its own KPIs based on the issues data it receives.
    // However, to satisfy the `api.getDashboardAnalytics()` call and avoid a 404, we return an empty object.
    // In a future update, we can move heavy aggregations (like total open issues per department) here.
    res.json({
      success: true,
      data: {}
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardAnalytics,
};
