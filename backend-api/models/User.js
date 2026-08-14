const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contact: { type: String, required: true, unique: true, trim: true },
    role: { type: String, enum: ['civilian'], default: 'civilian' },
    pincode: { type: String, default: '834001' },
    district: { type: String, default: 'Ranchi' },
    state: { type: String, default: 'Jharkhand' },
    points: { type: Number, default: 240 },
    verifiedReports: { type: Number, default: 8 },
    rank: { type: Number, default: 4 },
    badges: [
      {
        title: String,
        icon: String,
        date: String,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);
