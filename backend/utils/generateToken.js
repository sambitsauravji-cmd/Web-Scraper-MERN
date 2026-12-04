const jwt = require('jsonwebtoken');

/**
 * Generates a signed JWT token containing the user's MongoDB _id.
 * @param {string} userId
 * @returns {string} Signed JWT token
 */
const generateToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured in environment variables.');
  }

  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

module.exports = generateToken;
