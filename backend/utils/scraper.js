const axios = require('axios');
const cheerio = require('cheerio');
const { isValidHttpUrl, resolveUrl } = require('./validators');
const { createVerifiedHttpsAgent } = require('./tlsAgent');

// Reuse a verified HTTPS agent with Node's bundled CAs + system CAs + NODE_EXTRA_CA_CERTS
const verifiedHttpsAgent = createVerifiedHttpsAgent();

/**
 * Creates an Error object carrying an HTTP statusCode for the global error handler.
 * @param {string} message
 * @param {number} statusCode
 * @returns {Error}
 */
const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Parses HTML string using Cheerio and extracts title, meta description,
 * headings (h1-h3), links (href + text), and image URLs.
 *
 * @param {string} html - Raw HTML content
 * @param {string} baseUrl - Final URL of the fetched page for resolving relative paths
 * @returns {{ title: string, description: string, headings: Array, links: Array, images: Array }}
 */
const parseHtmlContent = (html, baseUrl) => {
  const $ = cheerio.load(html);

  // 1. Page title (with og:title fallback)
  const rawTitle =
    $('title').first().text().trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    '';
  const title = rawTitle || 'No title found';

  // 2. Meta description (with og:description fallback)
  const rawDescription =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[name="Description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';
  const description = rawDescription || 'No meta description found';

  // 3. Headings (h1, h2, h3)
  const headings = [];
  $('h1, h2, h3').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text) {
      headings.push({
        level: el.tagName.toLowerCase(),
        text,
      });
    }
  });

  // 4. Links (href + anchor text)
  const links = [];
  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href');
    const resolvedHref = resolveUrl(rawHref, baseUrl);
    if (!resolvedHref) return;

    const text =
      $(el).text().replace(/\s+/g, ' ').trim() ||
      $(el).attr('aria-label')?.trim() ||
      $(el).attr('title')?.trim() ||
      '(no text)';

    links.push({
      text,
      href: resolvedHref,
    });
  });

  // 5. Image URLs (deduplicated)
  const imageSet = new Set();
  $('img[src]').each((_, el) => {
    const rawSrc = $(el).attr('src');
    const resolvedSrc = resolveUrl(rawSrc, baseUrl);
    if (resolvedSrc) {
      imageSet.add(resolvedSrc);
    }
  });

  return {
    title,
    description,
    headings,
    links,
    images: Array.from(imageSet),
  };
};

/**
 * Fetches a target webpage over HTTP/HTTPS and parses its structured contents.
 * Handles timeouts, unreachable domains, HTTP error responses, and non-HTML files.
 *
 * @param {string} targetUrl
 * @returns {Promise<object>}
 */
const scrapeWebsite = async (targetUrl) => {
  if (!isValidHttpUrl(targetUrl)) {
    throw createHttpError(
      'Invalid URL. Please include http:// or https:// (e.g., https://example.com).',
      400
    );
  }

  let response;
  try {
    response = await axios.get(targetUrl.trim(), {
      timeout: 12000, // 12 seconds timeout
      maxRedirects: 5,
      maxContentLength: 5 * 1024 * 1024, // 5 MB safety cap
      httpsAgent: verifiedHttpsAgent,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; WebScraperMERN/1.0; +https://github.com/student-project)',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      // Accept 2xx status codes; handle 4xx/5xx in catch block for clearer messages
      validateStatus: (status) => status >= 200 && status < 300,
    });
  } catch (error) {
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      throw createHttpError(
        'Request timed out while trying to reach the target website.',
        504
      );
    }

    if (
      error.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' ||
      error.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
      error.code === 'CERT_HAS_EXPIRED' ||
      error.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
      error.code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
      error.code === 'ERR_TLS_CERT_ALTNAME_INVALID'
    ) {
      throw createHttpError(
        `SSL/TLS certificate verification failed for target website: ${error.message}`,
        502
      );
    }

    if (
      error.code === 'ENOTFOUND' ||
      error.code === 'EAI_AGAIN' ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ERR_INVALID_URL'
    ) {
      throw createHttpError(
        'Website is unreachable. Please check the domain name and try again.',
        502
      );
    }

    if (error.response) {
      throw createHttpError(
        `Target website responded with HTTP status ${error.response.status}.`,
        502
      );
    }

    throw createHttpError(
      `Failed to fetch website: ${error.message || 'Unknown network error'}`,
      502
    );
  }

  const contentType = response.headers?.['content-type'] || '';
  if (
    contentType &&
    !contentType.includes('text/html') &&
    !contentType.includes('application/xhtml+xml')
  ) {
    throw createHttpError(
      `URL returned "${contentType}" instead of an HTML webpage.`,
      400
    );
  }

  if (typeof response.data !== 'string') {
    throw createHttpError('Unable to parse non-text response from target URL.', 400);
  }

  // Use final redirected URL if available so relative links resolve accurately
  const finalUrl = response.request?.res?.responseUrl || targetUrl.trim();
  const parsed = parseHtmlContent(response.data, finalUrl);

  return {
    url: targetUrl.trim(),
    ...parsed,
  };
};

module.exports = {
  scrapeWebsite,
  parseHtmlContent,
};
