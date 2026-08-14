const Comment = require('../models/Comment');
const Issue = require('../models/Issue');
const User = require('../models/User');
const { buildIssueIdQuery } = require('./issueController');
const { fail } = require('../utils/validation');

const MAX_COMMENT_LENGTH = 500;

// Resolve an Issue by ticketId or _id (same lookup rules as issueController),
// so clients can reference issues by either key consistently.
async function resolveIssue(paramId, res) {
  const query = buildIssueIdQuery(paramId);
  if (!query) {
    return fail(res, 400, 'INVALID_ISSUE_ID', 'Invalid issue ID provided');
  }
  const issue = await Issue.findOne(query);
  if (!issue) {
    return fail(res, 404, 'NOT_FOUND', 'Issue not found');
  }
  return issue;
}

// @desc    List comments for an issue (newest first)
// @route   GET /api/v1/issues/:id/comments
// @access  Public
const getComments = async (req, res, next) => {
  try {
    const issue = await resolveIssue(req.params.id, res);
    const comments = await Comment.find({ issueId: issue._id }).sort({ createdAt: -1 });
    res.json(comments);
  } catch (error) {
    next(error);
  }
};

// @desc    Add a comment to an issue thread (author identity from the JWT)
// @route   POST /api/v1/issues/:id/comments
// @access  Protected (civilian)
const addComment = async (req, res, next) => {
  try {
    const { text } = req.body || {};

    const trimmed = text ? String(text).trim() : '';
    if (!trimmed) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Comment text is required');
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      return fail(res, 400, 'VALIDATION_ERROR', `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer`);
    }

    // Authoritative identity: the authenticated user's id + name. A client can
    // never choose who a comment is attributed to.
    const user = await User.findById(req.user.id);
    if (!user) {
      return fail(res, 401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
    }

    const issue = await resolveIssue(req.params.id, res);

    const comment = await Comment.create({
      issueId: issue._id,
      userId: String(req.user.id),
      authorName: user.name,
      text: trimmed,
    });

    // Denormalized counter keeps the feed list cheap (no $lookup per issue).
    await Issue.updateOne({ _id: issue._id }, { $inc: { commentCount: 1 } });

    res.status(201).json(comment);
  } catch (error) {
    next(error);
  }
};

module.exports = { getComments, addComment, MAX_COMMENT_LENGTH };
