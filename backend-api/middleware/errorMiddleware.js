// Standardized error handler matching AGENTS.md Section 9: { error: { code, message } }
const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  let errorCode = err.code || (statusCode === 404 ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR');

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

  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err.message);

  res.status(statusCode).json({
    error: {
      code: errorCode,
      message: err.message || 'An unexpected error occurred.',
      ...(err.retryAfter ? { retryAfter: err.retryAfter } : {}),
      ...(err.attemptsLeft !== undefined ? { attemptsLeft: err.attemptsLeft } : {}),
    },
  });
};

module.exports = { errorHandler };
