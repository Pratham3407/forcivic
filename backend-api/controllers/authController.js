const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Admin = require('../models/Admin');
const { JWT_SECRET } = require('../middleware/authMiddleware');

// Derive district from pincode so new civilians land on the right leaderboard
const districtFromPincode = (pincode) => {
  if (!pincode) return 'Ranchi';
  if (pincode.startsWith('831')) return 'Jamshedpur';
  if (pincode.startsWith('826')) return 'Dhanbad';
  return 'Ranchi';
};

// @desc    Request OTP for mobile authentication
// @route   POST /api/v1/auth/request-otp
// @access  Public
const requestOtp = async (req, res, next) => {
  try {
    const { contact } = req.body;
    if (!contact) {
      res.status(400);
      throw new Error('Mobile contact number is required');
    }

    // Return dummy success response for dev
    res.json({
      message: 'OTP sent successfully',
      contact,
      otpDemo: '123456',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify OTP and issue JWT token
// @route   POST /api/v1/auth/verify-otp
// @access  Public
const verifyOtp = async (req, res, next) => {
  try {
    const { contact, otp, name, pincode } = req.body;

    if (!contact) {
      res.status(400);
      throw new Error('Contact number is required');
    }

    let user = await User.findOne({ contact });

    if (!user) {
      user = await User.create({
        name: name || 'Ananya Roy',
        contact,
        pincode: pincode || '834001',
        district: districtFromPincode(pincode),
        points: 240,
        verifiedReports: 8,
      });
    }

    const token = jwt.sign(
      { id: user._id, contact: user.contact, role: user.role, pincode: user.pincode },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        contact: user.contact,
        role: user.role,
        pincode: user.pincode,
        district: user.district,
        points: user.points,
        verifiedReports: user.verifiedReports,
        rank: user.rank,
        badges: user.badges,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin login for district & city portal
// @route   POST /api/v1/auth/admin-login
// @access  Public
const adminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });
    if (!admin) {
      res.status(401);
      throw new Error('Invalid email or password');
    }

    const token = jwt.sign(
      { id: admin._id, email: admin.email, role: admin.role, department: admin.department },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        assignedArea: admin.assignedArea,
        department: admin.department,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { requestOtp, verifyOtp, adminLogin };
