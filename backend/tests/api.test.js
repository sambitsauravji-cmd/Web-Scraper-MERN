const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_only_123456';
process.env.JWT_EXPIRE = '1h';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.NODE_ENV = 'test';

const User = require('../models/User');
const ScrapedData = require('../models/ScrapedData');
const app = require('../app');
const { parseHtmlContent } = require('../utils/scraper');
const { isValidHttpUrl, isValidEmail, resolveUrl } = require('../utils/validators');
const {
  getTrustedCaCertificates,
  createVerifiedHttpsAgent,
} = require('../utils/tlsAgent');

describe('Utility Validators & Cheerio Parser', () => {
  it('validates HTTP and HTTPS URLs correctly', () => {
    assert.equal(isValidHttpUrl('https://example.com'), true);
    assert.equal(isValidHttpUrl('http://localhost:3000/page'), true);
    assert.equal(isValidHttpUrl('ftp://example.com'), false);
    assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
    assert.equal(isValidHttpUrl('not-a-url'), false);
    assert.equal(isValidHttpUrl(''), false);
  });

  it('validates email addresses', () => {
    assert.equal(isValidEmail('student@college.edu'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(isValidEmail('user@'), false);
  });

  it('resolves relative links and skips unsafe schemes', () => {
    assert.equal(
      resolveUrl('/about', 'https://example.com/blog/post'),
      'https://example.com/about'
    );
    assert.equal(resolveUrl('#top', 'https://example.com'), null);
    assert.equal(resolveUrl('mailto:test@example.com', 'https://example.com'), null);
    assert.equal(resolveUrl('javascript:void(0)', 'https://example.com'), null);
  });

  it('parses title, meta description, h1-h3 headings, links, and deduplicated images', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Sample CSIT Page</title>
          <meta name="description" content="A test page for CSE 3395" />
        </head>
        <body>
          <h1>Main Heading</h1>
          <h2>Sub Heading</h2>
          <h3>Section Heading</h3>
          <h4>Ignored Heading</h4>
          <a href="/docs">Docs</a>
          <a href="https://example.org">External</a>
          <a href="javascript:void(0)">Ignore</a>
          <img src="/logo.png" />
          <img src="/logo.png" />
          <img src="https://cdn.example.com/banner.jpg" />
        </body>
      </html>
    `;

    const parsed = parseHtmlContent(html, 'https://example.com');
    assert.equal(parsed.title, 'Sample CSIT Page');
    assert.equal(parsed.description, 'A test page for CSE 3395');
    assert.deepEqual(parsed.headings, [
      { level: 'h1', text: 'Main Heading' },
      { level: 'h2', text: 'Sub Heading' },
      { level: 'h3', text: 'Section Heading' },
    ]);
    assert.deepEqual(parsed.links, [
      { text: 'Docs', href: 'https://example.com/docs' },
      { text: 'External', href: 'https://example.org/' },
    ]);
    assert.deepEqual(parsed.images, [
      'https://example.com/logo.png',
      'https://cdn.example.com/banner.jpg',
    ]);
  });

  it('builds a verified HTTPS agent with strict TLS and NODE_EXTRA_CA_CERTS support', () => {
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');
    const tls = require('node:tls');

    const agent = createVerifiedHttpsAgent();
    assert.equal(agent.options.rejectUnauthorized, true);
    assert.ok(Array.isArray(agent.options.ca));
    assert.ok(agent.options.ca.length >= tls.rootCertificates.length);

    // Verify NODE_EXTRA_CA_CERTS custom PEM certificate is picked up
    const tmpPem = path.join(os.tmpdir(), `extra-ca-${Date.now()}.pem`);
    fs.writeFileSync(
      tmpPem,
      '-----BEGIN CERTIFICATE-----\nMIIBTESTCUSTOMCA\n-----END CERTIFICATE-----\n'
    );

    const prevExtra = process.env.NODE_EXTRA_CA_CERTS;
    process.env.NODE_EXTRA_CA_CERTS = tmpPem;
    try {
      const cas = getTrustedCaCertificates();
      assert.ok(cas.some((c) => c.includes('MIIBTESTCUSTOMCA')));
    } finally {
      if (prevExtra === undefined) {
        delete process.env.NODE_EXTRA_CA_CERTS;
      } else {
        process.env.NODE_EXTRA_CA_CERTS = prevExtra;
      }
      fs.unlinkSync(tmpPem);
    }
  });
});

describe('REST API Integration Tests (In-Memory Model Store + Local Target Server)', () => {
  let apiServer;
  let apiBaseUrl;
  let targetServer;
  let targetBaseUrl;

  const usersStore = [];
  const recordsStore = [];

  const originalUserMethods = {
    findOne: User.findOne,
    findById: User.findById,
    create: User.create,
  };
  const originalScrapeMethods = {
    create: ScrapedData.create,
    find: ScrapedData.find,
    countDocuments: ScrapedData.countDocuments,
    findById: ScrapedData.findById,
  };

  const makeObjectId = () => crypto.randomBytes(12).toString('hex');

  before(async () => {
    // Stub User model with Mongoose schema validation & bcrypt hashing
    User.findOne = (query) => {
      const found = usersStore.find((u) => u.email === query.email) || null;
      return {
        select: async (fields) => {
          if (!found) return null;
          if (fields === '+password') return found;
          const copy = { ...found };
          delete copy.password;
          return copy;
        },
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    };

    User.findById = (id) => ({
      select: async () => {
        const found = usersStore.find((u) => u._id === String(id)) || null;
        if (!found) return null;
        const copy = { ...found };
        delete copy.password;
        return copy;
      },
    });

    User.create = async (payload) => {
      const doc = new User(payload);
      await doc.validate();
      const bcrypt = require('bcryptjs');
      const hashedPassword = await bcrypt.hash(payload.password, 4);
      const saved = {
        _id: makeObjectId(),
        name: doc.name,
        email: doc.email,
        password: hashedPassword,
        createdAt: new Date(),
        matchPassword: (candidate) => bcrypt.compare(candidate, hashedPassword),
      };
      usersStore.push(saved);
      return saved;
    };

    // Stub ScrapedData model with Mongoose validation & collection check
    ScrapedData.create = async (payload) => {
      const doc = new ScrapedData(payload);
      await doc.validate();
      const saved = {
        _id: makeObjectId(),
        user: payload.user,
        url: payload.url,
        title: doc.title,
        description: doc.description,
        headings: doc.headings,
        links: doc.links,
        images: doc.images,
        createdAt: new Date(),
      };
      recordsStore.push(saved);
      return saved;
    };

    const filterRecords = (query) =>
      recordsStore.filter((rec) => {
        if (String(rec.user) !== String(query.user)) return false;
        if (query.$or) {
          return query.$or.some((cond) => {
            const [[field, regex]] = Object.entries(cond);
            return regex.test(rec[field] || '');
          });
        }
        return true;
      });

    ScrapedData.find = (query) => {
      let result = filterRecords(query);
      const chain = {
        sort: () => {
          result = [...result].sort((a, b) => b.createdAt - a.createdAt);
          return chain;
        },
        skip: (n) => {
          result = result.slice(n);
          return chain;
        },
        limit: (n) => {
          result = result.slice(0, n);
          return chain;
        },
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      };
      return chain;
    };

    ScrapedData.countDocuments = async (query) => filterRecords(query).length;

    ScrapedData.findById = async (id) => {
      if (!/^[a-f\d]{24}$/i.test(String(id))) {
        const castErr = new Error('CastError');
        castErr.name = 'CastError';
        castErr.path = '_id';
        throw castErr;
      }
      const found = recordsStore.find((r) => r._id === String(id));
      if (!found) return null;
      return {
        ...found,
        deleteOne: async () => {
          const idx = recordsStore.findIndex((r) => r._id === String(id));
          if (idx !== -1) recordsStore.splice(idx, 1);
        },
      };
    };

    // Start local target HTML server for real axios+cheerio scraping
    targetServer = http.createServer((req, res) => {
      if (req.url === '/valid') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
          <html>
            <head>
              <title>Target Demo Page</title>
              <meta name="description" content="Demo description for scraper" />
            </head>
            <body>
              <h1>Welcome</h1>
              <h2>Features</h2>
              <a href="/next">Next Page</a>
              <img src="/pic.png" />
            </body>
          </html>
        `);
        return;
      }
      if (req.url === '/json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>Not Found</h1>');
    });

    await new Promise((resolve) => targetServer.listen(0, '127.0.0.1', resolve));
    targetBaseUrl = `http://127.0.0.1:${targetServer.address().port}`;

    apiServer = http.createServer(app);
    await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
    apiBaseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  });

  after(async () => {
    Object.assign(User, originalUserMethods);
    Object.assign(ScrapedData, originalScrapeMethods);
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => targetServer.close(resolve));
  });

  beforeEach(() => {
    usersStore.length = 0;
    recordsStore.length = 0;
  });

  it('uses explicit "scraped_data" collection name on ScrapedData model', () => {
    assert.equal(ScrapedData.collection.collectionName, 'scraped_data');
  });

  it('responds 200 OK on GET /api/health', async () => {
    const res = await fetch(`${apiBaseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.status, 'OK');
  });

  it('handles full auth flow and error cases (duplicate email, wrong password, expired token)', async () => {
    // 1. Register
    const regRes = await fetch(`${apiBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Priya Verma',
        email: 'priya@example.com',
        password: 'password123',
      }),
    });
    const regBody = await regRes.json();
    assert.equal(regRes.status, 201);
    assert.ok(regBody.token);
    assert.equal(regBody.user.email, 'priya@example.com');

    // 2. Duplicate email -> 409
    const dupRes = await fetch(`${apiBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Priya Copy',
        email: 'priya@example.com',
        password: 'password123',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 3. Wrong password -> 401
    const badLoginRes = await fetch(`${apiBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya@example.com',
        password: 'wrongpassword',
      }),
    });
    assert.equal(badLoginRes.status, 401);

    // 4. Valid login -> 200
    const loginRes = await fetch(`${apiBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'priya@example.com',
        password: 'password123',
      }),
    });
    const loginBody = await loginRes.json();
    assert.equal(loginRes.status, 200);

    // 5. Protected /api/auth/me with valid token
    const meRes = await fetch(`${apiBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    const meBody = await meRes.json();
    assert.equal(meRes.status, 200);
    assert.equal(meBody.user.email, 'priya@example.com');

    // 6. Expired token -> 401
    const expiredToken = jwt.sign(
      { id: meBody.user.id },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expRes = await fetch(`${apiBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    const expBody = await expRes.json();
    assert.equal(expRes.status, 401);
    assert.match(expBody.message, /expired/i);
  });

  it('scrapes, lists with search/pagination, views, enforces owner-only access, and deletes records', async () => {
    // Register User A and User B
    const userARes = await fetch(`${apiBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User A',
        email: 'usera@example.com',
        password: 'password123',
      }),
    });
    const userA = await userARes.json();

    const userBRes = await fetch(`${apiBaseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User B',
        email: 'userb@example.com',
        password: 'password123',
      }),
    });
    const userB = await userBRes.json();

    // Invalid URL -> 400
    const badUrlRes = await fetch(`${apiBaseUrl}/api/scrape`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ url: 'not-a-valid-url' }),
    });
    assert.equal(badUrlRes.status, 400);

    // Non-HTML URL -> 400
    const jsonUrlRes = await fetch(`${apiBaseUrl}/api/scrape`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ url: `${targetBaseUrl}/json` }),
    });
    assert.equal(jsonUrlRes.status, 400);

    // Valid scrape -> 201
    const scrapeRes = await fetch(`${apiBaseUrl}/api/scrape`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ url: `${targetBaseUrl}/valid` }),
    });
    const scrapeBody = await scrapeRes.json();
    assert.equal(scrapeRes.status, 201);
    assert.equal(scrapeBody.record.title, 'Target Demo Page');
    assert.equal(scrapeBody.record.description, 'Demo description for scraper');
    assert.equal(scrapeBody.record.headings.length, 2);
    assert.equal(scrapeBody.record.links[0].href, `${targetBaseUrl}/next`);
    assert.equal(scrapeBody.record.images[0], `${targetBaseUrl}/pic.png`);

    const recordId = scrapeBody.record._id;

    // List with search
    const listRes = await fetch(`${apiBaseUrl}/api/scrape?search=Target&page=1&limit=5`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const listBody = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listBody.records.length, 1);
    assert.equal(listBody.pagination.total, 1);

    // User B tries to view or delete User A's record -> 403 Forbidden
    const forbidGet = await fetch(`${apiBaseUrl}/api/scrape/${recordId}`, {
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.equal(forbidGet.status, 403);

    const forbidDelete = await fetch(`${apiBaseUrl}/api/scrape/${recordId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.equal(forbidDelete.status, 403);

    // User A deletes record -> 200
    const delRes = await fetch(`${apiBaseUrl}/api/scrape/${recordId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(delRes.status, 200);

    // Verify deleted -> 404
    const afterDelRes = await fetch(`${apiBaseUrl}/api/scrape/${recordId}`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(afterDelRes.status, 404);
  });
});
