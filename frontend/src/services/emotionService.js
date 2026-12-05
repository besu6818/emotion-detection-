/**
 * emotionService.js
 * ──────────────────
 * All backend endpoint calls in one place.
 * Components import named functions — never raw axios/fetch.
 *
 * Endpoints:
 *   GET  /health      → { status, model }
 *   POST /predict     → full prediction (image upload)
 *   POST /analyze     → real-time prediction with normalised face coords
 *   GET  /analytics   → aggregated dashboard data
 */

import apiClient from './apiClient';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build a FormData object with the image file attached as 'file'.
 * Accepts File, Blob, data-URL string, http(s) URL string, or blob: URL.
 * Non-image values (e.g. an accidental MouseEvent) are rejected clearly.
 */
async function buildImageForm(image) {
  let file;
  if (image instanceof File) {
    file = image;
  } else if (image instanceof Blob) {
    file = new File([image], 'image.jpg', { type: image.type || 'image/jpeg' });
  } else if (typeof image === 'string' && (image.startsWith('data:') || image.startsWith('blob:') || image.startsWith('http'))) {
    // data-URL / blob-URL / http-URL → Blob → File
    const res = await fetch(image);
    const blob = await res.blob();
    file = new File([blob], 'capture.jpg', { type: blob.type || 'image/jpeg' });
  } else {
    throw new TypeError(
      `Unsupported image value (type: ${typeof image}). ` +
      'Upload an image first, then click Analyze.'
    );
  }

  const form = new FormData();
  form.append('file', file);
  return form;
}

// ── Health check ──────────────────────────────────────────────────────────────

/**
 * Ping the backend health endpoint.
 * Returns { online: boolean, model: string|null, latencyMs: number }
 */
export async function checkHealth() {
  try {
    const res = await apiClient.get('/health', { timeout: 4000 });
    return {
      online: true,
      model: res.data?.model ?? null,
      latencyMs: res.latencyMs ?? null,
    };
  } catch {
    return { online: false, model: null, latencyMs: null };
  }
}

// ── /predict ──────────────────────────────────────────────────────────────────

/**
 * Upload an image for full emotion prediction.
 *
 * @param {File|Blob|string} image
 * @returns {Promise<PredictResult>}
 *
 * PredictResult shape:
 * {
 *   success:       boolean
 *   emotion:       string
 *   emoji:         string
 *   color:         string   (hex)
 *   confidence:    number   (0-100)
 *   probabilities: Record<string, number>
 *   face_detected: boolean
 *   total_faces:   number
 *   faces:         FaceResult[]
 *   face_coords:   { x, y, w, h } | null
 *   image_shape:   { width, height }
 * }
 */
export async function predictEmotion(image) {
  const form = await buildImageForm(image);
  const res = await apiClient.post('/predict', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

// ── /analyze ──────────────────────────────────────────────────────────────────

/**
 * Real-time analysis — same as /predict but face coords are normalised
 * to 0-1 range so the frontend can scale them to any display size.
 *
 * @param {File|Blob|string} image
 * @returns {Promise<AnalyzeResult>}
 *
 * AnalyzeResult extends PredictResult with:
 * {
 *   face_coords_norm: { x, y, w, h } | null   (0-1 range)
 *   faces[].face_coords_norm: { x, y, w, h }
 * }
 */
export async function analyzeFrame(image) {
  const form = await buildImageForm(image);
  const res = await apiClient.post('/analyze', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

// ── /analytics ────────────────────────────────────────────────────────────────

/**
 * Fetch aggregated analytics data for the dashboard.
 *
 * @returns {Promise<AnalyticsData>}
 *
 * AnalyticsData shape:
 * {
 *   distribution:      { emotion, count, color, emoji }[]
 *   confidence_series: { index, label, confidence, emotion }[]
 *   daily_detections:  { date, total, ...emotionCounts }[]
 *   summary: {
 *     total_analyses, avg_confidence,
 *     top_emotion, top_emoji,
 *     week_total, week_delta_pct
 *   }
 *   emotions: string[]
 *   colors:   Record<string, string>
 *   emojis:   Record<string, string>
 * }
 */
export async function fetchAnalytics() {
  const res = await apiClient.get('/analytics');
  return res.data;
}
