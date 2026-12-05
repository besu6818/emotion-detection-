import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, Camera, Zap, CheckCircle2, Brain, AlertTriangle, Video } from 'lucide-react';
import Topbar from '../components/Topbar';
import ImageUpload from '../components/ImageUpload';
import WebcamCapture from '../components/WebcamCapture';
import LiveWebcamDetection from '../components/LiveWebcamDetection';
import ResultPanel from '../components/ResultPanel';
import HistoryPanel from '../components/HistoryPanel';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorAlert from '../components/ErrorAlert';
import StatCards from '../components/StatCards';
import EmotionTrend from '../components/EmotionTrend';
import { predictEmotion } from '../services/emotionService';
import { useTheme } from '../hooks/useTheme';
import { saveToHistory } from '../utils/historyStorage';

const fmt = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
const timeStr = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function DashboardPage() {
  const { theme, toggle } = useTheme();

  const [tab, setTab] = useState('upload');
  const [imgPreview, setImgPreview] = useState(null);
  const [imgFile, setImgFile] = useState(null);
  const [camPreview, setCamPreview] = useState(null);
  const [camFile, setCamFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [secs, setSecs] = useState(0);
  const timerRef = useRef(null);
  const analyzeRef = useRef(null);   // lets webcam capture trigger analyze with an explicit file

  useEffect(() => {
    timerRef.current = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(timerRef.current);
  }, []);

  const avgConf = history.length
    ? history.reduce((s, h) => s + h.confidence, 0) / history.length
    : null;

  const mostDetected = (() => {
    if (!history.length) return { emotion: '—', pct: null };
    const c = history.reduce((a, h) => { a[h.emotion] = (a[h.emotion] || 0) + 1; return a; }, {});
    const [top, cnt] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return { emotion: top, pct: Math.round((cnt / history.length) * 100) };
  })();

  const clearState = useCallback(() => {
    setResult(null); setError(null); setStatus(null);
  }, []);

  const onImgSelect = useCallback((f) => {
    setImgFile(f);
    setImgPreview(URL.createObjectURL(f));
    clearState();
    setStatus('Image loaded — click Analyze Emotion');
  }, [clearState]);

  const onImgClear = useCallback(() => {
    setImgFile(null); setImgPreview(null); clearState();
  }, [clearState]);

  const onCamCapture = useCallback((f, p) => {
    setCamFile(f); setCamPreview(p); clearState();
    setStatus('Photo captured — analyzing…');
    // Auto-analyze immediately after capture — one-step webcam flow
    queueMicrotask(() => analyzeRef.current(f, 'Webcam'));
  }, [clearState]);

  const onCamClear = useCallback(() => {
    setCamFile(null); setCamPreview(null); clearState();
  }, [clearState]);

  // ── Core analyze function — plain async/await, no hook abstraction ─────────
  const analyze = useCallback(async (overrideFile, overrideSource) => {
    // onClick passes the MouseEvent as first arg — only accept real Files/Blobs
    const isFileLike = overrideFile instanceof File || overrideFile instanceof Blob;
    const file = (isFileLike && overrideFile) || (tab === 'upload' ? imgFile : camFile);
    const source = (isFileLike && overrideSource) || (tab === 'upload' ? 'Upload' : 'Webcam');
    if (!file) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setStatus(null);

    try {
      const data = await predictEmotion(file);

      if (data && data.success) {
        setResult(data);
        if (data.face_detected && data.confidence > 0) {
          setStatus(`${data.emotion} · ${data.confidence.toFixed(1)}% confidence`);
          setHistory(h => [
            ...h,
            { emotion: data.emotion, confidence: data.confidence, time: timeStr() },
          ]);
        } else {
          setStatus('No face detected — saved to history');
        }

        // ✅ Save EVERY detection to history (with or without face)
        await saveToHistory(data, file, source);

      } else {
        setError(data?.error || data?.detail || 'Prediction failed — try again');
      }
    } catch (err) {
      const msg = err instanceof TypeError
        ? `${err.message}`
        : (err.message || 'Cannot connect to backend. Is the server running?');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [tab, imgFile, camFile]);

  // Keep the latest analyze function available for auto-analysis on webcam capture
  useEffect(() => { analyzeRef.current = analyze; }, [analyze]);

  const hasImage = tab === 'live' ? false : (tab === 'upload' ? !!imgPreview : !!camPreview);

  return (
    <div className="flex flex-col flex-1 overflow-hidden min-w-0">
      <Topbar
        theme={theme} onToggle={toggle}
        title="Dashboard"
        subtitle="Detect and analyze emotions in real-time using advanced AI"
      />

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">

        {/* ── Input tabs ── */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex rounded-xl p-1" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
            {[
              { id: 'upload', icon: Upload, label: 'Upload Image' },
              { id: 'webcam', icon: Camera, label: 'Use Webcam' },
              { id: 'live', icon: Video, label: 'Live Detection' },
            ].map(({ id, icon: Icon, label }) => (
              <motion.button key={id}
                onClick={() => { setTab(id); clearState(); }}
                whileTap={{ scale: 0.97 }}
                className="flex items-center gap-2 rounded-lg px-4 py-2"
                style={{
                  fontSize: 13, fontWeight: 500, border: 'none', cursor: 'pointer',
                  background: tab === id ? 'linear-gradient(135deg,#4f46e5,#7c3aed)' : 'transparent',
                  color: tab === id ? '#fff' : 'var(--text-muted)',
                  boxShadow: tab === id ? '0 2px 12px rgba(79,70,229,0.35)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                <Icon size={13} /> {label}
              </motion.button>
            ))}
          </div>

          <AnimatePresence>
            {status && !loading && (
              <motion.div
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}
              >
                <CheckCircle2 size={12} color="#22c55e" />
                <span style={{ fontSize: 12, color: '#22c55e', fontWeight: 500 }}>{status}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── 2-col grid ── */}
        <div className="grid gap-5" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'start' }}>

          {/* LEFT — input + controls */}
          <div className="flex flex-col gap-4">

            {/* Input card */}
            <div className="rounded-2xl p-4" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
                {tab === 'upload' ? 'Image Input' : tab === 'webcam' ? 'Camera Input' : 'Live Camera Detection'}
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  {tab === 'upload'
                    ? <ImageUpload image={imgPreview} onImageSelect={onImgSelect} onClear={onImgClear} />
                    : tab === 'webcam'
                      ? <WebcamCapture onCapture={onCamCapture} onClear={onCamClear} capturedImage={camPreview} />
                      : <LiveWebcamDetection />
                  }
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Analyze button — visible when image ready and not loading */}
            <AnimatePresence>
              {hasImage && !loading && (
                <motion.button
                  key="analyze-btn"
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  onClick={analyze}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.97 }}
                  className="w-full flex items-center justify-center gap-2.5 rounded-xl font-semibold"
                  style={{
                    padding: '14px 24px', fontSize: 14, border: 'none', cursor: 'pointer',
                    background: 'linear-gradient(135deg,#4f46e5,#7c3aed,#6366f1)',
                    color: '#fff', boxShadow: '0 4px 20px rgba(79,70,229,0.4)',
                  }}
                >
                  <Zap size={16} /> Analyze Emotion
                </motion.button>
              )}
            </AnimatePresence>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <ErrorAlert message={error} onDismiss={() => setError(null)} />
              )}
            </AnimatePresence>

            {/* Loading */}
            <AnimatePresence>
              {loading && (
                <LoadingSpinner message="Sending to backend — running face detection & inference…" />
              )}
            </AnimatePresence>

            {/* History */}
            <HistoryPanel history={history} onClear={() => setHistory([])} />
          </div>

          {/* RIGHT — result */}
          <div className="flex flex-col gap-4">
            <AnimatePresence mode="wait">

              {/* Empty state */}
              {!result && !loading && (
                <motion.div key="empty"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center rounded-2xl text-center"
                  style={{ minHeight: 340, background: 'var(--surface-raised)', border: '1px dashed var(--border)', padding: 40 }}
                >
                  <div className="relative mb-5" style={{ width: 60, height: 60 }}>
                    {[0, 1].map(i => (
                      <motion.div key={i}
                        className="absolute inset-0 rounded-full"
                        style={{ border: '1px solid rgba(79,70,229,0.2)' }}
                        animate={{ scale: [1, 1.5 + i * 0.3], opacity: [0.4, 0] }}
                        transition={{ duration: 2, repeat: Infinity, delay: i * 0.6, ease: 'easeOut' }}
                      />
                    ))}
                    <div className="absolute inset-0 flex items-center justify-center rounded-2xl"
                      style={{ background: 'rgba(79,70,229,0.1)', border: '1px solid rgba(79,70,229,0.2)' }}>
                      <Brain size={26} color="#4f46e5" />
                    </div>
                  </div>

                  <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                    Ready to Analyze
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 220, lineHeight: 1.6, margin: 0 }}>
                    {hasImage
                      ? <>Click <span style={{ color: '#818cf8', fontWeight: 600 }}>Analyze Emotion</span> to run detection</>
                      : <>Upload an image or use your webcam, then click <span style={{ color: '#818cf8', fontWeight: 600 }}>Analyze Emotion</span></>
                    }
                  </p>

                  <div className="flex flex-col gap-2 mt-6 w-full max-w-xs">
                    {['Multi-face detection', 'CLAHE contrast enhancement', 'Ensemble inference'].map(f => (
                      <div key={f} className="flex items-center gap-2 px-3 py-2 rounded-lg"
                        style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-subtle)' }}>
                        <div className="rounded-full flex-shrink-0" style={{ width: 5, height: 5, background: '#4f46e5' }} />
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{f}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Result */}
              {result && (
                <motion.div key="result"
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col gap-4"
                >
                  <ResultPanel result={result} />

                  {result.face_detected === false && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="flex items-start gap-3 rounded-xl p-4"
                      style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)' }}
                    >
                      <AlertTriangle size={14} color="#f59e0b" className="flex-shrink-0 mt-0.5" />
                      <p style={{ fontSize: 12, color: '#fcd34d', margin: 0, lineHeight: 1.5 }}>
                        No face detected. Results are not shown — please ensure your face
                        is clearly visible, well-lit, and centred in the frame.
                      </p>
                    </motion.div>
                  )}
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </div>

        {/* ── Stats + trend ── */}
        <StatCards
          totalAnalyses={history.length}
          mostDetected={mostDetected}
          avgConfidence={avgConf}
          sessionTime={fmt(secs)}
        />
        <EmotionTrend history={history} />

      </main>
    </div>
  );
}
