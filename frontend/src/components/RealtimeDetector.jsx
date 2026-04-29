/**
 * RealtimeDetector
 * ─────────────────
 * Streams webcam → captures a frame every `interval` ms → sends to /analyze
 * → draws face bounding boxes + emotion labels on a canvas overlay.
 *
 * Props:
 *   interval  – ms between auto-captures while running (default 2500)
 *   onResult  – called with each API result
 */

import { useRef, useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Square, Zap, ScanFace, Loader2, AlertTriangle } from 'lucide-react';

const API = 'http://localhost:8000/analyze';

const EMOTION_COLORS = {
  Happy: '#22c55e', Sad: '#3b82f6', Angry: '#ef4444',
  Surprise: '#f59e0b', Neutral: '#94a3b8', Disgust: '#84cc16', Fear: '#8b5cf6',
};

// ── Canvas drawing ────────────────────────────────────────────────────────────
function drawResults(canvas, faces, primaryColor) {
  const ctx = canvas.getContext('2d');
  const W   = canvas.width;
  const H   = canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (!faces || faces.length === 0) return;

  faces.forEach(face => {
    const norm = face.face_coords_norm;
    if (!norm) return;

    const x = norm.x * W;
    const y = norm.y * H;
    const w = norm.w * W;
    const h = norm.h * H;
    const col = EMOTION_COLORS[face.emotion] || '#4f8ef7';

    // Glow shadow
    ctx.shadowColor  = col;
    ctx.shadowBlur   = 12;

    // Bounding box
    ctx.strokeStyle  = col;
    ctx.lineWidth    = 2;
    ctx.globalAlpha  = 0.9;
    ctx.strokeRect(x, y, w, h);

    // Corner accents
    ctx.shadowBlur  = 0;
    ctx.lineWidth   = 3;
    const cs = Math.min(w, h) * 0.18;
    [
      [x,     y,      1,  1],
      [x + w, y,     -1,  1],
      [x,     y + h,  1, -1],
      [x + w, y + h, -1, -1],
    ].forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * cs, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * cs);
      ctx.stroke();
    });

    // Label pill background
    const label    = `${face.emotion}  ${face.confidence.toFixed(0)}%`;
    const fontSize = Math.max(11, Math.min(14, w * 0.12));
    ctx.font       = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    const tw       = ctx.measureText(label).width;
    const ph       = fontSize + 10;
    const pw       = tw + 16;
    const lx       = x;
    const ly       = y - ph - 4;

    ctx.globalAlpha = 0.88;
    ctx.fillStyle   = col;
    ctx.shadowBlur  = 8;
    ctx.shadowColor = col;
    roundRect(ctx, lx, Math.max(0, ly), pw, ph, 5);
    ctx.fill();

    // Label text
    ctx.shadowBlur  = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle   = '#fff';
    ctx.fillText(label, lx + 8, Math.max(fontSize, ly + fontSize + 2));
  });

  ctx.globalAlpha = 1;
  ctx.shadowBlur  = 0;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── Confidence mini-ring ──────────────────────────────────────────────────────
function MiniRing({ value, color }) {
  const r    = 22;
  const circ = 2 * Math.PI * r;
  const off  = circ - (value / 100) * circ;
  return (
    <svg width="56" height="56" style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(30,45,74,0.8)" strokeWidth="5" />
      <motion.circle cx="28" cy="28" r={r} fill="none"
        stroke={color} strokeWidth="5" strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: off }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        style={{ filter: `drop-shadow(0 0 4px ${color})` }}
      />
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function RealtimeDetector({ interval = 2500, onResult }) {
  const videoRef   = useRef(null);
  const captureRef = useRef(null);   // hidden canvas for frame grab
  const overlayRef = useRef(null);   // visible canvas for bbox overlay
  const streamRef  = useRef(null);
  const timerRef   = useRef(null);
  const busyRef    = useRef(false);  // prevent overlapping requests

  const [running,      setRunning]      = useState(false);
  const [analyzing,    setAnalyzing]    = useState(false);
  const [result,       setResult]       = useState(null);
  const [err,          setErr]          = useState(null);
  const [frameCount,   setFrameCount]   = useState(0);
  const [fps,          setFps]          = useState(0);
  const fpsRef = useRef({ count: 0, last: Date.now() });

  // ── Sync overlay canvas size to video ──────────────────────────────────────
  const syncOverlaySize = useCallback(() => {
    const v = videoRef.current;
    const o = overlayRef.current;
    if (!v || !o) return;
    if (o.width !== v.clientWidth || o.height !== v.clientHeight) {
      o.width  = v.clientWidth;
      o.height = v.clientHeight;
    }
  }, []);

  // ── Send one frame to /analyze ─────────────────────────────────────────────
  const analyzeFrame = useCallback(async () => {
    const video   = videoRef.current;
    const capture = captureRef.current;
    const overlay = overlayRef.current;
    if (!video || !capture || video.readyState < 2 || busyRef.current) return;

    busyRef.current = true;
    setAnalyzing(true);

    // Grab frame
    capture.width  = video.videoWidth  || 640;
    capture.height = video.videoHeight || 480;
    capture.getContext('2d').drawImage(video, 0, 0);

    // FPS counter
    fpsRef.current.count++;
    const now = Date.now();
    if (now - fpsRef.current.last >= 1000) {
      setFps(fpsRef.current.count);
      fpsRef.current = { count: 0, last: now };
    }

    try {
      const blob = await new Promise(res => capture.toBlob(res, 'image/jpeg', 0.85));
      const form = new FormData();
      form.append('file', new File([blob], 'frame.jpg', { type: 'image/jpeg' }));

      const resp = await fetch(API, { method: 'POST', body: form });
      if (!resp.ok) throw new Error(`Server error ${resp.status}`);
      const data = await resp.json();

      if (data.success) {
        setResult(data);
        setFrameCount(n => n + 1);
        onResult?.(data);
        syncOverlaySize();
        if (overlay) drawResults(overlay, data.faces, data.color);
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      busyRef.current = false;
      setAnalyzing(false);
    }
  }, [onResult, syncOverlaySize]);

  // ── Start camera ───────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    setErr(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setRunning(true);
    } catch {
      setErr('Camera access denied. Please allow camera permissions.');
    }
  }, []);

  // Attach stream after <video> mounts
  useEffect(() => {
    if (!running || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = streamRef.current;
    video.onloadedmetadata = () => {
      video.play().catch(() => {});
      syncOverlaySize();
      // Start auto-analyze loop
      timerRef.current = setInterval(analyzeFrame, interval);
    };
  }, [running, analyzeFrame, interval, syncOverlaySize]);

  // ── Stop camera ────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    if (overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d');
      ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
    }
    setRunning(false);
    setAnalyzing(false);
    busyRef.current = false;
  }, []);

  // Cleanup on unmount
  useEffect(() => () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  // Manual capture
  const manualCapture = useCallback(() => {
    if (!busyRef.current) analyzeFrame();
  }, [analyzeFrame]);

  const primaryColor = result ? (EMOTION_COLORS[result.emotion] || '#4f8ef7') : '#4f8ef7';

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">

      {/* ── Video card ── */}
      <div className="rounded-2xl overflow-hidden relative"
        style={{ background: '#000', border: `1px solid ${running ? primaryColor + '55' : 'rgba(30,45,74,0.8)'}`, transition: 'border-color 0.4s' }}>

        {/* Idle state */}
        {!running && (
          <div className="flex flex-col items-center justify-center"
            style={{ minHeight: 340, background: '#080c14' }}>
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="flex items-center justify-center rounded-2xl mb-4"
              style={{ width: 72, height: 72, background: 'rgba(79,70,229,0.12)', border: '1px solid rgba(79,70,229,0.25)' }}>
              <Camera size={32} color="#4f46e5" />
            </motion.div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#e2e8f0', margin: '0 0 6px' }}>
              Real-time Emotion Detection
            </h3>
            <p style={{ fontSize: 12, color: '#475569', margin: '0 0 20px', textAlign: 'center', maxWidth: 260 }}>
              Auto-analyzes every {interval / 1000}s. Face bounding boxes drawn live.
            </p>
            {err && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl mb-4"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
                <AlertTriangle size={13} color="#ef4444" />
                <span style={{ fontSize: 12, color: '#f87171' }}>{err}</span>
              </div>
            )}
            <motion.button onClick={start}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              className="flex items-center gap-2 rounded-xl font-semibold"
              style={{ padding: '12px 28px', fontSize: 14, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', color: '#fff', boxShadow: '0 4px 20px rgba(79,70,229,0.4)' }}>
              <Camera size={16} /> Start Detection
            </motion.button>
          </div>
        )}

        {/* Live feed */}
        {running && (
          <>
            <video ref={videoRef} autoPlay playsInline muted
              style={{ width: '100%', display: 'block', maxHeight: 400, objectFit: 'cover' }} />

            {/* Bbox overlay */}
            <canvas ref={overlayRef}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />

            {/* Top HUD */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              {/* Live badge */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(8,12,20,0.85)', border: '1px solid rgba(34,197,94,0.3)', backdropFilter: 'blur(8px)' }}>
                <div className="relative" style={{ width: 7, height: 7 }}>
                  <div className="rounded-full w-full h-full" style={{ background: '#22c55e' }} />
                  <div className="absolute inset-0 rounded-full animate-ping" style={{ background: '#22c55e', opacity: 0.5 }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#22c55e' }}>LIVE</span>
                <span style={{ fontSize: 10, color: '#475569' }}>· {frameCount} frames</span>
              </div>

              {/* Analyzing spinner */}
              <AnimatePresence>
                {analyzing && (
                  <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full"
                    style={{ background: 'rgba(8,12,20,0.85)', border: '1px solid rgba(99,102,241,0.3)', backdropFilter: 'blur(8px)' }}>
                    <Loader2 size={11} color="#818cf8" style={{ animation: 'spin 1s linear infinite' }} />
                    <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 600 }}>Analyzing…</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom HUD — emotion overlay */}
            <AnimatePresence>
              {result && (
                <motion.div
                  key={result.emotion + result.confidence}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 py-3"
                  style={{ background: 'linear-gradient(to top, rgba(8,12,20,0.95) 0%, transparent 100%)', backdropFilter: 'blur(4px)' }}
                >
                  <div className="flex items-center gap-3">
                    <span style={{ fontSize: 28 }}>{result.emoji}</span>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: primaryColor, letterSpacing: '-0.02em' }}>
                        {result.emotion}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {result.total_faces > 0 ? `${result.total_faces} face${result.total_faces > 1 ? 's' : ''} detected` : 'No face detected'}
                      </div>
                    </div>
                  </div>
                  <div className="relative flex items-center justify-center" style={{ width: 56, height: 56 }}>
                    <MiniRing value={result.confidence} color={primaryColor} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#f1f5f9' }}>
                        {result.confidence.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Controls */}
            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex items-center gap-3">
              {/* Manual capture */}
              <motion.button onClick={manualCapture} disabled={analyzing}
                whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
                className="flex items-center justify-center rounded-full"
                style={{
                  width: 52, height: 52, border: 'none', cursor: analyzing ? 'not-allowed' : 'pointer',
                  background: analyzing ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg,#4f46e5,#7c3aed)',
                  boxShadow: '0 0 0 3px rgba(79,70,229,0.3)',
                }}>
                {analyzing
                  ? <Loader2 size={20} color="#fff" style={{ animation: 'spin 1s linear infinite' }} />
                  : <Zap size={20} color="#fff" />
                }
              </motion.button>

              {/* Stop */}
              <motion.button onClick={stop}
                whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
                className="flex items-center justify-center rounded-full"
                style={{ width: 40, height: 40, border: '1px solid rgba(239,68,68,0.3)', cursor: 'pointer', background: 'rgba(239,68,68,0.12)' }}>
                <Square size={14} color="#ef4444" fill="#ef4444" />
              </motion.button>
            </div>
          </>
        )}
      </div>

      {/* Hidden capture canvas */}
      <canvas ref={captureRef} style={{ display: 'none' }} />

      {/* ── Result detail card ── */}
      <AnimatePresence>
        {result && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl p-4"
            style={{ background: '#0d1117', border: `1px solid ${primaryColor}33` }}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ScanFace size={14} color={primaryColor} />
                <span style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0' }}>Latest Detection</span>
              </div>
              <span style={{ fontSize: 10, color: '#334155' }}>Frame #{frameCount}</span>
            </div>

            {/* Probability bars */}
            <div className="flex flex-col gap-2">
              {Object.entries(result.probabilities)
                .sort((a, b) => b[1] - a[1])
                .map(([emotion, prob]) => {
                  const pct = (prob * 100).toFixed(0);
                  const col = EMOTION_COLORS[emotion] || '#94a3b8';
                  const isTop = emotion === result.emotion;
                  return (
                    <div key={emotion} className="flex items-center gap-2">
                      <span style={{ fontSize: 11, width: 58, color: isTop ? '#e2e8f0' : '#475569', fontWeight: isTop ? 600 : 400 }}>
                        {emotion}
                      </span>
                      <div className="flex-1 rounded-full overflow-hidden" style={{ height: 4, background: 'rgba(30,45,74,0.8)' }}>
                        <motion.div
                          className="h-full rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(pct, 100)}%` }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                          style={{ background: col, boxShadow: isTop ? `0 0 6px ${col}60` : 'none' }}
                        />
                      </div>
                      <span style={{ fontSize: 10, color: '#475569', width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
                        {pct}%
                      </span>
                    </div>
                  );
                })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
