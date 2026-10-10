const express = require('express');
const router = express.Router();
const { protect, optionalProtect, authorize } = require('../middleware/authMiddleware');
const { getIssues, getIssueById, createIssue, upvoteIssue, updateIssueStatus, assignContractor } = require('../controllers/issueController');
const { getComments, addComment } = require('../controllers/commentController');
const { flagIssue } = require('../controllers/flagController');

// Public reads (feed/map/thread) — optional auth only, so hasUpvoted can be
// derived from the JWT when present. Mutations all require a civilian JWT.
router.route('/')
  .get(optionalProtect, getIssues)
  .post(protect, authorize('civilian'), createIssue);

router.route('/:id')
  .get(optionalProtect, getIssueById);

router.post('/:id/upvote', protect, authorize('civilian'), upvoteIssue);
router.patch('/:id/status', protect, authorize('civilian', 'district_admin', 'city_admin', 'super_admin', 'contractor', 'ward_admin'), updateIssueStatus);
  router.patch('/:id/assign', protect, authorize('district_admin', 'city_admin', 'super_admin', 'ward_admin'), assignContractor);

// Social: comments + moderation flag on an issue thread
router.get('/:id/comments', getComments);
router.post('/:id/comments', protect, authorize('civilian'), addComment);
router.post('/:id/flag', protect, authorize('civilian'), flagIssue);

module.exports = router;
