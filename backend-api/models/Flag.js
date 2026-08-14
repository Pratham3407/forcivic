const mongoose = require('mongoose');

// Moderation flag on an issue. One flag per (issue, user) — the unique compound
// index is what makes the "already flagged" guard a hard guarantee instead of a
// race-y find-then-create (duplicate flags from the same citizen are prevented
// at the database level).
const FlagSchema = new mongoose.Schema(
  {
    issueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    userId: { type: String, required: true },
    reason: { type: String, required: true },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

FlagSchema.index({ issueId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('Flag', FlagSchema);
