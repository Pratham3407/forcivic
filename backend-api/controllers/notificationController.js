const Notification = require('../models/Notification');
const { fail } = require('../utils/validation');

// @desc    List the current user's notifications (newest first)
// @route   GET /api/v1/notifications?unreadOnly=1
// @access  Protected (civilian)
const getNotifications = async (req, res, next) => {
  try {
    const { unreadOnly } = req.query;
    const query = { userId: req.user.id };
    if (unreadOnly) query.read = false;
    const notifications = await Notification.find(query).sort({ createdAt: -1 }).limit(50);
    res.json(notifications);
  } catch (error) {
    next(error);
  }
};

// @desc    Mark one notification as read (owner only)
// @route   PATCH /api/v1/notifications/:id/read
// @access  Protected (civilian)
const markNotificationRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { read: true },
      { new: true }
    );
    if (!notification) {
      return fail(res, 404, 'NOT_FOUND', 'Notification not found');
    }
    res.json(notification);
  } catch (error) {
    next(error);
  }
};

// @desc    Mark all of the current user's notifications as read
// @route   PATCH /api/v1/notifications/read-all
// @access  Protected (civilian)
const markAllRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
    res.json({ updated: result.modifiedCount });
  } catch (error) {
    next(error);
  }
};

module.exports = { getNotifications, markNotificationRead, markAllRead };
