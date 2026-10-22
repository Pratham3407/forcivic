const mongoose = require('mongoose');

// Seeded city record within a state (stateCode is the State.code slug).
// Issues denormalize both `city` (canonical name) and `cityId` for fast,
// index-friendly scoping without a join.
const CitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    stateCode: { type: String, required: true, uppercase: true, trim: true },
    district: { type: String, trim: true, default: '' },
    lgdCode: { type: String, trim: true, sparse: true, unique: true }, // Local Government Directory Code
    boundary: {
      type: {
        type: String,
        enum: ['Polygon', 'MultiPolygon'],
      },
      coordinates: { type: Array },
    },
    boundaryStatus: {
      type: String,
      enum: ['validated', 'approximate', 'missing'],
      default: 'missing',
    },
    boundarySource: { type: String, default: '' },
    boundarySourceUrl: { type: String, default: '' },
    center: { type: [Number] }, // [longitude, latitude] for fast nearest-neighbor fallback
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CitySchema.index({ stateCode: 1, name: 1 }, { unique: true });
CitySchema.index({ stateCode: 1 });
CitySchema.index({ boundary: '2dsphere' });
CitySchema.index({ center: '2dsphere' });

module.exports = mongoose.model('City', CitySchema);