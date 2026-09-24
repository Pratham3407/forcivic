const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contact: { type: String, required: true, unique: true, trim: true },
    role: { type: String, enum: ['civilian'], default: 'civilian' },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 1 },
    pincode: { type: String, default: '', trim: true },
    district: { type: String, default: 'Ranchi' },
    state: { type: String, default: 'Jharkhand' },
    city: { type: String, default: '', trim: true },
    // Registered location coordinates — set once at registration (GPS-detected
    // or confirmed manually) and never updated by profile edits or travel. The
    // profile location is the home pincode/state/city; current GPS is used for
    // feed ordering, map centering and issue reporting, and lives in the app.
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    points: { type: Number, default: 0 },
    verifiedReports: { type: Number, default: 0 },
    avatarUrl: { type: String, default: '' },
    rank: { type: Number, default: 0 },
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
