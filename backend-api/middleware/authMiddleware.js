const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'forcivic_jwt_secret_dev_2026';

const protect = (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      return next();
    } catch (error) {
      res.status(401);
      return next(new Error('Not authorized, token failed'));
    }
  }

  if (!token) {
    res.status(401);
    return next(new Error('Not authorized, no token provided'));
  }
};

// Attach req.user when a valid Bearer token is present, but never reject.
// Used on public read endpoints (e.g. GET /issues) so hasUpvoted can be derived
// from the authenticated identity when available without forcing login.
const optionalProtect = (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const decoded = jwt.verify(req.headers.authorization.split(' ')[1], JWT_SECRET);
      req.user = decoded;
    } catch (error) {
      // ignore invalid/expired token on optional routes
    }
  }
  next();
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      return next(new Error(`Role '${req.user?.role}' is not authorized to access this route`));
    }
    next();
  };
};

module.exports = { protect, optionalProtect, authorize, JWT_SECRET };
