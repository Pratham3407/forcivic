const mongoose = require('mongoose');

// Typed key/value runtime configuration. Escalation defaults live here under
// `escalation.defaults` (upserted by seedData with values from shared/constants
// ESCALATION); the cron + issue controller read Setting first and fall back to
// the shared constants when the doc is missing/absent.
const SettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', SettingSchema);