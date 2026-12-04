import axios from 'axios';

// Vite exposes env vars prefixed with VITE_ at build time.
// IMPORTANT: VITE_API_BASE_URL must be the backend origin WITHOUT "/api"
// because all API paths below start with "/api/...".
const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'webscraper_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000, // Allow enough time for scraping external websites + Render cold start
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT Bearer token to every outgoing request if present
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle expired/invalid tokens globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';

    // Do not clear/redirect on login or register 401 errors (e.g., wrong password)
    const isAuthAttempt =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/register');

    if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new Event('auth:expired'));
    }

    return Promise.reject(error);
  }
);

/**
 * Helper to extract a user-friendly error message from Axios errors.
 */
export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.code === 'ECONNABORTED') {
    return 'Request timed out. If the server is waking up on Render, please retry in a moment.';
  }
  if (error.request) {
    return 'Unable to reach the server. Please check your internet connection or API URL.';
  }
  return error.message || fallback;
};

export default api;
