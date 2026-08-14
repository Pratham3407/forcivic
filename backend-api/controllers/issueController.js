const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const User = require('../models/User');

// Explainable Priority Score Formula per Section 8 of AGENTS.md
function calculatePriorityScore({ categorySeverity = 3.0, upvotes = 1, duplicateReports = 1, isSafetyHazard = false }) {
  if (isSafetyHazard) return 5.0; // Safety flag forces Critical (5.0)

  let score = categorySeverity;
  const communityWeight = Math.min((upvotes + duplicateReports * 2) * 0.2, 1.5);
  score += communityWeight;
  return Math.min(Math.round(score * 10) / 10, 5.0);
}

// Helper to build safe query for ticketId or _id
function buildIssueIdQuery(id) {
  if (!id || id === 'undefined') return null;
  const conditions = [{ ticketId: id }];
  if (mongoose.Types.ObjectId.isValid(id)) {
    conditions.push({ _id: id });
  }
  return { $or: conditions };
}

// @desc    Get all issues with optional pincode / category / geo search
// @route   GET /api/v1/issues
// @access  Public
const getIssues = async (req, res, next) => {
  try {
    const { pincode, category, status, lat, lng, radiusKm = 10 } = req.query;
    let query = {};

    if (pincode) query.pincode = pincode;
    if (category) query.categoryId = category;
    if (status) query.status = status;

    // Geospatial search if lat & lng are provided
    if (lat && lng) {
      query.location = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(lng), parseFloat(lat)],
          },
          $maxDistance: parseFloat(radiusKm) * 1000, // convert km to meters
        },
      };
    }

    const issues = await Issue.find(query).sort({ priorityScore: -1, createdAt: -1 });
    res.json(issues);
  } catch (error) {
    next(error);
  }
};

// @desc    Get single issue by ticketId or _id
// @route   GET /api/v1/issues/:id
// @access  Public
const getIssueById = async (req, res, next) => {
  try {
    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      res.status(400);
      throw new Error('Invalid issue ID provided');
    }

    const issue = await Issue.findOne(query);

    if (!issue) {
      res.status(404);
      throw new Error('Issue not found');
    }

    res.json(issue);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new civic issue
// @route   POST /api/v1/issues
// @access  Public / Protected
const createIssue = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      categoryId,
      department,
      locationName,
      pincode = '834001',
      latitude = 23.37,
      longitude = 85.32,
      photoUrl,
      isSafetyHazard = false,
      reportedByName = 'Ananya Roy',
      slaHours = 48,
    } = req.body;

    const ticketId = `TKT-2026-${pincode}-${Math.floor(100 + Math.random() * 900)}`;
    const priorityScore = calculatePriorityScore({ categorySeverity: 3.5, upvotes: 1, duplicateReports: 1, isSafetyHazard });

    const newIssue = await Issue.create({
      ticketId,
      title: title || `${category || 'Civic'} Issue`,
      description: description || 'No detailed description provided.',
      category: category || 'Roads & Infrastructure',
      categoryId: categoryId || 'roads_infra',
      department: department || 'PWD / Roads',
      locationName: locationName || 'Main Road, Ranchi',
      pincode,
      location: {
        type: 'Point',
        coordinates: [parseFloat(longitude), parseFloat(latitude)],
      },
      photoUrl: photoUrl || 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
      status: 'Reported',
      priorityScore,
      isSafetyHazard,
      reportedBy: { name: reportedByName, pincode },
      upvotes: 1,
      duplicateReports: 1,
      slaHoursTotal: slaHours,
      slaHoursRemaining: slaHours,
      reportedAt: new Date().toLocaleString(),
      timeline: [
        { status: 'Reported', time: new Date().toLocaleString(), note: `Issue reported by ${reportedByName}.` },
      ],
    });

    // Emit Socket.io event if available
    const io = req.app.get('socketio');
    if (io) {
      io.emit('new_issue', newIssue);
    }

    res.status(201).json(newIssue);
  } catch (error) {
    next(error);
  }
};

// @desc    Upvote issue & reward citizen points
// @route   POST /api/v1/issues/:id/upvote
// @access  Public / Protected
const upvoteIssue = async (req, res, next) => {
  try {
    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      res.status(400);
      throw new Error('Invalid issue ID provided');
    }

    const issue = await Issue.findOne(query);

    if (!issue) {
      res.status(404);
      throw new Error('Issue not found');
    }

    issue.upvotes += 1;
    issue.priorityScore = calculatePriorityScore({
      categorySeverity: 3.5,
      upvotes: issue.upvotes,
      duplicateReports: issue.duplicateReports,
      isSafetyHazard: issue.isSafetyHazard,
    });

    await issue.save();

    const io = req.app.get('socketio');
    if (io) {
      io.emit('issue_upvoted', { issueId: issue.ticketId, upvotes: issue.upvotes });
    }

    res.json({ message: 'Upvote successful', issue });
  } catch (error) {
    next(error);
  }
};

// @desc    Update issue status & timeline
// @route   PATCH /api/v1/issues/:id/status
// @access  Protected (Admin / Worker)
const updateIssueStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;

    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      res.status(400);
      throw new Error('Invalid issue ID provided');
    }

    const issue = await Issue.findOne(query);

    if (!issue) {
      res.status(404);
      throw new Error('Issue not found');
    }

    issue.status = status;
    issue.timeline.push({
      status,
      time: new Date().toLocaleString(),
      note: note || `Status updated to ${status}.`,
    });

    await issue.save();

    const io = req.app.get('socketio');
    if (io) {
      io.emit('issue_status_updated', issue);
    }

    res.json(issue);
  } catch (error) {
    next(error);
  }
};

module.exports = { getIssues, getIssueById, createIssue, upvoteIssue, updateIssueStatus };
