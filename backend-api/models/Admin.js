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
      enum: ['district_admin', 'city_admin'],
      default: 'district_admin',
    },
    assignedArea: { type: String, default: 'Ranchi District' },
    department: { type: String, default: 'Municipal Corporation' },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    aadharNumber: { type: String, trim: true },
    designation: { type: String, trim: true },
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
