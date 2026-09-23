const mongoose = require('mongoose');

// Per-user in-app notification. Notifications are ALWAYS scoped to a single
// authenticated user (userId) — a user can only ever read their own. FCM push
// is out of scope (no Firebase config); this list is the in-app surface.
const NotificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    issueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true },
    type: {
      type: String,
      enum: [
        'status_update',
        'acknowledged',
        'duplicate_merge',
        'worker_assigned',
        'resolution_submitted',
        'resolution_approved',
        'resolution_reopened',
      ],
      default: 'status_update',
    },
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
    // Denormalized so the list view renders without a lookup per row.
    issueTicketId: { type: String, default: '' },
    issueTitle: { type: String, default: '' },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, read: 1 });
NotificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', NotificationSchema);
