const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protects private routes by validating the Bearer JWT in the Authorization header.
 * Attaches the authenticated user (without password) to req.user.
 */
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      const error = new Error('Not authorized. No authentication token provided.');
      error.statusCode = 401;
      return next(error);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      const error = new Error('Not authorized. Token is missing.');
      error.statusCode = 401;
      return next(error);
    }

    if (!process.env.JWT_SECRET) {
      const error = new Error('Server configuration error: JWT_SECRET missing.');
      error.statusCode = 500;
      return next(error);
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      const message =
        jwtError.name === 'TokenExpiredError'
          ? 'Session expired. Please log in again.'
          : 'Invalid authentication token. Please log in again.';
      const error = new Error(message);
      error.statusCode = 401;
      return next(error);
    }

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      const error = new Error('User belonging to this token no longer exists.');
      error.statusCode = 401;
      return next(error);
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { protect };
