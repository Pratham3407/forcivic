// Standardized error handler matching AGENTS.md Section 9: { error: { code, message } }.
// Additional additive fields: `requestId` (from the requestId middleware) so a
// client can quote the exact failed request, and `retryAfter`/`attemptsLeft`
// for rate-limited/OTP flows.
const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  let errorCode = err.code || (statusCode === 404 ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR');
  let message = err.message || 'An unexpected error occurred.';

  // Map Multer upload errors (e.g. file too large) to the standard shape.
  if (err && err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      statusCode = 413;
      errorCode = 'FILE_TOO_LARGE';
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      statusCode = 400;
      errorCode = 'TOO_MANY_FILES';
    } else {
      statusCode = 400;
      errorCode = 'UPLOAD_ERROR';
    }
  }

  // Mongoose cast errors (malformed ObjectId) and validation errors get stable
  // machine codes + friendly copy instead of leaking internal messages. A
  // duplicate-key write (11000) surfaces as 409 so clients can retry uniquely.
  // authorize() falls through without a message code, so 403 is mapped here —
  // but an EXPLICIT code (e.g. CONTRACTOR_OUT_OF_SCOPE, FORBIDDEN_FIELD) is
  // preserved, so the client can tell apart the reasons for a 403.
  if (statusCode === 403 && !err.code) {
    errorCode = 'FORBIDDEN';
  }
  if (err && err.name === 'CastError') {
    statusCode = 400;
    errorCode = 'INVALID_ID';
    message = 'Invalid identifier provided';
  } else if (err && err.name === 'ValidationError') {
    statusCode = 400;
    errorCode = 'VALIDATION_ERROR';
  } else if (err && err.code === 11000) {
    statusCode = 409;
    errorCode = 'DUPLICATE_ENTRY';
    message = 'A record with those unique values already exists';
  }

  console.error(`[API Error] ${req.method} ${req.originalUrl} (${req.requestId}):`, err.message);

  res.status(statusCode).json({
    error: {
      code: errorCode,
      message,
      requestId: req.requestId || null,
      ...(err.retryAfter ? { retryAfter: err.retryAfter } : {}),
      ...(err.attemptsLeft !== undefined ? { attemptsLeft: err.attemptsLeft } : {}),
    },
  });
};

module.exports = { errorHandler };
