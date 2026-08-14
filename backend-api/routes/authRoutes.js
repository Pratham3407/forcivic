const express = require('express');
const router = express.Router();
const { requestOtp, verifyOtp, adminLogin } = require('../controllers/authController');
const { createRateLimiter } = require('../utils/rateLimit');

// OTP endpoints are rate-limited per IP to slow down brute-force/spam.
const otpRequestLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 10 });
const otpVerifyLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 10 });

router.post('/request-otp', otpRequestLimiter, requestOtp);
router.post('/verify-otp', otpVerifyLimiter, verifyOtp);
router.post('/admin-login', createRateLimiter({ windowMs: 5 * 60 * 1000, max: 20 }), adminLogin);

module.exports = router;
