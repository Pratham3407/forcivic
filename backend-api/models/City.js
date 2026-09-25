const mongoose = require('mongoose');

// Seeded city record within a state (stateCode is the State.code slug).
// Issues denormalize both `city` (canonical name) and `cityId` for fast,
// index-friendly scoping without a join.
const CitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    stateCode: { type: String, required: true, uppercase: true, trim: true },
    district: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CitySchema.index({ stateCode: 1, name: 1 }, { unique: true });
CitySchema.index({ stateCode: 1 });

module.exports = mongoose.model('City', CitySchema);