const mongoose = require("mongoose");
const Issue = require("../models/Issue");
const User = require("../models/User");
const Admin = require("../models/Admin");
const Notification = require("../models/Notification");
const { isValidPincode, fail } = require("../utils/validation");
const { videoThumbnailUrl, videoDeliveryUrl } = require("../utils/mediaStorage");
const { STATUS_LIFECYCLE, MEDIA_LIMITS, POINTS, SOCKET_EVENTS } = require("../../shared/constants");
const { applyIssueScope, ADMIN_ROLES } = require("../utils/scope");
const { emitIssueEvent } = require("../utils/socketRooms");
const { routeIssueToTier } = require("../utils/issueRouting");
const { decideEscalation, getEscalationConfig } = require("../utils/escalation");
const { applyEscalation } = require("../cron/slaChecker");
const { logAudit } = require("../utils/audit");

// Haversine distance formula (returns distance in meters)
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(dp/2) * Math.sin(dp/2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl/2) * Math.sin(dl/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c;
}

const MAX_MEDIA_FILES = MEDIA_LIMITS.MAX_FILES;

// Read-time enrichment of persisted media (history-safe): old issues stored
// only { type, url, storage } — no thumbnailUrl, duration, or H.264 delivery.
// Deriving these at read time means every issue (old and new) renders a poster
// and plays a compatible codec without re-uploading anything.
function enrichIssueMedia(issue) {
  const media = Array.isArray(issue.media) ? issue.media : [];
  for (const m of media) {
    if (m && m.type === "video") {
      const delivery = videoDeliveryUrl(m);
      if (delivery) m.url = delivery;
      m.thumbnailUrl = m.thumbnailUrl || videoThumbnailUrl(m) || null;
      m.duration = m.duration ?? null;
    }
  }
  if (!issue.photoUrl) {
    const firstImage = media.find((m) => m && m.type === "image");
    const firstVideo = media.find((m) => m && m.type === "video");
    issue.photoUrl =
      (firstImage && firstImage.url) || videoThumbnailUrl(firstVideo) || "";
  }
  return issue;
}

// Read-time healing for legacy timestamps: very old rows stored reportedAt as a
// player-localized string (e.g. "8/31/2026, 12:59:00 AM"), which React Native's
// Hermes cannot reliably reparse, so the mobile app fell back to showing the
// raw text plus "ago". Rewrite anything that isn't a strict ISO 8601 timestamp
// to the issue's createdAt instant — clients always receive a machine-readable
// value, and the data stays readable on disk.
function healReportedAt(issue) {
  if (!issue || typeof issue.reportedAt !== "string") return issue;
  const isIso = /^\d{4}-\d{2}-\d{2}[T ]\d{1,2}:\d{2}/.test(issue.reportedAt.trim());
  if (isIso) return issue;
  const fallback =
    issue.createdAt instanceof Date
      ? issue.createdAt.toISOString()
      : typeof issue.createdAt === "string"
        ? issue.createdAt
        : null;
  if (fallback) issue.reportedAt = fallback;
  return issue;
}
function calculatePriorityScore({
  categorySeverity = 3.0,
  upvotes = 1,
  duplicateReports = 1,
  isSafetyHazard = false,
}) {
  if (isSafetyHazard) return 5.0; // Safety flag forces Critical (5.0)

  let score = categorySeverity;
  const communityWeight = Math.min((upvotes + duplicateReports * 2) * 0.2, 1.5);
  score += communityWeight;
  return Math.min(Math.round(score * 10) / 10, 5.0);
}

// Helper to build safe query for ticketId or _id
function buildIssueIdQuery(id) {
  if (!id || id === "undefined") return null;
  const conditions = [{ ticketId: id }];
  if (mongoose.Types.ObjectId.isValid(id)) {
    conditions.push({ _id: id });
  }
  return { $or: conditions };
}

// Send a user-scoped notification (and a socket room emit for the target user).
async function notifyUser(userId, issue, type, message, app) {
  if (!userId) return;
  try {
    const notification = await Notification.create({
      userId,
      issueId: issue._id,
      type,
      message,
      issueTicketId: issue.ticketId,
      issueTitle: issue.title,
    });
    const io = app && app.get("socketio");
    if (io) {
      io.to(`user:${String(userId)}`).emit("notification", notification);
    }
  } catch (err) {
    console.warn(`[Notifications] Failed to notify ${userId}:`, err.message);
  }
}

function getReporterStatusNotification(issue, oldStatus, newStatus, actorRole) {
  const ticket = issue.ticketId;
  if (newStatus === 'Resolved') {
    return {
      type: 'resolution_submitted',
      message: `Your issue ${ticket} has been marked as fixed. Please review the proof and confirm if it is resolved.`,
    };
  }

  if (newStatus === 'Verified/Closed') {
    const byCitizen = actorRole === 'civilian';
    return {
      type: 'resolution_approved',
      message: byCitizen
        ? `Thank you for confirming issue ${ticket}. It is now closed.`
        : `Your issue ${ticket} has been approved by the Zone Minister and closed.`,
    };
  }

  if (oldStatus === 'Resolved' && (newStatus === 'Reported' || newStatus === 'In Progress')) {
    return {
      type: 'resolution_reopened',
      message: `Your issue ${ticket} has been reopened for correction. The officer will review it again.`,
    };
  }

  return {
    type: 'status_update',
    message: `Your issue ${ticket} is now "${newStatus}".`,
  };
}

// @desc    Get all issues with optional pincode / category / geo search
// @route   GET /api/v1/issues
// @access  Public (optional auth: hasUpvoted derived from the JWT when present)
const getIssues = async (req, res, next) => {
  try {
    const { pincode, category, status, lat, lng, radiusKm = 10, page, limit } = req.query;
    let query = {};

    if (pincode) query.pincode = pincode;
    if (category) query.categoryId = category;
    if (status) query.status = status;

    // Geospatial search if lat & lng are provided
    if (lat && lng) {
      query.location = {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [parseFloat(lng), parseFloat(lat)],
          },
          $maxDistance: parseFloat(radiusKm) * 1000, // convert km to meters
        },
      };
    }

    // Server-side administrative scope: super_admin/city_admin/district_admin
    // (and worker-login portal accounts) only ever see their own scope. A
    // scoped account with no usable scope gets NOT_FOUND (cross-scope data
    // never leaks; nothing reveals another scope).
    const scopedQuery = applyIssueScope(req.user, query);
    if (scopedQuery === null) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    // Pagination is opt-in (page OR limit present). Without it the response
    // stays a bare array for the mobile feed/map. With it, the response is an
    // envelope carrying pagination metadata. page >= 1, limit 1..100.
    let pg = null;
    if (page !== undefined || limit !== undefined) {
      const pgNum = parseInt(page ?? "1", 10);
      const limNum = parseInt(limit ?? "50", 10);
      if (!Number.isInteger(pgNum) || pgNum < 1) {
        return fail(res, 400, "VALIDATION_ERROR", "page must be a positive integer");
      }
      if (!Number.isInteger(limNum) || limNum < 1 || limNum > 100) {
        return fail(res, 400, "VALIDATION_ERROR", "limit must be an integer between 1 and 100");
      }
      pg = { page: pgNum, limit: limNum };
    }

    const identity = req.user ? String(req.user.id) : null;
    const enrich = (issue) => {
      healReportedAt(issue);
      enrichIssueMedia(issue);
      if (identity) {
        issue.hasUpvoted = (issue.upvotedBy || []).includes(identity);
      }
    };

    if (pg) {
      const [total, issues] = await Promise.all([
        Issue.countDocuments(scopedQuery).maxTimeMS(5000),
        Issue.find(scopedQuery)
          .maxTimeMS(5000)
          .sort({ priorityScore: -1, createdAt: -1 })
          .skip((pg.page - 1) * pg.limit)
          .limit(pg.limit)
          .lean(),
      ]);
      issues.forEach(enrich);
      const totalPages = Math.max(1, Math.ceil(total / pg.limit));
      return res.json({
        success: true,
        count: issues.length,
        data: issues,
        pagination: {
          page: pg.page,
          limit: pg.limit,
          total,
          totalPages,
          hasMore: pg.page < totalPages,
        },
      });
    }

    const issues = await Issue.find(scopedQuery)
      .maxTimeMS(5000)
      .sort({ priorityScore: -1, createdAt: -1 })
      .lean();
    issues.forEach(enrich);
    res.json(issues);
  } catch (error) {
    next(error);
  }
};

// @desc    Get single issue by ticketId or _id
// @route   GET /api/v1/issues/:id
// @access  Public (optional auth: hasUpvoted from the JWT when present)
const getIssueById = async (req, res, next) => {
  try {
    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      return fail(res, 400, "INVALID_ISSUE_ID", "Invalid issue ID provided");
    }

    // Role-Based Geographic Access Control: a scoped admin (super/city/district)
    // only ever sees issues inside their own administrative scope, and a scoped
    // admin with no usable scope never observes anything (404).
    const scopedQuery = applyIssueScope(req.user, query);
    if (scopedQuery === null) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    const issue = await Issue.findOne(scopedQuery).lean();

    if (!issue) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    healReportedAt(issue);
    enrichIssueMedia(issue);

    if (req.user) {
      issue.hasUpvoted = (issue.upvotedBy || []).includes(String(req.user.id));
    }

    res.json(issue);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new civic issue (reporter identity from the JWT)
// @route   POST /api/v1/issues
// @access  Protected (civilian)
const createIssue = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return fail(res, 401, "UNAUTHORIZED", "Authenticated user no longer exists");
    }

    const {
      title,
      description,
      category,
      categoryId,
      department,
      locationName,
      pincode,
      latitude,
      longitude,
      photoUrl,
      media,
      isSafetyHazard = false,
      slaHours = 48,
    } = req.body;

    const issuePincode = String(pincode || user.pincode || "");
    if (!isValidPincode(issuePincode)) {
      return fail(res, 422, "VALIDATION_ERROR", "Enter a valid 6-digit pincode");
    }
    if (
      latitude === undefined ||
      longitude === undefined ||
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    ) {
      return fail(
        res,
        422,
        "VALIDATION_ERROR",
        "Valid latitude and longitude are required",
      );
    }

    // Validate media references (files themselves are validated at upload time).
    const cleanMedia = Array.isArray(media) ? media.slice(0, MAX_MEDIA_FILES) : [];
    for (const m of cleanMedia) {
      if (
        !m ||
        (m.type !== "image" && m.type !== "video") ||
        !m.url ||
        typeof m.url !== "string"
      ) {
        return fail(
          res,
          422,
          "VALIDATION_ERROR",
          'Each media item needs { type: "image"|"video", url }',
        );
      }
    }

    const firstImage = cleanMedia.find((m) => m.type === "image");
    const firstVideo = cleanMedia.find((m) => m.type === "video");
    const priorityScore = calculatePriorityScore({
      categorySeverity: 3.5,
      upvotes: 1,
      duplicateReports: 1,
      isSafetyHazard,
    });

    // Server-side geo-routing into the administrative tier: zone boundary →
    // nearest zone → pincode (state/city) → unrouted queue. The reporter never
    // chooses their tier; the client only supplies coords + pincode.
    const routing = await routeIssueToTier({
      pincode: issuePincode,
      longitude,
      latitude,
      department: department || "PWD / Roads",
    });

    // The 3-digit suffix is random (readable human IDs); on the rare collision
    // with an existing ticketId, retry once with a fresh suffix.
    // Mock Weather on Creation
    const mockWeatherConditions = ['Sunny', 'Cloudy', 'Light Rain', 'Heavy Rain', 'Clear'];
    const mockReportedCondition = mockWeatherConditions[Math.floor(Math.random() * mockWeatherConditions.length)];
    const mockReportedTemp = 25 + Math.floor(Math.random() * 10);

    const makeTicketId = () =>
      `TKT-2026-${issuePincode}-${Math.floor(100 + Math.random() * 900)}`;
    let newIssue = null;
    for (let attempt = 0; attempt < 2 && !newIssue; attempt += 1) {
      try {
        newIssue = await Issue.create({
          ticketId: makeTicketId(),
          title: String(title || "Civic Issue")
            .trim()
            .slice(0, 120),
          description: String(description || "").trim(),
          category: category || "Roads & Infrastructure",
          categoryId: categoryId || "roads_infra",
          department: department || "PWD / Roads",
          locationName: locationName || "Main Road, Ranchi",
          pincode: issuePincode,
          state: routing.state,
          stateCode: routing.stateCode,
          city: routing.city,
          cityId: routing.cityId,
          zoneId: routing.zoneId,
          wardId: routing.wardId,
          routingStatus: routing.routingStatus,
          location: {
            type: "Point",
            coordinates: [parseFloat(longitude), parseFloat(latitude)],
          },
          photoUrl:
            (firstImage && firstImage.url) ||
            videoThumbnailUrl(firstVideo) ||
            photoUrl ||
            "",
          media: cleanMedia,
          status: "Reported",
          priorityScore,
          isSafetyHazard,
          reportedBy: {
            name: user.name,
            contact: user.contact,
            pincode: user.pincode,
            userId: user._id,
          },
          upvotes: 1,
          // The reporter's own upvote is recorded, so the toggle cannot double-count:
          // they see hasUpvoted=true and tapping removes it (back to 0) instead of
          // adding a second vote.
          upvotedBy: [String(user._id)],
          duplicateReports: 1,
          slaHoursTotal: slaHours,
          slaHoursRemaining: slaHours,
          reportedAt: new Date().toISOString(),
          weatherContext: {
            reportedCondition: mockReportedCondition,
            reportedTemp: mockReportedTemp
          },
          timeline: [
            {
              status: "Reported",
              time: new Date().toLocaleString(),
              note: `Issue reported by ${user.name}.`,
            },
          ],
        });
      } catch (err) {
        const isTicketCollision =
          err && err.code === 11000 && /ticketId/.test(err.message || "");
        if (!isTicketCollision || attempt === 1) throw err;
        console.warn(
          `[Issues] ticketId collision on ${issuePincode}, retrying with a fresh suffix`,
        );
      }
    }

    // Reward the reporter server-side (authoritative, survives logout/relogin).
    await User.updateOne({ _id: user._id }, { $inc: { points: POINTS.REPORT } });

    // Acknowledgement notification to the reporter.
    await notifyUser(
      user._id,
      newIssue,
      "acknowledged",
      `Your issue ${newIssue.ticketId} has been recorded and is now under review.`,
      req.app,
    );

    // Emit Socket.io event if available (scoped, never broadcast)
    const io = req.app.get("socketio");
    if (io) {
      emitIssueEvent(io, SOCKET_EVENTS.ISSUE_CREATED, newIssue, newIssue);
    }

    res.status(201).json(newIssue);
  } catch (error) {
    next(error);
  }
};

// Allowed citizen-driven status moves for verify/reopen actions
const CITIZEN_TRANSITIONS = {
  "Verified/Closed": ["Resolved"],
  Reported: ["Resolved"],
};

// @desc    Upvote issue & reward citizen points (toggle per authenticated user)
// @route   POST /api/v1/issues/:id/upvote
// @access  Protected (civilian)
const upvoteIssue = async (req, res, next) => {
  try {
    const { asDuplicate = false } = req.body || {};
    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      return fail(res, 400, "INVALID_ISSUE_ID", "Invalid issue ID provided");
    }

    const issue = await Issue.findOne(query);
    if (!issue) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    // Identity is ALWAYS the authenticated JWT — never a client-supplied userId.
    const identity = String(req.user.id);
    let hasUpvoted = false;
    const already = issue.upvotedBy.includes(identity);
    if (already) {
      issue.upvotedBy = issue.upvotedBy.filter((u) => u !== identity);
      issue.upvotes = Math.max(0, issue.upvotes - 1);
    } else {
      issue.upvotedBy.push(identity);
      issue.upvotes += 1;
      hasUpvoted = true;
    }

    // When an upvote arrives from the duplicate-check flow ("this is my issue"),
    // treat it as a merge: bump duplicateReports so priority rises accordingly.
    if (asDuplicate) {
      issue.duplicateReports += 1;
    }
    issue.priorityScore = calculatePriorityScore({
      categorySeverity: 3.5,
      upvotes: issue.upvotes,
      duplicateReports: issue.duplicateReports,
      isSafetyHazard: issue.isSafetyHazard,
    });

    await issue.save();

    // Only reward the first upvote — unvoting must not mint points.
    if (hasUpvoted) {
      await User.updateOne({ _id: req.user.id }, { $inc: { points: POINTS.UPVOTE } });
    }

    const io = req.app.get("socketio");
    if (io) {
      emitIssueEvent(io, SOCKET_EVENTS.ISSUE_UPVOTED, {
        issueId: issue.ticketId,
        upvotes: issue.upvotes,
        hasUpvoted,
      }, issue);
    }

    res.json({
      message: hasUpvoted ? "Upvote successful" : "Upvote removed",
      issue,
      hasUpvoted,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update issue status & timeline
// @route   PATCH /api/v1/issues/:id/status
// @access  Protected (civilian reporter verifies/reopens; admin roles manage)
const updateIssueStatus = async (req, res, next) => {
  try {
    const { status, note, resolutionReport } = req.body;
    const ALLOWED_STATUSES = STATUS_LIFECYCLE;
    const role = req.user.role;

    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return fail(
        res,
        400,
        "INVALID_STATUS",
        `Invalid status. Must be one of: ${ALLOWED_STATUSES.join(", ")}`,
      );
    }

    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      return fail(res, 400, "INVALID_ISSUE_ID", "Invalid issue ID provided");
    }

    const issue = await Issue.findOne(query);
    if (!issue) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    const isAdmin = ADMIN_ROLES.includes(role);
    const isWorker = role === 'contractor';
    const isReporter = String(issue.reportedBy?.userId || "") === String(req.user.id);

    if (isAdmin || isWorker) {
      // Admin/Worker roles may drive the full lifecycle
      if (isWorker && status === 'Verified/Closed') {
        return fail(res, 403, "FORBIDDEN", "Contractors cannot verify and close their own issues. Only Admins or the Citizen can do this.");
      }
    } else {
      // Civilians may only verify/reopen their OWN reported issue.
      if (!isReporter) {
        return fail(
          res,
          403,
          "FORBIDDEN",
          "Only the citizen who reported this issue can verify or reopen it",
        );
      }
      if (status === "Verified/Closed" || status === "Reported") {
        const allowedSources = CITIZEN_TRANSITIONS[status] || [];
        if (!allowedSources.includes(issue.status)) {
          return fail(
            res,
            400,
            "INVALID_TRANSITION",
            `Cannot move issue from "${issue.status}" to "${status}".`,
          );
        }
      } else {
        return fail(
          res,
          403,
          "FORBIDDEN",
          "Citizens cannot change administrative status directly",
        );
      }
    }

    const oldStatus = issue.status;
    const wasVerified = issue.status === "Verified/Closed";

    // Reopen accounting (Phase 2 escalation): every citizen reopen from
    // Resolved counts; crossing the threshold escalates to the City Admin on
    // the spot (idempotent — level never decreases).
    const isReopen =
      oldStatus === "Resolved" &&
      (status === "Reported" || status === "In Progress");
    if (isReopen) {
      issue.reopenCount = (issue.reopenCount || 0) + 1;
    }

    // Any administrative mutation refreshes lastAdminActionAt so the
    // city-no-action escalation rule has a truthful clock.
    if (isAdmin) {
      issue.lastAdminActionAt = new Date();
    }

    if (status === "Resolved" && resolutionReport && resolutionReport.afterPhotoUrl) {
      // Validate geofence if location is provided
      if (resolutionReport.location?.coordinates?.length === 2 && issue.location?.coordinates?.length === 2) {
        const issueLon = issue.location.coordinates[0];
        const issueLat = issue.location.coordinates[1];
        const repLon = resolutionReport.location.coordinates[0];
        const repLat = resolutionReport.location.coordinates[1];
        
        const dist = getDistance(issueLat, issueLon, repLat, repLon);
        // We warn or reject if distance > 50m. Let's reject for strict geofencing.
        if (dist > 50) {
          return fail(res, 400, "GEOFENCE_FAILED", `Resolution photo must be taken within 50m of the issue location. (Distance: ${Math.round(dist)}m)`);
        }
      }

      // Calculate SLA Penalty if breached
      let penalty = 0;
      if (issue.slaHoursRemaining < 0) {
        // Base penalty $50 + $5 per hour breached
        penalty = 50 + (Math.abs(issue.slaHoursRemaining) * 5);
      }
      issue.penaltyAmount = penalty;

      // Mock Weather on Resolution
      const mockWeatherConditions = ['Sunny', 'Cloudy', 'Light Rain', 'Heavy Rain', 'Clear'];
      const mockResolvedCondition = mockWeatherConditions[Math.floor(Math.random() * mockWeatherConditions.length)];
      const mockResolvedTemp = 25 + Math.floor(Math.random() * 10);
      
      if (!issue.weatherContext) {
        issue.weatherContext = {};
      }
      issue.weatherContext.resolvedCondition = mockResolvedCondition;
      issue.weatherContext.resolvedTemp = mockResolvedTemp;

      issue.resolutionReport = {
        description: resolutionReport.description || note,
        afterPhotoUrl: resolutionReport.afterPhotoUrl,
        submittedBy: req.user.id,
        submittedModel: 'Admin',
        submittedAt: new Date(),
        location: resolutionReport.location
      };
    }

    if (status === "Verified/Closed" && issue.resolutionReport) {
       issue.resolutionReport.verifiedBy = req.user.id;
       issue.resolutionReport.verifiedAt = new Date();
    }

    issue.status = status;
    issue.timeline.push({
      status,
      time: new Date().toLocaleString(),
      note: note || `Status updated to ${status}.`,
    });

    // Push audit trail entry
    issue.auditTrail.push({
      action: "status_change",
      actor: req.user.name || req.user.email || "Unknown",
      actorRole: role,
      timestamp: new Date(),
      note: note || `Status changed from "${oldStatus}" to "${status}"`,
      oldValue: oldStatus,
      newValue: status,
    });

    await issue.save();

    // Reopen-threshold escalation (Phase 2): reopenCount >= ZONE_REOPEN_THRESHOLD
    // routes a still-zone-owned issue to the City Admin immediately, instead of
    // waiting for the hourly cron.
    if (isReopen && !isAdmin) {
      const cfg = await getEscalationConfig();
      const decision = decideEscalation(issue, cfg);
      if (decision) {
        await applyEscalation(issue, decision, req.app.get("socketio"));
      }
    }

    // Points + verified count fire only on the reporter's verify transition.
    if (!isAdmin && status === "Verified/Closed" && !wasVerified) {
      await User.updateOne(
        { _id: req.user.id },
        { $inc: { points: POINTS.VERIFY, verifiedReports: 1 } },
      );
    }

    const reporterNotification = getReporterStatusNotification(issue, oldStatus, status, role);

    // Notify the reporter of the new status (their own verify/reopen included).
    await notifyUser(
      issue.reportedBy?.userId,
      issue,
      reporterNotification.type,
      reporterNotification.message,
      req.app
    );

    const io = req.app.get("socketio");
    if (io) {
      emitIssueEvent(io, SOCKET_EVENTS.ISSUE_UPDATED, issue, issue);
    }

    logAudit({
      req,
      action: "issue.status_changed",
      entityType: "Issue",
      entityId: issue._id,
      before: { status: oldStatus },
      after: { status },
      note: isReopen
        ? `Citizen reopen #${issue.reopenCount} (${oldStatus} -> ${status})`
        : `Status changed from "${oldStatus}" to "${status}"`,
    });

    res.json(issue);
  } catch (error) {
    next(error);
  }
};

// @desc    Assign a contractor to an issue
// @route   PATCH /api/v1/issues/:id/assign
// @access  Protected (admin only)
const assignContractor = async (req, res, next) => {
  try {
    const { contractorId, contractorName, contractorContact } = req.body;

    if (!contractorId && !contractorName) {
      return fail(res, 400, "MISSING_CONTRACTOR", "Contractor ID or name is required");
    }

    const query = buildIssueIdQuery(req.params.id);
    if (!query) {
      return fail(res, 400, "INVALID_ISSUE_ID", "Invalid issue ID provided");
    }

    const issue = await Issue.findOne(query);
    if (!issue) {
      return fail(res, 404, "NOT_FOUND", "Issue not found");
    }

    // If contractorId is a valid ObjectId, look up the contractor
    let contractor = null;
    if (contractorId && mongoose.Types.ObjectId.isValid(contractorId)) {
      const Admin = require("../models/Admin");
      contractor = await Admin.findById(contractorId);
    }

    const previousContractor = issue.assignedWorker?.name || "Unassigned";

    issue.lastAdminActionAt = new Date();
    issue.assignedWorker = {
      name: contractor ? contractor.name : contractorName,
      contact: contractor ? contractor.phone : contractorContact || "",
      workerId: contractor ? contractor._id : contractorId,
    };

    // Update status to 'Assigned' if currently 'Reported', 'Acknowledged', or
    // 'Flagged' (a worker assignment is an admin action that clears moderation).
    const autoTransition = ["Reported", "Acknowledged", "Flagged"];
    if (autoTransition.includes(issue.status)) {
      const oldStatus = issue.status;
      issue.status = "Assigned";
      issue.timeline.push({
        status: "Assigned",
        time: new Date().toLocaleString(),
        note: `Assigned to ${issue.assignedWorker.name}`,
      });
      issue.auditTrail.push({
        action: "status_change",
        actor: req.user.name || req.user.email || "Admin",
        actorRole: req.user.role,
        timestamp: new Date(),
        note: `Auto-transitioned from "${oldStatus}" to "Assigned"`,
        oldValue: oldStatus,
        newValue: "Assigned",
      });
    }

    // Push audit trail for assignment
    issue.auditTrail.push({
      action: "worker_assigned",
      actor: req.user.name || req.user.email || "Admin",
      actorRole: req.user.role,
      timestamp: new Date(),
      note: `Contractor changed from "${previousContractor}" to "${issue.assignedWorker.name}"`,
      oldValue: previousContractor,
      newValue: issue.assignedWorker.name,
    });

    await issue.save();

    // Notify the reporter
    await notifyUser(
      issue.reportedBy?.userId,
      issue,
      "worker_assigned",
      `A contractor (${issue.assignedWorker.name}) has been assigned to your issue ${issue.ticketId}.`,
      req.app,
    );

    const io = req.app.get("socketio");
    if (io) {
      emitIssueEvent(io, SOCKET_EVENTS.ISSUE_UPDATED, issue, issue);
    }

    logAudit({
      req,
      action: "issue.worker_assigned",
      entityType: "Issue",
      entityId: issue._id,
      before: { worker: previousContractor },
      after: { worker: issue.assignedWorker.name },
      note: `Assignment by ${req.user.role}`,
    });

    res.json(issue);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getIssues,
  getIssueById,
  createIssue,
  upvoteIssue,
  updateIssueStatus,
  assignContractor,
  buildIssueIdQuery,
  calculatePriorityScore,
  POINTS,
  MAX_MEDIA_FILES,
};
