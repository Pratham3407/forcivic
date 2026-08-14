// In-memory sliding-window rate limiter (demo-grade, single process).
// Keyed by a function of the request (default: IP). Responds 429 with the
// standard { error: { code, message } } shape when the window is exceeded.

function createRateLimiter({ windowMs = 5 * 60 * 1000, max = 5, keyFn } = {}) {
  const hits = new Map(); // key -> number[] of timestamps

  return (req, res, next) => {
    const key = keyFn ? keyFn(req) : req.ip;
    const now = Date.now();
    const windowStart = now - windowMs;
    const times = (hits.get(key) || []).filter((t) => t > windowStart);

    if (times.length >= max) {
      hits.set(key, times);
      res.status(429);
      const err = new Error('Too many requests. Please try again shortly.');
      err.code = 'RATE_LIMITED';
      return next(err);
    }

    times.push(now);
    hits.set(key, times);
    next();
  };
}

module.exports = { createRateLimiter };
