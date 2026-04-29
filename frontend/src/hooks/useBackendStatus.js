/**
 * useBackendStatus.js
 * ────────────────────
 * Polls /health every `interval` ms and exposes a clean status object.
 *
 * Returns:
 * {
 *   status:    'checking' | 'online' | 'offline'
 *   latencyMs: number | null
 *   model:     string | null
 *   lastCheck: Date | null
 *   refresh:   () => void   — trigger an immediate re-check
 * }
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { checkHealth } from '../services/emotionService';

const DEFAULT_INTERVAL = 12_000;   // 12 s

export function useBackendStatus(intervalMs = DEFAULT_INTERVAL) {
  const [status,    setStatus]    = useState('checking');
  const [latencyMs, setLatencyMs] = useState(null);
  const [model,     setModel]     = useState(null);
  const [lastCheck, setLastCheck] = useState(null);
  const timerRef = useRef(null);

  const check = useCallback(async () => {
    const result = await checkHealth();
    setStatus(result.online ? 'online' : 'offline');
    setLatencyMs(result.latencyMs);
    setModel(result.model);
    setLastCheck(new Date());
  }, []);

  useEffect(() => {
    check();
    timerRef.current = setInterval(check, intervalMs);
    return () => clearInterval(timerRef.current);
  }, [check, intervalMs]);

  return { status, latencyMs, model, lastCheck, refresh: check };
}
