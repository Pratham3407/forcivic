const express = require('express');
const router = express.Router();
const { getIssues, getIssueById, createIssue, upvoteIssue, updateIssueStatus } = require('../controllers/issueController');

router.route('/')
  .get(getIssues)
  .post(createIssue);

router.route('/:id')
  .get(getIssueById);

router.post('/:id/upvote', upvoteIssue);
router.patch('/:id/status', updateIssueStatus);

module.exports = router;
