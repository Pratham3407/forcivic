const Flag = require('../models/Flag');
const Issue = require('../models/Issue');
const { buildIssueIdQuery } = require('./issueController');
const { fail } = require('../utils/validation');
const { FLAG_REASONS } = require('../../shared/constants');

const MAX_FLAG_NOTE_LENGTH = 500;

// @desc    Flag an issue for moderation (one flag per issue+user)
// @route   POST /api/v1/issues/:id/flag
// @access  Protected (civilian)
const flagIssue = async (req, res, next) => {
  try {
    const { reason, note = '' } = req.body || {};

    if (!reason || !FLAG_REASONS.includes(reason)) {
      return fail(res, 400, 'INVALID_REASON', `Invalid flag reason. Must be one of: ${FLAG_REASONS.join(', ')}`);
    }

    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      return fail(res, 400, 'INVALID_ISSUE_ID', 'Invalid issue ID provided');
    }
    const issue = await Issue.findOne(query);
    if (!issue) {
      return fail(res, 404, 'NOT_FOUND', 'Issue not found');
    }

    // Flag ownership is the authenticated JWT — never a client-supplied userId.
    const identity = String(req.user.id);
    const existing = await Flag.findOne({ issueId: issue._id, userId: identity });
    if (existing) {
      return fail(res, 409, 'DUPLICATE_FLAG', 'You have already flagged this issue');
    }

    const flag = await Flag.create({
      issueId: issue._id,
      userId: identity,
      reason,
      note: String(note || '').trim().slice(0, MAX_FLAG_NOTE_LENGTH),
    });

    // Flagging flips the issue into the moderation 'Flagged' status (visible to
    // every client via StatusBadge) and increments flagCount so the flagged
    // indicator survives an admin re-assignment. Lifecycle statuses come from
    // the admin's PATCH /:id/status; flagging is the ONLY gateway to Flagged.
    const oldStatus = issue.status;
    const flaggedIssue = await Issue.findOneAndUpdate(
      { _id: issue._id },
      {
        $set: { status: 'Flagged' },
        $inc: { flagCount: 1 },
        $push: {
          timeline: {
            status: 'Flagged',
            time: new Date().toLocaleString(),
            note: `Flagged for moderation (${reason}).`,
          },
          auditTrail: {
            action: 'issue_flagged',
            actor: req.user.name || req.user.email || 'Civilian',
            actorRole: 'civilian',
            timestamp: new Date(),
            note: `Flagged as ${reason}`,
            oldValue: oldStatus,
            newValue: 'Flagged',
          },
        },
      },
      { new: true }
    ).lean();

    res.status(201).json({
      message: 'Issue flagged for review',
      flag,
      issue: { id: flaggedIssue._id, status: flaggedIssue.status, flagCount: flaggedIssue.flagCount },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { flagIssue, FLAG_REASONS };
