const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const AdminSchema = new mongoose.Schema(
  {
    adminId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'city_admin', 'district_admin', 'ward_admin', 'contractor'],
      default: 'district_admin',
    },
    assignedArea: { type: String, default: 'Ranchi District' },
    department: { type: String, default: 'Municipal Corporation' },
    // RBAC scope (Phase 2). Exactly one level applies per role:
    //   super_admin    -> stateCode  (state-level, provisioning-only)
    //   city_admin     -> cityId     (city scope)
    //   district_admin -> zoneId     ("Zone Admin"; assignedArea may still hold
    //                                 a legacy GeoJSON Polygon used as a backstop)
    stateCode: { type: String, uppercase: true, trim: true, default: '' },
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: 'City', default: null },
    zoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    zoneIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Zone' }],
    wardId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', default: null },
    // Account lifecycle: a deactivated admin's tokens are instantly refused and
    // their scope bubbles one tier up (see cron/slaChecker + issueController).
    isActive: { type: Boolean, default: true },
    // Increment to invalidate every outstanding token for this account
    // (password reset / suspension / privilege change).
    tokenVersion: { type: Number, default: 1 },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    aadharNumber: { type: String, trim: true },
    designation: { type: String, trim: true },
    avatarUrl: { type: String, trim: true },
  },
  { timestamps: true }
);

// Hash the password whenever it is set/changed (bcryptjs; never store plaintext).
AdminSchema.pre('save', async function (next) {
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

module.exports = mongoose.model('Admin', AdminSchema);
