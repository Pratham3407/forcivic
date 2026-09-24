const mongoose = require('mongoose');

// Administrative zone inside a city. boundary is a GeoJSON Polygon/MultiPolygon
// (MongoDB geospatial queries use them natively); center is the [lng, lat]
// point used for the NEAREST routing fallback (kept explicit so we never have
// to compute a centroid). A district_admin ("Zone Admin") is scoped to exactly
// one Zone (Admin.zoneId), and issues are routed into zones by $geoIntersects.
const ZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true },
    stateCode: { type: String, required: true, uppercase: true, trim: true },
    boundary: {
      type: {
        type: String,
        enum: ['Polygon', 'MultiPolygon'],
        required: true,
      },
      coordinates: { type: Array, required: true },
    },
    center: { type: [Number], required: true }, // [longitude, latitude]
    department: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ZoneSchema.index({ boundary: '2dsphere' });
ZoneSchema.index({ cityId: 1 });
ZoneSchema.index({ stateCode: 1 });
ZoneSchema.index({ center: '2dsphere' });

module.exports = mongoose.model('Zone', ZoneSchema);