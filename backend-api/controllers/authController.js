const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Admin = require('../models/Admin');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const otp = require('../utils/otp');
const sms = require('../utils/smsProvider');
const { normalizeContact, isValidMobile, isValidPincode, fail } = require('../utils/validation');
const { INDIAN_STATES, JHARKHAND_DISTRICTS } = require('../../shared/constants');
const { cityBelongsToState } = require('../utils/indiaLocations');
const { lookupPincode } = require('../utils/pincodeLookup');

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
  city: user.city,
  latitude: user.latitude ?? null,
  longitude: user.longitude ?? null,
  points: user.points,
  verifiedReports: user.verifiedReports,
  avatarUrl: user.avatarUrl,
  badges: user.badges,
});

const signCivilianToken = (user) =>
  jwt.sign(
    {
      id: user._id,
      contact: user.contact,
      role: user.role,
      pincode: user.pincode,
      v: user.tokenVersion ?? 1, // tokenVersion claim — protect() re-checks it live
    },
    JWT_SECRET,
    {
      expiresIn: '30d',
    }
  );

// @desc    Request an OTP for mobile authentication (login or signup)
// @route   POST /api/v1/auth/request-otp
// @access  Public (rate-limited)
const requestOtp = async (req, res, next) => {
  try {
    const contact = normalizeContact(req.body.contact);
    if (!isValidMobile(contact)) {
      return fail(res, 400, 'INVALID_CONTACT', 'Enter a valid 10-digit mobile number');
    }

    // Fail-fast account gates BEFORE any OTP is minted or delivered. The mode
    // tells us which flow the user is in, so an unregistered number on "login"
    // (or a registered one on "signup") never burns a real OTP, an SMS, or the
    // per-contact request budget — it gets a clear pivot instruction instead.
    // `mode` is optional for legacy clients: missing/unknown → old behavior.
    // (Per-contact rate limits still apply from here on; the per-IP limiter at
    // the route level counts every HTTP request regardless.)
    const mode = String(req.body.mode || '').toLowerCase();
    const existing = await User.findOne({ contact });
    if (mode === 'login' && !existing) {
      return fail(
        res,
        404,
        'ACCOUNT_NOT_FOUND',
        'No account found for this number. Sign up to create an account.'
      );
    }
    if (mode === 'signup' && existing) {
      return fail(
        res,
        404,
        'ACCOUNT_EXISTS',
        'An account already exists for this number. Log in instead.'
      );
    }

    // Rate limits first: cooldown between resends + per-contact window cap.
    const requested = otp.requestOtp(contact);
    if (!requested.ok) {
      const err = new Error(
        requested.code === 'TOO_MANY_REQUESTS'
          ? `Too many OTP requests for this number. Please wait ${requested.retryAfter}s and try again.`
          : `Please wait ${requested.retryAfter}s before requesting another OTP.`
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

    const payload = {
      message: delivery && delivery.demo ? 'OTP generated (demo mode - check server console)' : 'OTP sent successfully',
      contact,
      isNewUser: !existing,
      expiresInMinutes: otp.OTP_TTL_MS / 60000,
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
    const { otp: submittedOtp, name, pincode, district, state, city, latitude, longitude } = req.body;
    const contact = normalizeContact(req.body.contact);

    if (!isValidMobile(contact)) {
      return fail(res, 400, 'INVALID_CONTACT', 'Enter a valid 10-digit mobile number');
    }

    const result = otp.verifyOtp(contact, submittedOtp);
    if (!result.ok) {
      // INVALID_OTP carries attemptsLeft so the client can say "X attempts
      // remaining" instead of a generic incorrect-code message.
      return fail(
        res,
        401,
        result.code,
        result.message,
        result.attemptsLeft !== undefined ? { attemptsLeft: result.attemptsLeft } : undefined
      );
    }

    let user = await User.findOne({ contact });

    if (user && user.isActive === false) {
      return fail(res, 401, 'ACCOUNT_DISABLED', 'This account has been deactivated.');
    }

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

      // Registered-location coordinates: GPS-detected (or confirmed manually)
      // at signup, stored once and never overwritten by profile edits or travel.
      const hasLat = latitude !== undefined && latitude !== null && latitude !== '';
      const hasLng = longitude !== undefined && longitude !== null && longitude !== '';
      if (hasLat !== hasLng) {
        return fail(res, 422, 'VALIDATION_ERROR', 'latitude and longitude must be provided together');
      }
      if (hasLat) {
        const latNum = Number(latitude);
        const lngNum = Number(longitude);
        if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
          return fail(res, 422, 'VALIDATION_ERROR', 'latitude and longitude must be valid decimal coordinates');
        }
      }

      // The pincode is the final authority for state/city/district: resolve it
      // through India Post and store the CANONICAL values — a client can never
      // write an arbitrary pairing. If the lookup service is unreachable the
      // request degrades gracefully (format check only) so signup is never
      // blocked by a third-party outage.
      let resolved = null; // { pincode, state, city, district }
      let lookupUnavailable = false;
      try {
        resolved = await lookupPincode(pincode);
      } catch (lookupErr) {
        if (lookupErr.code === 'PINCODE_NOT_FOUND') {
          return fail(res, 422, 'PINCODE_NOT_FOUND', `Pincode ${pincode} is not a valid Indian pincode`);
        }
        lookupUnavailable = true;
      }

      let cleanCity = '';
      if (resolved) {
        const chosenState = state !== undefined ? String(state).trim() : resolved.state;
        if (chosenState && chosenState.toUpperCase() !== resolved.state.toUpperCase()) {
          return fail(res, 422, 'LOCATION_MISMATCH', `Pincode ${pincode} belongs to ${resolved.state}, not ${chosenState}`);
        }
        cleanCity = resolved.city;
      } else {
        // The citizen chooses their district/state — never assumed from pincode.
        // Values not on the canonical lists are rejected so the leaderboard and
        // admin routing never see made-up areas.
        if (district !== undefined && !validDistrict(district)) {
          return fail(res, 422, 'VALIDATION_ERROR', `Unknown district. Choose one of: ${JHARKHAND_DISTRICTS.join(', ')}`);
        }
        if (state !== undefined && !validState(state)) {
          return fail(res, 422, 'VALIDATION_ERROR', 'Unknown state. Choose from the list of Indian states/UTs');
        }

        // City is validated against the canonical dataset: it must belong to the
        // chosen (or default) state — a client cannot pair Gujarat with Mumbai.
        // When the dataset is unreachable the request fails with 503 rather than
        // silently accepting an unchecked value.
        if (city !== undefined) {
          cleanCity = String(city).trim();
          if (!cleanCity || cleanCity.length > 100) {
            return fail(res, 422, 'VALIDATION_ERROR', 'Choose a city from the list');
          }
          const effectiveState = state !== undefined ? state : 'Jharkhand';
          let belongs;
          try {
            belongs = await cityBelongsToState(effectiveState, cleanCity);
          } catch {
            return fail(res, 503, 'LOCATIONS_UNAVAILABLE', 'City dataset is not available right now. Please try again shortly.');
          }
          if (!belongs) {
            return fail(res, 422, 'VALIDATION_ERROR', `"${cleanCity}" is not a city in ${effectiveState}. Choose a city from the list`);
          }
        }
      }

      user = await User.create({
        name: cleanName,
        contact,
        pincode: String(pincode),
        district: resolved
          ? resolved.district
          : district !== undefined
            ? district
            : cleanCity || districtFromPincode(pincode),
        state: resolved ? resolved.state : state !== undefined ? state : 'Jharkhand',
        city: resolved ? resolved.city : cleanCity,
        latitude: hasLat ? Number(latitude) : null,
        longitude: hasLng ? Number(longitude) : null,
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
    const { adminId, email, password } = req.body;

    const searchParam = adminId ? { adminId: String(adminId).trim() } : { email: String(email || '').toLowerCase().trim() };
    const admin = await Admin.findOne(searchParam).populate('cityId', 'boundary');

    if (!admin || !admin.password) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid Admin ID or password');
    }

    if (admin.isActive === false) {
      return fail(res, 401, 'ACCOUNT_DISABLED', 'This admin account has been deactivated.');
    }

    const passwordOk = await bcrypt.compare(String(password || ''), admin.password);
    if (!passwordOk) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid Admin ID or password');
    }

    const token = jwt.sign(
      {
        id: admin._id,
        email: admin.email,
        role: admin.role,
        department: admin.department,
        stateCode: admin.stateCode || '',
        cityId: admin.cityId ? admin.cityId._id : null,
        zoneId: admin.zoneId || null,
        wardId: admin.wardId || null,
        v: admin.tokenVersion ?? 1,
      },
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
        assignedArea: admin.assignedArea || (admin.cityId && admin.cityId.boundary ? JSON.stringify(admin.cityId.boundary) : null),
        department: admin.department,
        stateCode: admin.stateCode || '',
        cityId: admin.cityId ? admin.cityId._id : null,
        zoneId: admin.zoneId || null,
        isActive: admin.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Worker login for field app/portal
// @route   POST /api/v1/auth/worker-login
// @access  Public
const workerLogin = async (req, res, next) => {
  try {
    const { workerId, password } = req.body;

    const worker = await Worker.findOne({ workerId: String(workerId || '').trim() });
    if (!worker || !worker.password) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid Worker ID or password');
    }

    if (worker.status === 'left') {
      return fail(res, 401, 'ACCOUNT_DISABLED', 'This worker account is marked as left.');
    }
    if (worker.isActive === false) {
      return fail(res, 401, 'ACCOUNT_DISABLED', 'This worker account has been deactivated.');
    }

    const passwordOk = await bcrypt.compare(String(password || ''), worker.password);
    if (!passwordOk) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid Worker ID or password');
    }

    const token = jwt.sign(
      {
        id: worker._id,
        workerId: worker.workerId,
        role: 'worker',
        department: worker.department,
        stateCode: worker.stateCode || '',
        cityId: worker.cityId || null,
        zoneId: worker.zoneId || null,
        zoneAdminId: worker.zoneAdminId || null,
        v: worker.tokenVersion ?? 1,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      worker: {
        id: worker._id,
        name: worker.name,
        workerId: worker.workerId,
        role: 'worker',
        department: worker.department,
        zoneAdminId: worker.zoneAdminId || null,
        stateCode: worker.stateCode || '',
        cityId: worker.cityId || null,
        zoneId: worker.zoneId || null,
        isActive: worker.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { requestOtp, verifyOtp, adminLogin, workerLogin, sanitizeUser, signCivilianToken };
