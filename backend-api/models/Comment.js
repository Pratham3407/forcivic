const mongoose = require('mongoose');

// Civic comments on an issue thread — the social half of the feed.
// authorName is denormalized on purpose: comments stay readable even if the
// underlying User record is later deleted/renamed, and the mobile app has no
// guaranteed auth round-trip in demo mode. userId is the app's identity string
// (user._id or contact) so attribution is still traceable to the session user.
const CommentSchema = new mongoose.Schema(
  {
    issueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    userId: { type: String },
    authorName: { type: String, required: true, trim: true },
    text: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Comment', CommentSchema);
