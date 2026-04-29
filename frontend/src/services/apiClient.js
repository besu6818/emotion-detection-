/**
 * apiClient.js
 * ─────────────
 * Central axios instance for all backend communication.
 *
 * Responsibilities:
 *   - Base URL from env (VITE_API_URL) with localhost fallback
 *   - Request interceptor: injects request ID + timestamp for tracing
 *   - Response interceptor: normalises error shape so callers always
 *     receive { message, status, code } regardless of server format
 *   - Automatic retry (up to 2 times) on network errors and 5xx responses
 *     with exponential back-off — skipped for file uploads to avoid
 *     sending the same multipart body multiple times
 */

import axios from 'axios';

// ── Config ────────────────────────────────────────────────────────────────────
export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const TIMEOUT_MS      = 30_000;   // 30 s — generous for model inference
const MAX_RETRIES     = 2;
const RETRY_DELAY_MS  = 600;      // doubles each attempt

// ── Instance ──────────────────────────────────────────────────────────────────
const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

// ── Request interceptor ───────────────────────────────────────────────────────
apiClient.interceptors.request.use(config => {
  // Attach a unique request ID so server logs can be correlated
  config.headers['X-Request-ID'] = crypto.randomUUID?.() ?? Date.now().toString(36);
  config.metadata = { startTime: Date.now() };
  return config;
});

// ── Response interceptor ──────────────────────────────────────────────────────
apiClient.interceptors.response.use(
  response => {
    // Attach latency for debugging
    if (response.config.metadata) {
      response.latencyMs = Date.now() - response.config.metadata.startTime;
    }
    return response;
  },
  async error => {
    const config = error.config || {};

    // ── Normalise error message ──────────────────────────────────────────────
    let message = 'An unexpected error occurred.';
    let status  = null;
    let code    = 'UNKNOWN';

    if (error.response) {
      status  = error.response.status;
      const d = error.response.data;
      message = d?.error || d?.detail || d?.message || `Server error (${status})`;
      code    = `HTTP_${status}`;
    } else if (error.request) {
      message = 'Cannot reach the backend. Make sure the server is running on port 8000.';
      code    = 'NETWORK_ERROR';
    } else if (error.code === 'ECONNABORTED') {
      message = 'Request timed out. The model may still be loading — try again.';
      code    = 'TIMEOUT';
    }

    // ── Retry logic ──────────────────────────────────────────────────────────
    // Don't retry file uploads (multipart bodies can't be re-sent reliably)
    const isUpload   = config.headers?.['Content-Type']?.includes('multipart');
    const retryCount = config._retryCount ?? 0;
    const shouldRetry =
      !isUpload &&
      retryCount < MAX_RETRIES &&
      (code === 'NETWORK_ERROR' || code === 'TIMEOUT' || (status >= 500 && status < 600));

    if (shouldRetry) {
      config._retryCount = retryCount + 1;
      const delay = RETRY_DELAY_MS * 2 ** retryCount;
      await new Promise(r => setTimeout(r, delay));
      return apiClient(config);
    }

    // Attach normalised fields so callers don't need to inspect error.response
    error.message    = message;
    error.statusCode = status;
    error.errorCode  = code;
    return Promise.reject(error);
  },
);

export default apiClient;
