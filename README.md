# Web Scraper MERN Application

**Live Demo:** [View Website](https://web-scraper-mern.onrender.com)

A full-stack **MERN (MongoDB, Express.js, React.js, Node.js)** web scraping application built for **Web Application Projects with React (CSE 3395)**. Authenticated users can submit any HTTP/HTTPS webpage URL to extract structured metadata—page title, meta description, headings (`h1`–`h3`), resolved links, and deduplicated image URLs—persist results to MongoDB Atlas or local MongoDB, search/paginate saved records, inspect full details, and delete records.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Folder Structure](#project-folder-structure)
- [MongoDB Database Design](#mongodb-database-design)
- [API Endpoints](#api-endpoints)
- [Local Installation & Setup](#local-installation--setup)
- [Environment Variables](#environment-variables)
- [Cloud Deployment (Render + MongoDB Atlas)](#cloud-deployment-render--mongodb-atlas)

---

## Features

- **JWT Authentication & Security:**
  - User registration and login with `bcryptjs` password hashing and signed JWT tokens.
  - Protected backend routes (`Authorization: Bearer <token>`) and frontend `ProtectedRoute` wrapper.
  - Automatic session verification (`/api/auth/me`) and global handling for expired/invalid tokens.
- **HTML Scraping (`axios` + `cheerio`):**
  - Extracts page `<title>` (with `og:title` fallback), meta description (with `og:description` fallback), `h1`–`h3` headings, anchor links (`text` + resolved `href`), and deduplicated image URLs.
  - Resolves relative URLs against the final redirected page URL and filters out unsafe schemes (`javascript:`, `mailto:`, `tel:`, `data:`).
  - Strict TLS/HTTPS certificate verification (`rejectUnauthorized: true`) via [backend/utils/tlsAgent.js](backend/utils/tlsAgent.js) combining Node.js bundled Mozilla NSS root CAs, system CAs, and optional `NODE_EXTRA_CA_CERTS`.
- **Dashboard & Record Management:**
  - URL submission form with validation and quick-test sample URLs.
  - Search by title, URL, or description with server-side pagination (`page` and `limit`).
  - Dedicated Record Details view with tabbed inspection for **Headings**, **Filterable Links**, and **Image Previews**.
  - Owner-only access control (`403 Forbidden` if another user attempts to read or delete a record).
- **Robust Error Handling:**
  - Normalized JSON error responses for invalid URLs, unreachable hosts, timeouts (`504`), SSL/TLS verification errors (`502`), non-HTML responses (`400`), duplicate email (`409`), invalid credentials (`401`), and invalid MongoDB ObjectIds (`400`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18 (`^18.3.1`), Vite (`^6.0.11`), React Router (`^7.1.5`), Axios (`^1.7.9`), CSS3 |
| **Backend** | Node.js, Express.js (`^4.21.2`), CORS (`^2.8.5`), dotenv (`^16.4.7`) |
| **Database** | MongoDB / MongoDB Atlas with Mongoose (`^8.9.5`) |
| **Authentication** | JSON Web Tokens (`jsonwebtoken ^9.0.2`), `bcryptjs ^2.4.3` |
| **Web Scraping** | `axios ^1.7.9`, `cheerio ^1.0.0` |
| **Testing** | Node.js built-in test runner (`node --test tests/*.test.js`) |

---

## Project Folder Structure

```text
Web-Scraper-MERN/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── app.js                      # Express app, CORS, routes, error middleware
│   ├── server.js                   # Entry point (loads .env, connects DB, starts server)
│   ├── config/
│   │   └── db.js                   # Mongoose connection (dbName: "webscraper")
│   ├── models/
│   │   ├── User.js                 # User schema with bcrypt pre-save hashing
│   │   └── ScrapedData.js          # ScrapedData schema (collection: "scraped_data")
│   ├── controllers/
│   │   ├── authController.js       # register, login, getMe
│   │   └── scrapeController.js     # create, list (search/pagination), getById, delete
│   ├── routes/
│   │   ├── authRoutes.js           # /api/auth/*
│   │   └── scrapeRoutes.js         # /api/scrape/*
│   ├── middleware/
│   │   ├── authMiddleware.js       # Bearer JWT verification
│   │   └── errorMiddleware.js      # 404 & centralized error handler
│   ├── utils/
│   │   ├── generateToken.js        # JWT signing helper
│   │   ├── scraper.js              # Axios fetcher & Cheerio HTML parser
│   │   ├── tlsAgent.js             # Verified HTTPS agent + NODE_EXTRA_CA_CERTS support
│   │   └── validators.js           # URL, email, and relative URL resolution helpers
│   └── tests/
│       └── api.test.js             # Unit & REST API integration tests
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── public/
    │   └── _redirects              # Render Static Site SPA fallback rule
    └── src/
        ├── App.jsx                 # Routes and AuthProvider setup
        ├── main.jsx
        ├── index.css               # Responsive application styles
        ├── context/
        │   └── AuthContext.jsx     # Auth state, token persistence, session check
        ├── services/
        │   └── api.js              # Axios instance with VITE_API_BASE_URL & interceptors
        ├── components/
        │   ├── Navbar.jsx
        │   └── ProtectedRoute.jsx
        └── pages/
            ├── Login.jsx
            ├── Register.jsx
            ├── Dashboard.jsx       # Scrape form, search, pagination, records grid
            └── RecordDetails.jsx   # Headings, filterable links, and images tabs
```

---

## MongoDB Database Design

- **Database Name:** `webscraper` (configured explicitly in `backend/config/db.js` via `dbName: 'webscraper'`).
- **Collections:**

### 1. `users` (`backend/models/User.js`)

| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated primary key |
| `name` | `String` | Required, trimmed, `minlength: 2`, `maxlength: 60` |
| `email` | `String` | Required, unique, lowercase, trimmed, email regex validated |
| `password` | `String` | Required, `minlength: 6`, `select: false`, hashed via `bcryptjs` pre-save hook |
| `createdAt` | `Date` | Defaults to `Date.now` |

### 2. `scraped_data` (`backend/models/ScrapedData.js`)

Configured explicitly with `{ collection: 'scraped_data' }`:

| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated primary key |
| `user` | `ObjectId` | Ref `'User'`, required, indexed |
| `url` | `String` | Required, trimmed, validated HTTP/HTTPS URL |
| `title` | `String` | Trimmed, defaults to `'No title found'` |
| `description` | `String` | Trimmed, defaults to `'No meta description found'` |
| `headings` | `Array<{ level, text }>` | `level` enum: `'h1' \| 'h2' \| 'h3'` |
| `links` | `Array<{ text, href }>` | Anchor text + resolved HTTP/HTTPS URL |
| `images` | `Array<String>` | Deduplicated resolved image URLs |
| `createdAt` | `Date` | Defaults to `Date.now` |

---

## API Endpoints

### Health & Info

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | API status message |
| `GET` | `/api/health` | Public | Health check (`{ success: true, status: "OK" }`) |

### Authentication (`/api/auth`)

| Method | Endpoint | Access | Request Body / Params | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` | Register user, returns JWT & user |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | Authenticate user, returns JWT & user |
| `GET` | `/api/auth/me` | Protected | Header: `Authorization: Bearer <token>` | Get current user profile |

### Scraping & Records (`/api/scrape`)

All `/api/scrape` endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Request Body / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/scrape` | Protected | `{ url }` | Scrape target URL and save to `scraped_data` |
| `GET` | `/api/scrape` | Protected | `?search=&page=1&limit=6` | List logged-in user's records (paginated) |
| `GET` | `/api/scrape/:id` | Owner | URL param `:id` | Get a single scraped record |
| `DELETE` | `/api/scrape/:id` | Owner | URL param `:id` | Delete a scraped record |

---

## Local Installation & Setup

### Prerequisites
- **Node.js** (v18+ recommended) and **npm**
- **MongoDB** (local `mongod` on port `27017` or a free **MongoDB Atlas** cluster)

### 1. Clone the Repository
```bash
git clone https://github.com/sambitsauravji-cmd/Web-Scraper-MERN.git
cd Web-Scraper-MERN
```

### 2. Setup Backend
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` with your MongoDB URI and a strong `JWT_SECRET`.
> **macOS Note:** macOS Control Center (AirPlay Receiver) often reserves port `5000`. If you encounter port conflicts locally, set `PORT=5001` in `backend/.env` and `VITE_API_BASE_URL=http://localhost:5001` in `frontend/.env`.

Start the backend server:
```bash
npm run dev
```

### 3. Setup Frontend
Open a second terminal:
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Run Tests & Production Build Check
```bash
# Backend unit & API tests
cd backend && npm test

# Frontend production build
cd frontend && npm run build
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | Express server port (`Render` provides this automatically) | `5000` |
| `NODE_ENV` | Environment mode (`development` \| `production`) | `development` |
| `MONGODB_URI` | Local MongoDB or MongoDB Atlas connection string | `mongodb://localhost:27017/webscraper` |
| `JWT_SECRET` | Secret key used to sign JWT tokens | `your_long_random_secret_key` |
| `JWT_EXPIRE` | Token lifetime | `7d` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS (comma-separated) | `http://localhost:5173` |
| `NODE_EXTRA_CA_CERTS` | Optional PEM path for corporate proxy / custom root CAs | `/path/to/custom-ca.pem` |

### Frontend (`frontend/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Backend base origin **without** trailing slash or `/api` | `http://localhost:5000` |

> **Important:** `frontend/src/services/api.js` already prefixes all requests with `/api/...` (e.g., `/api/auth/login`). Do **not** append `/api` to `VITE_API_BASE_URL`.

---

## Cloud Deployment (Render + MongoDB Atlas)

Deploy in this order: **MongoDB Atlas $\rightarrow$ Render Backend $\rightarrow$ Render Frontend $\rightarrow$ Update Backend `CLIENT_URL`**.

### 1. MongoDB Atlas Setup
1. Create a free **M0** cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user with **Read and write to any database** permissions.
3. Under **Network Access**, add `0.0.0.0/0` so Render's dynamic IPs can connect.
4. Copy the Node.js driver connection string and include `/webscraper` before the query parameters:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/webscraper?retryWrites=true&w=majority
   ```

### 2. Deploy Backend (Render Web Service)
1. On [Render](https://render.com), click **New + $\rightarrow$ Web Service** and connect `Web-Scraper-MERN`.
2. Configure:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRE=7d`, and `CLIENT_URL` (temporarily `http://localhost:5173`). Do not hardcode `PORT`; Render injects `process.env.PORT`.
4. Deploy and copy your live backend URL (e.g., `https://your-backend.onrender.com`).

### 3. Deploy Frontend (Render Static Site)
1. On Render, click **New + $\rightarrow$ Static Site** and connect the same repository.
2. Configure:
   - **Root Directory:** `frontend`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
3. Add environment variable:
   - `VITE_API_BASE_URL=https://your-backend.onrender.com` *(no `/api` suffix)*
   > Vite embeds `VITE_*` variables at build time—whenever you change `VITE_API_BASE_URL`, redeploy the Static Site (**Clear build cache & deploy**).
4. Under **Redirects/Rewrites**, add the SPA rewrite rule (`frontend/public/_redirects` is also included):
   - **Source:** `/*` $\rightarrow$ **Destination:** `/index.html` $\rightarrow$ **Action:** `Rewrite`
5. Deploy and copy your live frontend URL (e.g., `https://your-frontend.onrender.com`).

### 4. Final CORS Update on Backend
1. Return to your Render **Backend Web Service $\rightarrow$ Environment**.
2. Update `CLIENT_URL` to your live frontend URL (`https://your-frontend.onrender.com`, no trailing slash).
3. Save changes to trigger a backend redeploy, then verify registration, login, scraping, record retrieval, and deletion on the live site.
