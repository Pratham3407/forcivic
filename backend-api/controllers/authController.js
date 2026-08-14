const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Admin = require('../models/Admin');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const otp = require('../utils/otp');
const sms = require('../utils/smsProvider');
const { normalizeContact, isValidMobile, isValidPincode, fail } = require('../utils/validation');
const { INDIAN_STATES, JHARKHAND_DISTRICTS } = require('../../shared/constants');

// Backward-compatible fallback for API clients that do not send district/state:
// the legacy pincode heuristic (3 buckets). The mobile app ALWAYS asks the user
// at signup and sends the chosen values — this is never the happy path.
const districtFromPincode = (pincode) => {
  if (!pincode) return 'Ranchi';
  if (pincode.startsWith('831')) return 'Jamshedpur';
  if (pincode.startsWith('826')) return 'Dhanbad';
  return 'Ranchi';
};

const validDistrict = (d) => typeof d === 'string' && JHARKHAND_DISTRICTS.includes(d);
const validState = (s) => typeof s === 'string' && INDIAN_STATES.includes(s);

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  contact: user.contact,
  role: user.role,
  pincode: user.pincode,
  district: user.district,
  state: user.state,
  points: user.points,
  verifiedReports: user.verifiedReports,
  avatarUrl: user.avatarUrl,
  badges: user.badges,
});

const signCivilianToken = (user) =>
  jwt.sign({ id: user._id, contact: user.contact, role: user.role, pincode: user.pincode }, JWT_SECRET, {
    expiresIn: '30d',
  });

// @desc    Request an OTP for mobile authentication (login or signup)
// @route   POST /api/v1/auth/request-otp
// @access  Public (rate-limited)
const requestOtp = async (req, res, next) => {
  try {
    const contact = normalizeContact(req.body.contact);
    if (!isValidMobile(contact)) {
      return fail(res, 400, 'INVALID_CONTACT', 'Enter a valid 10-digit mobile number');
    }

    // Rate limits first: cooldown between resends + per-contact window cap.
    const requested = otp.requestOtp(contact);
    if (!requested.ok) {
      const err = new Error(
        requested.code === 'TOO_MANY_REQUESTS'
          ? 'Too many OTP requests for this number. Please wait and try again.'
          : 'Please wait before requesting another OTP.'
      );
      err.code = requested.code;
      err.retryAfter = requested.retryAfter;
      res.status(429);
      throw err;
    }

    // Deliver the code: real gateway (SMS_PROVIDER=fast2sms) or demo mode.
    const delivery = await sms.sendOtp(contact, requested.code);
    if (delivery && delivery.demo) {
      // No SMS gateway configured: log + (with SMS_DEMO_MODE=1) return the code
      // so the Expo demo can type it. Never expose it with a real provider.
      console.log(`[OTP] ${contact} -> ${requested.code} (demo mode - no SMS sent)`);
    }

    const existing = await User.findOne({ contact });
    const payload = {
      message: delivery && delivery.demo ? 'OTP generated (demo mode - check server console)' : 'OTP sent successfully',
      contact,
      isNewUser: !existing,
    };
    if (delivery && delivery.demo && sms.SMS_DEMO_MODE) {
      payload.otpDemo = requested.code;
    }

    res.json(payload);
  } catch (error) {
    next(error);
  }
};

// @desc    Verify OTP, register (if new) or log in, and issue a JWT
// @route   POST /api/v1/auth/verify-otp
// @access  Public (rate-limited)
const verifyOtp = async (req, res, next) => {
  try {
    const { otp: submittedOtp, name, pincode, district, state } = req.body;
    const contact = normalizeContact(req.body.contact);

    if (!isValidMobile(contact)) {
      return fail(res, 400, 'INVALID_CONTACT', 'Enter a valid 10-digit mobile number');
    }

    const result = otp.verifyOtp(contact, submittedOtp);
    if (!result.ok) {
      return fail(res, 401, result.code, result.message);
    }

    let user = await User.findOne({ contact });

    if (!user) {
      // Registration: identity comes from the phone number. The mobile app is
      // the civilian app — every mobile account is role 'civilian' by schema.
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Full name is required to create an account');
      }
      if (cleanName.length > 80) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Name must be 80 characters or fewer');
      }
      if (!isValidPincode(pincode)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Enter a valid 6-digit pincode');
      }

      // The citizen chooses their district/state — never assumed from pincode.
      // Values not on the canonical lists are rejected so the leaderboard and
      // admin routing never see made-up areas.
      if (district !== undefined && !validDistrict(district)) {
        return fail(res, 422, 'VALIDATION_ERROR', `Unknown district. Choose one of: ${JHARKHAND_DISTRICTS.join(', ')}`);
      }
      if (state !== undefined && !validState(state)) {
        return fail(res, 422, 'VALIDATION_ERROR', 'Unknown state. Choose from the list of Indian states/UTs');
      }

      user = await User.create({
        name: cleanName,
        contact,
        pincode: String(pincode),
        district: district !== undefined ? district : districtFromPincode(pincode),
        state: state !== undefined ? state : 'Jharkhand',
        points: 0,
        verifiedReports: 0,
        badges: [],
      });
    }

    const token = signCivilianToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin login for district & city portal (web-only role)
// @route   POST /api/v1/auth/admin-login
// @access  Public
const adminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email: String(email || '').toLowerCase().trim() });
    if (!admin || !admin.password) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const passwordOk = await bcrypt.compare(String(password || ''), admin.password);
    if (!passwordOk) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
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

module.exports = { requestOtp, verifyOtp, adminLogin, sanitizeUser, signCivilianToken };
