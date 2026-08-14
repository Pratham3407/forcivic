const mongoose = require('mongoose');

const AdminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['district_admin', 'city_admin'],
      default: 'district_admin',
    },
    assignedArea: { type: String, default: 'Ranchi District' },
    department: { type: String, default: 'Municipal Corporation' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', AdminSchema);
