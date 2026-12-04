/**
 * Validates whether a string is a well-formed HTTP or HTTPS URL.
 * @param {string} value
 * @returns {boolean}
 */
const isValidHttpUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }

  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Validates basic email format.
 * @param {string} email
 * @returns {boolean}
 */
const isValidEmail = (email) => {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
};

/**
 * Resolves a potentially relative URL against a base page URL.
 * Returns null if the URL cannot be resolved or uses non-HTTP schemes.
 * @param {string} rawUrl
 * @param {string} baseUrl
 * @returns {string|null}
 */
const resolveUrl = (rawUrl, baseUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('data:')
  ) {
    return null;
  }

  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
};

module.exports = {
  isValidHttpUrl,
  isValidEmail,
  resolveUrl,
};
