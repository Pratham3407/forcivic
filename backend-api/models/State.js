const mongoose = require('mongoose');

// Canonical, seeded state/UT record. stateCode is the slug form used on
// Admin/Worker scope fields and denormalized onto Issues (e.g. 'JHARKHAND').
// Backend only — cities/zones hang off these via stateCode.
const StateSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('State', StateSchema);