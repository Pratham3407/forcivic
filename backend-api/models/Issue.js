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
    status: {
      type: String,
      enum: ['Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed'],
      default: 'Reported',
      index: true,
    },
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
      workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker' },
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
  },
  { timestamps: true }
);

// 2dsphere index for geospatial location queries
IssueSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Issue', IssueSchema);
