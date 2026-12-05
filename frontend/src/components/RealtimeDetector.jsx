/**
 * RealtimeDetector — fixed
 *
 * Fixes applied:
 *  1. Predict ONLY when face_detected=true — no results shown for no-face frames
 *  2. Confidence threshold: < 50% → show "Uncertain" badge, hide detail card
 *  3. Majority-vote smoother over last 10 results (client-side stability)
 *  4. "No Face Detected" overlay replaces result card when face is absent
 *  5. Canvas overlay cleared immediately when no face is detected
 *  6. Faster interval default (1800ms) + skip if previous request still running
 */

import { useRef, useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Square, Zap, ScanFace, Loader2, AlertTriangle, UserX } from 'lucide-react';
import { saveToHistory } from '../utils/historyStorage';

const API = 'http://localhost:8000/analyze';
const CONFIDENCE_THRESHOLD = 50;    // % — below this = "Uncertain"
const SMOOTH_WINDOW = 10;    // majority vote over last N results

const EMOTION_COLORS = {
  Happy: '#22c55e', Sad: '#3b82f6', Angry: '#ef4444',
  Surprise: '#f59e0b', Neutral: '#94a3b8', Disgust: '#84cc16', Fear: '#8b5cf6',
};

// ── Majority-vote smoother (client-side) ──────────────────────────────────────
class MajorityVote {
  constructor(window = SMOOTH_WINDOW) {
    this.window = window;
    this.history = [];   // [{ emotion, confidence }]
  }
  push(emotion, confidence) {
    this.history.push({ emotion, confidence });
    if (this.history.length > this.window) this.history.shift();
  }
  result() {
    if (this.history.length === 0) return null;
    // Count votes per emotion
    const counts = {};
    this.history.forEach(h => { counts[h.emotion] = (counts[h.emotion] || 0) + 1; });
    const topEmotion = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    // Average confidence for the winning emotion
    const topConfs = this.history.filter(h => h.emotion === topEmotion).map(h => h.confidence);
    const avgConf = topConfs.reduce((s, c) => s + c, 0) / topConfs.length;
    return { emotion: topEmotion, confidence: avgConf };
  }
  clear() { this.history = []; }
}

// ── Canvas drawing ────────────────────────────────────────────────────────────
function clearOverlay(canvas) {
  if (!canvas) return;
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

/**
 * Map normalized face coords (0-1, relative to the CAPTURED frame)
 * to canvas pixel coords, accounting for:
 *  - object-fit: cover cropping (video may be cropped on display)
 *  - CSS mirroring (video is scaleX(-1))
 */
function mapBoxesToDisplay(faces, videoW, videoH, canvasW, canvasH) {
  if (!videoW || !videoH || !canvasW || !canvasH) return [];

  // object-fit: cover — compute the visible (uncropped) region of the frame
  const scale = Math.max(canvasW / videoW, canvasH / videoH);
  const dispW = videoW * scale;               // displayed width of full frame
  const dispH = videoH * scale;
  const cropX = (dispW - canvasW) / 2;        // cropped-out pixels on each side
  const cropY = (dispH - canvasH) / 2;

  return faces.map(face => {
    const n = face.face_coords_norm;
    if (!n) return null;
    // position in full-frame display space
    let x = n.x * dispW - cropX;
    const y = n.y * dispH - cropY;
    const w = n.w * dispW;
    const h = n.h * dispH;
    // mirrored: x' = canvasW - (x + w)
    x = canvasW - (x + w);
    if (x > canvasW || x + w < 0 || y > canvasH || y + h < 0) return null; // fully cropped
    return { x, y, w, h, face };
  }).filter(Boolean);
}

function drawResults(canvas, boxes) {
  if (!canvas || !boxes?.length) { clearOverlay(canvas); return; }

  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  boxes.forEach(({ x, y, w, h, face }) => {
    const col = face.uncertain ? '#94a3b8' : (EMOTION_COLORS[face.emotion] || '#4f8ef7');
    const cs = Math.min(w, h) * 0.18;

    // Bounding box
    ctx.shadowColor = col;
    ctx.shadowBlur = face.uncertain ? 0 : 10;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.9;
    ctx.strokeRect(x, y, w, h);

    // Corner brackets
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]
      .forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * cs, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * cs);
        ctx.stroke();
      });

    // Label pill
    const label = face.uncertain
      ? `Uncertain  ${face.confidence.toFixed(0)}%`
      : `${face.emotion}  ${face.confidence.toFixed(0)}%`;
    const fontSize = Math.max(11, Math.min(14, w * 0.12));
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    const tw = ctx.measureText(label).width;
    const ph = fontSize + 10;
    const lx = x;
    const ly = y - ph - 4;

    ctx.globalAlpha = 0.88;
    ctx.fillStyle = col;
    ctx.shadowBlur = face.uncertain ? 0 : 6;
    ctx.shadowColor = col;
    roundRect(ctx, lx, Math.max(0, ly), tw + 16, ph, 5);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.fillText(label, lx + 8, Math.max(fontSize, ly + fontSize + 2));
  });

  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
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

// ── Mini confidence ring ──────────────────────────────────────────────────────
function MiniRing({ value, color }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const off = circ - (value / 100) * circ;
  return (
    <svg width="56" height="56" style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(30,45,74,0.8)" strokeWidth="5" />
      <motion.circle cx="28" cy="28" r={r} fill="none"
        stroke={color} strokeWidth="5" strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: off }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        style={{ filter: `drop-shadow(0 0 4px ${color})` }}
      />
    </svg>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function RealtimeDetector({ interval = 1800, onResult }) {
  const videoRef = useRef(null);
  const captureRef = useRef(null);
  const overlayRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const smootherRef = useRef(new MajorityVote());

  const [running, setRunning] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);   // last API response
  const [smoothed, setSmoothed] = useState(null);   // majority-voted display result
  const [noFace, setNoFace] = useState(false);  // true when last frame had no face
  const [err, setErr] = useState(null);
  const [frameCount, setFrameCount] = useState(0);
  const [videoSize, setVideoSize] = useState(null);   // {w,h} native camera resolution
  const fpsRef = useRef({ count: 0, last: Date.now() });

  const syncOverlaySize = useCallback(() => {
    const v = videoRef.current, o = overlayRef.current;
    if (!v || !o) return;
    const W = Math.round(v.clientWidth * (window.devicePixelRatio || 1)) || v.clientWidth;
    const H = Math.round(v.clientHeight * (window.devicePixelRatio || 1)) || v.clientHeight;
    if (o.width !== W || o.height !== H) {
      o.width = W; o.height = H;
    }
  }, []);

  // ── Analyze one frame ───────────────────────────────────────────────────────
  const analyzeFrame = useCallback(async () => {
    const video = videoRef.current;
    const capture = captureRef.current;
    const overlay = overlayRef.current;
    if (!video || !capture || video.readyState < 2 || busyRef.current) return;

    busyRef.current = true;
    setAnalyzing(true);

    capture.width = video.videoWidth || 640;
    capture.height = video.videoHeight || 480;
    capture.getContext('2d').drawImage(video, 0, 0);

    // FPS
    fpsRef.current.count++;
    const now = Date.now();
    if (now - fpsRef.current.last >= 1000) {
      fpsRef.current = { count: 0, last: now };
    }

    try {
      const blob = await new Promise(res => capture.toBlob(res, 'image/jpeg', 0.82));
      const file = new File([blob], 'frame.jpg', { type: 'image/jpeg' });
      const form = new FormData();
      form.append('file', file);

      const resp = await fetch(API, { method: 'POST', body: form });
      if (!resp.ok) throw new Error(`Server error ${resp.status}`);
      const data = await resp.json();

      if (!data.success) return;

      // ── Record EVERY detection to persistent history (all emotions,
      //    including no-face frames) — non-blocking, failures ignored ──────
      saveToHistory(data, file, 'Live Camera').catch(() => { });

      // ── No face detected ────────────────────────────────────────────────
      if (!data.face_detected || data.total_faces === 0) {
        setNoFace(true);
        setResult(null);
        setSmoothed(null);
        smootherRef.current.clear();
        clearOverlay(overlay);
        return;
      }

      setNoFace(false);
      setFrameCount(n => n + 1);

      // ── Confidence threshold check ──────────────────────────────────────
      const uncertain = data.confidence < CONFIDENCE_THRESHOLD;

      // ── Majority-vote smoothing ─────────────────────────────────────────
      smootherRef.current.push(data.emotion, data.confidence);
      const voted = smootherRef.current.result();

      // Annotate faces with uncertain flag for canvas drawing
      const annotatedFaces = (data.faces || []).map(f => ({
        ...f,
        uncertain: f.confidence < CONFIDENCE_THRESHOLD,
      }));

      setResult(data);
      setSmoothed(voted);
      onResult?.(data);

      // Draw bounding boxes with cover-crop + mirror mapping
      syncOverlaySize();
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 480;
      const boxes = mapBoxesToDisplay(annotatedFaces, vw, vh, overlay.width, overlay.height);
      drawResults(overlay, boxes);

    } catch (e) {
      setErr(e.message);
    } finally {
      busyRef.current = false;
      setAnalyzing(false);
    }
  }, [onResult, syncOverlaySize]);

  // ── Start ───────────────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    setErr(null); setResult(null); setSmoothed(null); setNoFace(false);
    smootherRef.current.clear();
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

  useEffect(() => {
    if (!running || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = streamRef.current;
    video.onloadedmetadata = () => {
      video.play().catch(() => { });
      setVideoSize({ w: video.videoWidth, h: video.videoHeight });
      syncOverlaySize();
      timerRef.current = setInterval(analyzeFrame, interval);
    };
  }, [running, analyzeFrame, interval, syncOverlaySize]);

  // Keep overlay canvas sized correctly on window resize
  useEffect(() => {
    if (!running) return;
    const onResize = () => syncOverlaySize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [running, syncOverlaySize]);

  // ── Stop ────────────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    clearOverlay(overlayRef.current);
    smootherRef.current.clear();
    setRunning(false); setAnalyzing(false); setResult(null);
    setSmoothed(null); setNoFace(false);
    busyRef.current = false;
  }, []);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  const manualCapture = useCallback(() => {
    if (!busyRef.current) analyzeFrame();
  }, [analyzeFrame]);

  // Derive display values from smoothed majority vote
  const displayEmotion = smoothed?.emotion ?? result?.emotion ?? null;
  const displayConfidence = smoothed?.confidence ?? result?.confidence ?? 0;
  const isUncertain = displayConfidence < CONFIDENCE_THRESHOLD;
  const primaryColor = isUncertain ? '#94a3b8' : (EMOTION_COLORS[displayEmotion] || '#4f8ef7');
  const displayEmoji = result?.emoji ?? '🎭';

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">

      {/* Video card */}
      <div className="rounded-2xl overflow-hidden relative"
        style={{
          background: '#000',
          border: `1px solid ${running && !noFace ? primaryColor + '55' : 'rgba(30,45,74,0.8)'}`,
          transition: 'border-color 0.4s',
        }}>

        {/* Idle */}
        {!running && (
          <div className="flex flex-col items-center justify-center"
            style={{ minHeight: 340, background: 'var(--surface-base)' }}>
            <motion.div animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="flex items-center justify-center rounded-2xl mb-4"
              style={{ width: 72, height: 72, background: 'rgba(79,70,229,0.12)', border: '1px solid rgba(79,70,229,0.25)' }}>
              <Camera size={32} color="#4f46e5" />
            </motion.div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }}>
              Real-time Emotion Detection
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 20px', textAlign: 'center', maxWidth: 260 }}>
              Analyzes every {(interval / 1000).toFixed(1)}s · Only predicts on detected faces
            </p>
            {err && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl mb-4"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
                <AlertTriangle size={13} color="#ef4444" />
                <span style={{ fontSize: 12, color: '#f87171' }}>{err}</span>
              </div>
            )}
            <motion.button onClick={start} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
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
              style={{ width: '100%', display: 'block', maxHeight: 400, objectFit: 'cover', transform: 'scaleX(-1)' }} />

            <canvas ref={overlayRef}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />

            {/* Top HUD */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(8,12,20,0.85)', border: '1px solid rgba(34,197,94,0.3)', backdropFilter: 'blur(8px)' }}>
                <div className="relative" style={{ width: 7, height: 7 }}>
                  <div className="rounded-full w-full h-full" style={{ background: '#22c55e' }} />
                  <div className="absolute inset-0 rounded-full animate-ping" style={{ background: '#22c55e', opacity: 0.5 }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#22c55e' }}>LIVE</span>
                <span style={{ fontSize: 10, color: '#475569' }}>· {frameCount} frames</span>
              </div>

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

            {/* Bottom HUD — only shown when face detected AND not uncertain */}
            <AnimatePresence>
              {displayEmotion && !noFace && !isUncertain && (
                <motion.div
                  key={displayEmotion}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                  className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 py-3"
                  style={{ background: 'linear-gradient(to top, rgba(8,12,20,0.95) 0%, transparent 100%)', backdropFilter: 'blur(4px)' }}
                >
                  <div className="flex items-center gap-3">
                    <span style={{ fontSize: 28 }}>{displayEmoji}</span>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: primaryColor, letterSpacing: '-0.02em' }}>
                        {displayEmotion}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {result?.total_faces ?? 0} face{(result?.total_faces ?? 0) !== 1 ? 's' : ''} · smoothed
                      </div>
                    </div>
                  </div>
                  <div className="relative flex items-center justify-center" style={{ width: 56, height: 56 }}>
                    <MiniRing value={displayConfidence} color={primaryColor} />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#f1f5f9' }}>
                        {displayConfidence.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Uncertain badge */}
              {displayEmotion && !noFace && isUncertain && (
                <motion.div key="uncertain"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute bottom-0 left-0 right-0 flex items-center gap-3 px-4 py-3"
                  style={{ background: 'linear-gradient(to top, rgba(8,12,20,0.9) 0%, transparent 100%)' }}>
                  <AlertTriangle size={16} color="#f59e0b" />
                  <span style={{ fontSize: 13, color: '#fcd34d', fontWeight: 600 }}>
                    Uncertain — confidence too low ({displayConfidence.toFixed(0)}%)
                  </span>
                </motion.div>
              )}

              {/* No face overlay */}
              {noFace && (
                <motion.div key="noface"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute bottom-0 left-0 right-0 flex items-center gap-3 px-4 py-3"
                  style={{ background: 'linear-gradient(to top, rgba(8,12,20,0.9) 0%, transparent 100%)' }}>
                  <UserX size={16} color="#64748b" />
                  <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                    No Face Detected
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Controls */}
            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex items-center gap-3">
              <motion.button onClick={manualCapture} disabled={analyzing}
                whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
                className="flex items-center justify-center rounded-full"
                style={{
                  width: 52, height: 52, border: 'none',
                  cursor: analyzing ? 'not-allowed' : 'pointer',
                  background: analyzing ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg,#4f46e5,#7c3aed)',
                  boxShadow: '0 0 0 3px rgba(79,70,229,0.3)',
                }}>
                {analyzing
                  ? <Loader2 size={20} color="#fff" style={{ animation: 'spin 1s linear infinite' }} />
                  : <Zap size={20} color="#fff" />}
              </motion.button>
              <motion.button onClick={stop} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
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

      {/* Result detail card — hidden when no face or uncertain */}
      <AnimatePresence>
        {result && !noFace && !isUncertain && (
          <motion.div key="detail"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl p-4"
            style={{ background: 'var(--surface-raised)', border: `1px solid ${primaryColor}33` }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ScanFace size={14} color={primaryColor} />
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Latest Detection
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs"
                  style={{ background: 'rgba(34,197,94,0.12)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)', fontSize: 10 }}>
                  smoothed
                </span>
              </div>
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>Frame #{frameCount}</span>
            </div>

            <div className="flex flex-col gap-2">
              {Object.entries(result.probabilities)
                .sort((a, b) => b[1] - a[1])
                .map(([emotion, prob]) => {
                  const pct = (prob * 100).toFixed(0);
                  const col = EMOTION_COLORS[emotion] || '#94a3b8';
                  const isTop = emotion === displayEmotion;
                  return (
                    <div key={emotion} className="flex items-center gap-2">
                      <span style={{ fontSize: 11, width: 58, color: isTop ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: isTop ? 600 : 400 }}>
                        {emotion}
                      </span>
                      <div className="flex-1 rounded-full overflow-hidden" style={{ height: 4, background: 'rgba(30,45,74,0.8)' }}>
                        <motion.div className="h-full rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(pct, 100)}%` }}
                          transition={{ duration: 0.5, ease: 'easeOut' }}
                          style={{ background: col, boxShadow: isTop ? `0 0 6px ${col}60` : 'none' }}
                        />
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
                        {pct}%
                      </span>
                    </div>
                  );
                })}
            </div>
          </motion.div>
        )}

        {/* No-face card */}
        {noFace && running && (
          <motion.div key="noface-card"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl p-5 flex flex-col items-center justify-center text-center gap-2"
            style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}
          >
            <UserX size={28} color="var(--text-faint)" />
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', margin: 0 }}>
              No Face Detected
            </p>
            <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: 0 }}>
              Position your face in the frame · Ensure good lighting
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
