const mongoose = require('mongoose');

const TimelineSchema = new mongoose.Schema({
  status: { type: String, required: true },
  time: { type: String, required: true },
  note: { type: String, default: '' },
});

const IssueSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    categoryId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    locationName: { type: String, required: true },
    pincode: { type: String, required: true, index: true },
    // Denormalized administrative scope (Phase 2) — filled at creation by
    // routeIssueToTier and by scripts/backfill-issue-scope.js for legacy rows.
    // Admin scopeFilter queries hit these indexes directly (no joins).
    state: { type: String, default: '', trim: true },
    stateCode: { type: String, default: '', uppercase: true, trim: true, index: true },
    city: { type: String, default: '', trim: true },
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: 'City', default: null },
    zoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    wardId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', default: null },
    // Server-side routing outcome: 'routed' (zone boundary matched),
    // 'geolocated' (state+city only), 'nearest' (nearest-zone fallback),
    // 'unrouted' (nothing resolvable).
    routingStatus: {
      type: String,
      enum: ['routed', 'nearest', 'city_routed', 'geolocated', 'unrouted'],
      default: 'unrouted',
      index: true,
    },
    // Escalation state (defaults from shared/constants ESCALATION / Setting).
    escalatedTo: { type: String, enum: ['city_admin', 'super_admin'], default: null },
    escalatedAt: { type: Date, default: null },
    escalationLevel: { type: Number, default: 0 },
    reopenCount: { type: Number, default: 0 },
    lastAdminActionAt: { type: Date, default: null },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
    },
    photoUrl: { type: String },
    resolutionPhotoUrl: { type: String },
    media: [
      {
        type: { type: String, enum: ['image', 'video'], required: true },
        url: { type: String, required: true },
        mimeType: { type: String },
        filename: { type: String },
        size: { type: Number },
        // Server-generated id of the stored asset (Cloudinary public_id or
        // local filename) so the asset can be deleted later if the issue is
        // permanently removed. Never client-supplied.
        publicId: { type: String },
        storage: { type: String, enum: ['cloudinary', 'local'] },
      },
    ],
    resolutionReport: {
      description: { type: String },
      afterPhotoUrl: { type: String },
      submittedBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'resolutionReport.submittedModel' },
      submittedModel: { type: String, enum: ['Admin'] },
      submittedAt: { type: Date },
      location: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: { type: [Number] }
      },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
      verifiedAt: { type: Date }
    },
    citizenVerification: {
      status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
      feedback: { type: String },
      updatedAt: { type: Date }
    },
    status: {
      type: String,
      enum: ['Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed', 'Flagged'],
      default: 'Reported',
      index: true,
    },
    // Moderation flag counter (incremented by POST /:id/flag). The lifecycle
    // status is flipped to 'Flagged' on the first flag and an admin resolves
    // moderation by moving the issue to a lifecycle status; flagCount persists
    // so the "flagged" indicator survives an admin re-assignment.
    flagCount: { type: Number, default: 0, min: 0 },
    priorityScore: { type: Number, default: 3.0, index: true },
    isSafetyHazard: { type: Boolean, default: false },
    reportedBy: {
      name: String,
      contact: String,
      pincode: String,
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    upvotes: { type: Number, default: 1 },
    upvotedBy: [{ type: String }],
    duplicateReports: { type: Number, default: 1 },
    commentCount: { type: Number, default: 0 },
    department: { type: String, required: true },
    assignedWorker: {
      name: String,
      contact: String,
      workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    },
    officerInCharge: {
      name: String,
      contact: String,
    },
    slaHoursTotal: { type: Number, default: 48 },
    slaHoursRemaining: { type: Number, default: 48 },
    slaDeadline: { type: Date },
    slaBreached: { type: Boolean, default: false },
    reportedAt: { type: String, default: () => new Date().toISOString() },
    timeline: [TimelineSchema],
    auditTrail: [
      {
        action: { type: String, required: true },   // e.g. 'status_change', 'worker_assigned', 'priority_change'
        actor: { type: String },                     // Name of the person who performed the action
        actorRole: { type: String },                 // 'city_admin', 'district_admin', 'worker', 'system'
        timestamp: { type: Date, default: Date.now },
        note: { type: String, default: '' },
        oldValue: { type: String },
        newValue: { type: String },
      }
    ],
    citizenSatisfactionScore: { type: Number, min: 1, max: 5 },
    weatherContext: {
      reportedCondition: { type: String },
      reportedTemp: { type: Number },
      resolvedCondition: { type: String },
      resolvedTemp: { type: Number }
    },
    penaltyAmount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// 2dsphere index for geospatial location queries
IssueSchema.index({ location: '2dsphere' });
IssueSchema.index({ state: 1, city: 1, status: 1 });
IssueSchema.index({ zoneId: 1, status: 1 });
IssueSchema.index({ wardId: 1, status: 1 });
IssueSchema.index({ escalatedTo: 1, status: 1 });

module.exports = mongoose.model('Issue', IssueSchema);
