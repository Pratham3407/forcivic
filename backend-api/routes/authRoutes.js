const express = require('express');
const router = express.Router();
const { requestOtp, verifyOtp, adminLogin, workerLogin } = require('../controllers/authController');
const { createRateLimiter } = require('../utils/rateLimit');

// OTP endpoints are rate-limited per IP to slow down brute-force/spam. The
// per-contact OTP caps in utils/otp.js are the binding anti-spam control; this
// per-IP throttle is a coarse second layer (15/5min leaves room for the
// verification suite's multi-user signups).
const otpRequestLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 15 });
const otpVerifyLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 15 });

router.post('/request-otp', otpRequestLimiter, requestOtp);
router.post('/verify-otp', otpVerifyLimiter, verifyOtp);
router.post('/admin-login', createRateLimiter({ windowMs: 5 * 60 * 1000, max: 20 }), adminLogin);
router.post('/worker-login', createRateLimiter({ windowMs: 5 * 60 * 1000, max: 20 }), workerLogin);

module.exports = router;
