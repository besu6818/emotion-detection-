import { useRef, useState, useCallback, useEffect } from 'react';
import { Camera, ScanFace, Video, VideoOff, History, Zap, UserX } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { analyzeFrame } from '../services/emotionService';
import { saveToHistory } from '../utils/historyStorage';

const EMOJIS = { Angry: '😡', Disgust: '🤢', Fear: '😨', Happy: '😄', Neutral: '😐', Sad: '😢', Surprise: '😲', Uncertain: '🎭' };
const COLORS = { Angry: '#ef4444', Disgust: '#84cc16', Fear: '#8b5cf6', Happy: '#22c55e', Neutral: '#94a3b8', Sad: '#3b82f6', Surprise: '#f59e0b', Uncertain: '#6b7280' };

export default function LiveWebcamDetection() {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const intervalRef = useRef(null);
    const busyRef = useRef(false);          // guard against overlapping requests
    const runIdRef = useRef(0);            // invalidates async work after stop

    const [streaming, setStreaming] = useState(false);
    const [videoReady, setVideoReady] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState(null);
    const [lastResult, setLastResult] = useState(null);
    const [detectionCount, setDetectionCount] = useState(0);
    const [faceBoxes, setFaceBoxes] = useState([]);   // normalized boxes for overlay
    const [captureInterval, setCaptureInterval] = useState(2); // seconds

    // ── Start camera ──────────────────────────────────────────────────────────
    const startCamera = useCallback(async () => {
        setError(null);
        if (!navigator.mediaDevices?.getUserMedia) {
            setError('Camera API not available in this browser. Use Chrome or Edge over http://localhost');
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
            });
            streamRef.current = stream;
            setStreaming(true);   // re-render mounts <video>; useEffect below attaches stream
        } catch (err) {
            console.error('Camera error:', err);
            setError(
                err?.name === 'NotAllowedError'
                    ? 'Camera access denied. Allow camera permission in your browser and try again.'
                    : `Camera error: ${err?.message || 'could not start camera'}`
            );
        }
    }, []);

    // ── Attach stream once <video> is mounted (streaming === true) ───────────
    useEffect(() => {
        if (!streaming) return;
        const video = videoRef.current;
        const stream = streamRef.current;
        if (!video || !stream) return;

        video.srcObject = stream;
        video.muted = true;

        const onReady = () => {
            if (video.readyState >= 2) {
                setVideoReady(true);
                video.play().catch(() => { });
            }
        };
        video.addEventListener('loadeddata', onReady);
        onReady(); // may already be ready

        return () => video.removeEventListener('loadeddata', onReady);
    }, [streaming]);

    // ── Stop camera ───────────────────────────────────────────────────────────
    const stopCamera = useCallback(() => {
        runIdRef.current += 1;                       // invalidate in-flight loops
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop());
            streamRef.current = null;
        }
        const video = videoRef.current;
        if (video) {
            video.srcObject = null;
        }
        setStreaming(false);
        setVideoReady(false);
        setAnalyzing(false);
        setLastResult(null);
        setFaceBoxes([]);
    }, []);

    // ── Capture and analyze one frame ─────────────────────────────────────────
    const captureAndAnalyze = useCallback(async () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;
        if (busyRef.current) return;                 // skip if previous request pending
        busyRef.current = true;
        const runId = runIdRef.current;
        setAnalyzing(true);

        try {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0);

            const blob = await new Promise(resolve =>
                canvas.toBlob(resolve, 'image/jpeg', 0.92)
            );
            if (!blob) return;

            const file = new File([blob], 'live-capture.jpg', { type: 'image/jpeg' });
            const result = await analyzeFrame(file);

            if (runId !== runIdRef.current) return;  // stopped meanwhile

            if (result && result.success) {
                setLastResult(result);

                // Build overlay boxes from normalized coords.
                // Video is CSS-mirrored, so flip x: x' = 1 - (x + w)
                if (result.face_detected && result.faces?.length) {
                    setFaceBoxes(result.faces.map(f => {
                        const n = f.face_coords_norm;
                        return {
                            key: `${n.x}-${n.y}-${Date.now()}`,
                            left: (1 - (n.x + n.w)) * 100,
                            top: n.y * 100,
                            width: n.w * 100,
                            height: n.h * 100,
                            emotion: f.emotion,
                            confidence: f.confidence,
                            color: COLORS[f.emotion] || '#4f46e5',
                            emoji: EMOJIS[f.emotion] || '🎭',
                        };
                    }));
                } else {
                    setFaceBoxes([]);
                }

                // Count and record EVERY detection — face or no face,
                // every emotion including "Uncertain" — full history
                setDetectionCount(prev => prev + 1);
                await saveToHistory(result, file, 'Live Camera');
            }
        } catch (err) {
            console.error('Analysis error:', err);
            setError('Analysis failed. Is the backend running on port 8000?');
        } finally {
            busyRef.current = false;
            setAnalyzing(false);
        }
    }, []);

    // ── Auto-capture loop (starts only once the video is actually playing) ────
    useEffect(() => {
        if (!streaming || !videoReady) return;

        const t = setTimeout(captureAndAnalyze, 500);   // first capture
        intervalRef.current = setInterval(captureAndAnalyze, captureInterval * 1000);

        return () => {
            clearTimeout(t);
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [streaming, videoReady, captureInterval, captureAndAnalyze]);

    // ── Cleanup on unmount ───────────────────────────────────────────────────
    useEffect(() => {
        return () => {
            runIdRef.current += 1;
            if (intervalRef.current) clearInterval(intervalRef.current);
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(t => t.stop());
            }
        };
    }, []);

    // ─────────────────────────────────────────────────────────────────────────
    const emotion = lastResult?.emotion;
    const color = emotion && lastResult?.face_detected ? (COLORS[emotion] || '#4f46e5') : '#4f46e5';
    const emoji = emotion && lastResult?.face_detected ? (EMOJIS[emotion] || '🎭') : '🎭';

    return (
        <div className="flex flex-col gap-4">
            {/* Camera view */}
            <div style={{
                position: 'relative',
                borderRadius: 12,
                overflow: 'hidden',
                border: `2px solid ${streaming && lastResult?.face_detected ? color : '#1e2d4a'}`,
                background: '#000',
                minHeight: 320,
                transition: 'border-color 0.3s',
            }}>
                {/* Video is ALWAYS mounted while streaming (fixes stream-attach bug) */}
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                        width: '100%',
                        height: 320,
                        objectFit: 'cover',
                        display: streaming ? 'block' : 'none',
                        transform: 'scaleX(-1)',           // mirror = natural webcam feel
                    }}
                />

                {/* Face bounding boxes */}
                {streaming && faceBoxes.map(b => (
                    <div key={b.key} style={{
                        position: 'absolute',
                        left: `${b.left}%`,
                        top: `${b.top}%`,
                        width: `${b.width}%`,
                        height: `${b.height}%`,
                        border: `2px solid ${b.color}`,
                        borderRadius: 8,
                        boxShadow: `0 0 12px ${b.color}66`,
                        background: `${b.color}14`,
                    }}>
                        <div style={{
                            position: 'absolute',
                            top: -26,
                            left: -2,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '3px 8px',
                            borderRadius: 6,
                            background: b.color,
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                        }}>
                            <span>{b.emoji}</span>
                            <span>{b.emotion}</span>
                            <span style={{ fontWeight: 500, opacity: 0.85 }}>{b.confidence.toFixed(0)}%</span>
                        </div>
                    </div>
                ))}

                {/* Idle state */}
                {!streaming && (
                    <div className="flex flex-col items-center justify-center"
                        style={{ minHeight: 320, background: '#0f1520' }}>
                        <div className="flex items-center justify-center rounded-2xl mb-4"
                            style={{ width: 64, height: 64, background: '#1a2540' }}>
                            <Video size={28} color="#4f46e5" />
                        </div>
                        <h3 style={{ fontSize: 16, fontWeight: 600, color: '#e2e8f0', marginBottom: 6 }}>
                            Live Emotion Detection
                        </h3>
                        <p style={{ fontSize: 13, color: '#64748b', marginBottom: 20, textAlign: 'center', maxWidth: 300 }}>
                            Start your camera to detect emotions in real-time with face bounding boxes.
                        </p>
                        {error && (
                            <p style={{ fontSize: 12, color: '#ef4444', marginBottom: 12, textAlign: 'center', maxWidth: 320 }}>
                                {error}
                            </p>
                        )}
                        <button onClick={startCamera}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-xl"
                            style={{
                                background: 'linear-gradient(135deg,#4f46e5,#7c3aed)',
                                color: '#fff',
                                fontSize: 14,
                                fontWeight: 600,
                                border: 'none',
                                cursor: 'pointer',
                                boxShadow: '0 4px 12px rgba(79,70,229,0.3)',
                            }}>
                            <Camera size={16} /> Start Live Detection
                        </button>
                    </div>
                )}

                {/* Streaming overlays */}
                {streaming && (
                    <>
                        {/* Top status bar */}
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
                                style={{
                                    background: 'rgba(15,21,32,0.9)',
                                    border: `1px solid ${lastResult?.face_detected ? color + '44' : '#1e2d4a'}`,
                                }}>
                                <ScanFace size={14} color={lastResult?.face_detected ? color : '#64748b'} />
                                <span style={{ fontSize: 11, fontWeight: 600, color: lastResult?.face_detected ? color : '#64748b' }}>
                                    {analyzing ? 'Analyzing…' : lastResult?.face_detected
                                        ? `${lastResult.total_faces} Face${lastResult.total_faces > 1 ? 's' : ''} Detected`
                                        : 'No Face — move closer / improve lighting'}
                                </span>
                            </div>

                            <button onClick={stopCamera} title="Stop camera"
                                className="flex items-center justify-center rounded-xl"
                                style={{
                                    width: 36, height: 36,
                                    background: 'rgba(15,21,32,0.9)',
                                    border: '1px solid #1e2d4a',
                                    cursor: 'pointer',
                                }}>
                                <VideoOff size={16} color="#ef4444" />
                            </button>
                        </div>

                        {/* No-face hint */}
                        {lastResult && !lastResult.face_detected && (
                            <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2 px-4 py-3 rounded-xl"
                                style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.35)' }}>
                                <UserX size={16} color="#ef4444" />
                                <span style={{ fontSize: 12, color: '#fca5a5', fontWeight: 500 }}>
                                    No face detected — make sure your face is well-lit and facing the camera.
                                </span>
                            </div>
                        )}

                        {/* Result bar */}
                        {lastResult && lastResult.face_detected && (
                            <div className="absolute bottom-3 left-3 right-3">
                                <motion.div
                                    key={emotion + detectionCount}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="px-4 py-3 rounded-xl"
                                    style={{
                                        background: 'rgba(15,21,32,0.95)',
                                        border: `1px solid ${color}44`,
                                        backdropFilter: 'blur(8px)',
                                    }}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <span style={{ fontSize: 28 }}>{emoji}</span>
                                            <div>
                                                <div style={{ fontSize: 15, fontWeight: 700, color }}>
                                                    {emotion}
                                                </div>
                                                <div style={{ fontSize: 11, color: '#64748b' }}>
                                                    {lastResult.confidence.toFixed(1)}% confidence
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
                                            style={{ background: 'rgba(79,70,229,0.15)', border: '1px solid rgba(79,70,229,0.3)' }}>
                                            <History size={12} color="#818cf8" />
                                            <span style={{ fontSize: 11, fontWeight: 600, color: '#818cf8' }}>
                                                {detectionCount} saved
                                            </span>
                                        </div>
                                    </div>
                                </motion.div>
                            </div>
                        )}

                        {/* Analyzing spinner */}
                        {analyzing && (
                            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                                <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                                    className="flex items-center justify-center rounded-full"
                                    style={{ width: 44, height: 44, background: 'rgba(79,70,229,0.2)', border: '2px solid #4f46e5' }}>
                                    <Zap size={18} color="#4f46e5" />
                                </motion.div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Controls */}
            {streaming && (
                <div className="flex items-center justify-between p-4 rounded-xl"
                    style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                            Capture Interval
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Analyze every {captureInterval} seconds
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {[1, 2, 3, 5, 10].map(sec => (
                            <button
                                key={sec}
                                onClick={() => setCaptureInterval(sec)}
                                className="px-3 py-1.5 rounded-lg"
                                style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: captureInterval === sec ? 'linear-gradient(135deg,#4f46e5,#7c3aed)' : 'rgba(255,255,255,0.05)',
                                    color: captureInterval === sec ? '#fff' : 'var(--text-muted)',
                                }}>
                                {sec}s
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Hidden canvas for capture */}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
        </div>
    );
}
