const fs = require('fs');
const https = require('https');
const tls = require('tls');

const PEM_CERT_REGEX = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

/**
 * Reads PEM-encoded CA certificates from a file path (e.g. NODE_EXTRA_CA_CERTS).
 * Returns an empty array if the path is unset, unreadable, or contains no PEM certs.
 *
 * @param {string|undefined} filePath
 * @returns {string[]}
 */
const readPemCertificates = (filePath) => {
  if (!filePath || typeof filePath !== 'string') {
    return [];
  }

  const trimmedPath = filePath.trim();
  if (!trimmedPath) {
    return [];
  }

  try {
    const content = fs.readFileSync(trimmedPath, 'utf8');
    return content.match(PEM_CERT_REGEX) || [];
  } catch (err) {
    console.warn(
      `[TLS] Could not read CA bundle from NODE_EXTRA_CA_CERTS (${trimmedPath}): ${err.message}`
    );
    return [];
  }
};

/**
 * Builds a deduplicated list of trusted root CA certificates combining:
 * 1. Node.js bundled Mozilla NSS root certificates
 * 2. OS system CA certificates (when supported by Node)
 * 3. Extra CA certificates configured via NODE_EXTRA_CA_CERTS (for proxies/custom CAs)
 *
 * Using this explicit CA list prevents stale SSL_CERT_FILE overrides on macOS/OpenSSL
 * from dropping modern roots (such as SSL.com TLS ECC Root CA 2022) while keeping
 * strict TLS verification enabled.
 *
 * @returns {string[]}
 */
const getTrustedCaCertificates = () => {
  const caSet = new Set();

  if (typeof tls.getCACertificates === 'function') {
    for (const storeName of ['bundled', 'system', 'extra']) {
      for (const cert of tls.getCACertificates(storeName)) {
        caSet.add(cert);
      }
    }
  } else {
    for (const cert of tls.rootCertificates) {
      caSet.add(cert);
    }
  }

  // Also load NODE_EXTRA_CA_CERTS dynamically in case it was set after process boot
  for (const cert of readPemCertificates(process.env.NODE_EXTRA_CA_CERTS)) {
    caSet.add(cert);
  }

  return Array.from(caSet);
};

/**
 * Creates an HTTPS agent with strict TLS certificate verification enabled.
 * Never disables rejectUnauthorized.
 *
 * @returns {https.Agent}
 */
const createVerifiedHttpsAgent = () => {
  return new https.Agent({
    ca: getTrustedCaCertificates(),
    rejectUnauthorized: true,
    keepAlive: true,
  });
};

module.exports = {
  readPemCertificates,
  getTrustedCaCertificates,
  createVerifiedHttpsAgent,
};
