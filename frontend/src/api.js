/**
 * api.js — backwards-compatibility re-export layer
 * ──────────────────────────────────────────────────
 * All existing pages import { predictEmotion } from './api' — this file
 * keeps those imports working while the real logic lives in the service layer.
 *
 * New code should import directly from:
 *   import { predictEmotion, analyzeFrame, fetchAnalytics } from './services/emotionService'
 *   import apiClient from './services/apiClient'
 */

export { predictEmotion, analyzeFrame, fetchAnalytics } from './services/emotionService';
export { default as apiClient }                         from './services/apiClient';
export { BASE_URL }                                     from './services/apiClient';
