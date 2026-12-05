import { useRef, useState, useCallback, useEffect } from 'react';
import { Camera, X, Circle, RotateCcw, ScanFace } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function WebcamCapture({ onCapture, onClear, capturedImage }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);  // hidden – capture
  const overlayRef = useRef(null);  // visible – scan overlay
  const rafRef = useRef(null);
  const streamRef = useRef(null);

  const [streaming, setStreaming] = useState(false);
  const [err, setErr] = useState(null);
  const [faceDetected, setFaceDetected] = useState(false);

  // ── Scan overlay loop ─────────────────────────────────────────────────────
  const drawOverlay = useCallback(() => {
    const video = videoRef.current;
    const overlay = overlayRef.current;

    if (!video || !overlay || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(drawOverlay);
      return;
    }

    const W = video.videoWidth || 640;
    const H = video.videoHeight || 480;
    if (overlay.width !== W) overlay.width = W;
    if (overlay.height !== H) overlay.height = H;

    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    // Skin-tone heuristic on centre crop (works in low light with relaxed thresholds)
    const sw = Math.floor(W * 0.5), sh = Math.floor(H * 0.6);
    const sx = Math.floor((W - sw) / 2), sy = Math.floor((H - sh) / 2);
    const tmp = document.createElement('canvas');
    tmp.width = sw; tmp.height = sh;
    const tc = tmp.getContext('2d');
    tc.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
    const px = tc.getImageData(0, 0, sw, sh).data;

    let bright = 0, skin = 0;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      bright += (r + g + b) / 3;
      // Relaxed skin heuristic — works for darker skin & low light
      if (r > 40 && g > 20 && b > 10 && r > b && r - g > 5) skin++;
    }
    const total = px.length / 4;
    const detected = (bright / total) > 10 && (skin / total) > 0.04;
    setFaceDetected(detected);

    // Guide box
    const bw = Math.floor(W * 0.5), bh = Math.floor(H * 0.65);
    const bx = Math.floor((W - bw) / 2), by = Math.floor((H - bh) / 2);
    const col = detected ? '#22c55e' : '#4f8ef7';
    const cs = 20;

    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.9;

    // Corner brackets
    [
      [bx, by, 1, 1],
      [bx + bw, by, -1, 1],
      [bx, by + bh, 1, -1],
      [bx + bw, by + bh, -1, -1],
    ].forEach(([x, y, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * cs, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * cs);
      ctx.stroke();
    });

    // Animated scan line
    const scanY = by + ((Date.now() % 2000) / 2000) * bh;
    const g = ctx.createLinearGradient(bx, scanY - 8, bx, scanY + 8);
    g.addColorStop(0, 'rgba(79,142,247,0)');
    g.addColorStop(0.5, col + 'bb');
    g.addColorStop(1, 'rgba(79,142,247,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(bx, scanY - 8, bw, 16);

    ctx.globalAlpha = 1;
    rafRef.current = requestAnimationFrame(drawOverlay);
  }, []);

  // ── Attach stream AFTER <video> is mounted (fixes the null ref bug) ───────
  useEffect(() => {
    if (!streaming || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = streamRef.current;
    video.onloadedmetadata = () => {
      video.play().catch(() => { });
      rafRef.current = requestAnimationFrame(drawOverlay);
    };
  }, [streaming, drawOverlay]);

  // ── Start ─────────────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    setErr(null);
    setFaceDetected(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setStreaming(true); // mount <video> first; useEffect above attaches stream
    } catch {
      setErr('Camera access denied. Please allow camera permissions and try again.');
    }
  }, []);

  // ── Stop ──────────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreaming(false);
    setFaceDetected(false);
  }, []);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  // ── Capture ───────────────────────────────────────────────────────────────
  const capture = useCallback(() => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c || v.readyState < 2) return;
    const W = v.videoWidth, H = v.videoHeight;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    // Flip horizontally so saved image matches natural orientation (backend uses it)
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    c.toBlob(blob => {
      if (blob) {
        onCapture(new File([blob], 'webcam.jpg', { type: 'image/jpeg' }), c.toDataURL('image/jpeg'));
        stop();
      }
    }, 'image/jpeg', 0.95);
  }, [onCapture, stop]);

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div>
      <AnimatePresence mode="wait">

        {/* IDLE */}
        {!capturedImage && !streaming && (
          <motion.div key="idle"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{
              border: '2px dashed #1e2d4a', borderRadius: 10, minHeight: 240,
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', background: '#0f1520'
            }}
          >
            <div style={{
              width: 52, height: 52, borderRadius: 12, background: '#1a2540',
              display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12
            }}>
              <Camera size={22} color="#4f8ef7" />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0', marginBottom: 4 }}>Use Webcam</div>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Capture a photo with your camera</div>
            {err && (
              <div style={{
                fontSize: 12, color: '#ef4444', marginBottom: 10,
                textAlign: 'center', maxWidth: 260, padding: '0 12px'
              }}>
                {err}
              </div>
            )}
            <button onClick={start}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: 'linear-gradient(90deg,#4f46e5,#7c3aed)', color: '#fff',
                fontSize: 13, fontWeight: 600, padding: '8px 18px',
                borderRadius: 8, border: 'none', cursor: 'pointer'
              }}>
              <Camera size={14} /> Start Camera
            </button>
          </motion.div>
        )}

        {/* STREAMING */}
        {streaming && (
          <motion.div key="stream"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{
              position: 'relative', borderRadius: 10, overflow: 'hidden',
              border: `1px solid ${faceDetected ? '#22c55e' : '#1e2d4a'}`,
              background: '#000', minHeight: 240, transition: 'border-color 0.3s'
            }}
          >
            <video ref={videoRef} autoPlay playsInline muted
              style={{ width: '100%', height: 260, objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }} />

            <canvas ref={overlayRef}
              style={{
                position: 'absolute', top: 0, left: 0,
                width: '100%', height: '100%', pointerEvents: 'none'
              }} />

            {/* Face badge */}
            <div style={{
              position: 'absolute', top: 10, left: 10,
              display: 'flex', alignItems: 'center', gap: 5,
              background: faceDetected ? 'rgba(34,197,94,0.15)' : 'rgba(15,21,32,0.85)',
              border: `1px solid ${faceDetected ? '#22c55e' : '#1e2d4a'}`,
              borderRadius: 20, padding: '4px 10px',
              fontSize: 11, fontWeight: 600,
              color: faceDetected ? '#22c55e' : '#64748b',
              transition: 'all 0.3s',
            }}>
              <ScanFace size={12} />
              {faceDetected ? 'Face Detected' : 'Scanning…'}
            </div>

            {/* Capture button */}
            <button onClick={capture} style={{
              position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
              width: 52, height: 52, borderRadius: '50%',
              background: faceDetected ? '#22c55e' : '#fff',
              border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: faceDetected ? '0 0 0 4px rgba(34,197,94,0.3)' : 'none',
              transition: 'all 0.3s',
            }}>
              <Circle size={28}
                color={faceDetected ? '#fff' : '#ef4444'}
                fill={faceDetected ? '#fff' : '#ef4444'} />
            </button>

            {/* Close */}
            <button onClick={stop} style={{
              position: 'absolute', top: 10, right: 10, width: 28, height: 28,
              borderRadius: '50%', background: 'rgba(15,21,32,0.9)',
              border: '1px solid #1e2d4a', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <X size={14} color="#94a3b8" />
            </button>
          </motion.div>
        )}

        {/* CAPTURED */}
        {capturedImage && (
          <motion.div key="captured"
            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{
              position: 'relative', borderRadius: 10, overflow: 'hidden',
              border: '1px solid #1e2d4a', background: '#0f1520', minHeight: 240
            }}
          >
            <img src={capturedImage} alt="captured"
              style={{ width: '100%', height: 260, objectFit: 'contain', background: '#0b0f1a' }} />
            <div style={{
              position: 'absolute', bottom: 10, left: 10, right: 10,
              display: 'flex', justifyContent: 'space-between'
            }}>
              <button onClick={() => { onClear(); start(); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5, background: '#1a2540',
                  color: '#94a3b8', fontSize: 12, padding: '6px 12px',
                  borderRadius: 7, border: '1px solid #243356', cursor: 'pointer'
                }}>
                <RotateCcw size={12} /> Retake
              </button>
              <button onClick={onClear}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5, background: '#1a2540',
                  color: '#94a3b8', fontSize: 12, padding: '6px 12px',
                  borderRadius: 7, border: '1px solid #243356', cursor: 'pointer'
                }}>
                <X size={12} /> Clear
              </button>
            </div>
          </motion.div>
        )}

      </AnimatePresence>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
