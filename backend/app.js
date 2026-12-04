const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const scrapeRoutes = require('./routes/scrapeRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Parse comma-separated allowed origins from CLIENT_URL
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, Postman, Render health checks) with no Origin header
      if (!origin) {
        return callback(null, true);
      }
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      const corsError = new Error(`CORS blocked for origin: ${origin}`);
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Parse incoming JSON payloads
app.use(express.json({ limit: '1mb' }));

// Health-check endpoint (used by Render and uptime monitors)
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'OK',
    service: 'web-scraper-api',
    timestamp: new Date().toISOString(),
  });
});

// Root informational route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Web Scraper MERN API is running.',
    health: '/api/health',
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/scrape', scrapeRoutes);

// 404 and Global Error Middleware
app.use(notFound);
app.use(errorHandler);

module.exports = app;
