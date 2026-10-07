const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const WorkerSchema = new mongoose.Schema(
  {
    workerId: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    name: { type: String, required: true },
    contact: { type: String, required: true },
    department: { type: String, required: true },
    status: { type: String, enum: ['active', 'on_leave', 'left'], default: 'active' },
    address: { type: String, trim: true },
    aadharNumber: { type: String, trim: true },
    assignedArea: { type: String }, // GeoJSON Polygon string
    photoUrl: { type: String },
    zoneAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    // Denormalized RBAC scope so a worker's zone/city/state is usable without
    // a join (set from zoneAdminId at creation for new records; backfilled for
    // legacy ones by scripts/backfill-issue-scope.js).
    stateCode: { type: String, uppercase: true, trim: true, default: '' },
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: 'City', default: null },
    zoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    wardId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', default: null },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 1 },
    assignedIssues: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Issue' }],
  },
  { timestamps: true }
);

// Hash the password whenever it is set/changed (bcryptjs; never store plaintext).
WorkerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  if (this.password && this.password.startsWith('$2')) return next(); // already hashed
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

module.exports = mongoose.model('Worker', WorkerSchema);
