/**
 * useApi.js
 * ──────────
 * Generic hook for async API calls with loading / success / error states.
 *
 * Usage:
 *   const { data, loading, error, execute, reset } = useApi(predictEmotion);
 *   await execute(imageFile);
 *
 * Options:
 *   onSuccess(data)  — called after a successful response
 *   onError(err)     — called after a failed response
 *   immediate        — if true, calls execute() on mount (useful for GET endpoints)
 *   initialArgs      — args passed to the fn when immediate=true
 */

import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * @template T
 * @param {(...args: any[]) => Promise<T>} fn  The async service function to call
 * @param {{ onSuccess?, onError?, immediate?, initialArgs? }} [options]
 */
export function useApi(fn, options = {}) {
  const { onSuccess, onError, immediate = false, initialArgs = [] } = options;

  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(immediate);
  const [error,   setError]   = useState(null);

  // Keep callbacks in refs so they don't cause re-renders
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef   = useRef(onError);
  useEffect(() => { onSuccessRef.current = onSuccess; }, [onSuccess]);
  useEffect(() => { onErrorRef.current   = onError;   }, [onError]);

  // Track whether the component is still mounted
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const execute = useCallback(async (...args) => {
    setLoading(true);
    setError(null);

    try {
      const result = await fn(...args);
      if (!mountedRef.current) return result;
      // Treat backend { success: false } as an error so callers don't need to check
      if (result && result.success === false) {
        const msg = result.error || result.detail || 'Prediction failed';
        setError(msg);
        onErrorRef.current?.(new Error(msg));
        return result;
      }
      setData(result);
      onSuccessRef.current?.(result);
      return result;
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err.message || 'An unexpected error occurred';
      setError(msg);
      onErrorRef.current?.(err);
      throw err;   // re-throw so callers can also catch if needed
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [fn]);

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setLoading(false);
  }, []);

  // Fire immediately on mount if requested
  useEffect(() => {
    if (immediate) execute(...initialArgs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { data, loading, error, execute, reset };
}

/**
 * Convenience wrapper for endpoints that should re-fetch on an interval.
 *
 * @param {() => Promise<T>} fn
 * @param {number} intervalMs
 * @param {{ enabled? }} [options]
 */
export function usePolling(fn, intervalMs, options = {}) {
  const { enabled = true } = options;
  const api = useApi(fn, { immediate: enabled });

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => api.execute(), intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs, api.execute]);

  return api;
}
