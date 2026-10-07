const mongoose = require('mongoose');

// Administrative ward inside a zone. boundary is a GeoJSON Polygon/MultiPolygon
// (MongoDB geospatial queries use them natively); center is the [lng, lat]
// point used for the NEAREST routing fallback (kept explicit so we never have
// to compute a centroid). A ward_admin ("Ward Admin") is scoped to exactly
// one Ward (Admin.wardId), and issues are routed into wards by $geoIntersects.
const WardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    zoneIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Zone' }],
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true },
    stateCode: { type: String, required: true, uppercase: true, trim: true },
    department: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

WardSchema.index({ zoneIds: 1 });
WardSchema.index({ cityId: 1 });
WardSchema.index({ stateCode: 1 });

module.exports = mongoose.model('Ward', WardSchema);
