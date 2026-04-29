import { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Clock, TrendingUp } from 'lucide-react';
import Topbar from '../components/Topbar';
import RealtimeDetector from '../components/RealtimeDetector';
import { useTheme } from '../hooks/useTheme';

const EMOTION_COLORS = {
  Happy: '#22c55e', Sad: '#3b82f6', Angry: '#ef4444',
  Surprise: '#f59e0b', Neutral: '#94a3b8', Disgust: '#84cc16', Fear: '#8b5cf6',
};

const timeStr = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function LivePage() {
  const { theme, toggle } = useTheme();
  const [log, setLog] = useState([]);   // rolling detection log

  const handleResult = (data) => {
    setLog(prev => [
      { emotion: data.emotion, confidence: data.confidence, emoji: data.emoji, time: timeStr(), faces: data.total_faces },
      ...prev.slice(0, 19),   // keep last 20
    ]);
  };

  const avgConf = log.length
    ? (log.reduce((s, r) => s + r.confidence, 0) / log.length).toFixed(1)
    : null;

  const topEmotion = (() => {
    if (!log.length) return null;
    const counts = log.reduce((a, r) => { a[r.emotion] = (a[r.emotion] || 0) + 1; return a; }, {});
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  })();

  return (
    <div className="flex flex-col flex-1 overflow-hidden min-w-0">
      <Topbar theme={theme} onToggle={toggle}
        title="Live Detection"
        subtitle="Real-time webcam emotion analysis with face bounding boxes" />

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">

        {/* Live banner */}
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.15)' }}>
          <div className="relative flex-shrink-0">
            <div className="w-2 h-2 rounded-full" style={{ background: '#22c55e' }} />
            <div className="absolute inset-0 rounded-full animate-ping" style={{ background: '#22c55e', opacity: 0.4 }} />
          </div>
          <span style={{ fontSize: 13, color: '#22c55e', fontWeight: 600 }}>Live Camera Mode</span>
          <span style={{ fontSize: 12, color: '#475569' }}>
            — Auto-analyzes every 2.5s · Face bounding boxes drawn on stream · Click ⚡ to analyze instantly
          </span>
        </div>

        {/* Main grid */}
        <div className="grid gap-5" style={{ gridTemplateColumns: '3fr 2fr', alignItems: 'start' }}>

          {/* Detector */}
          <RealtimeDetector interval={2500} onResult={handleResult} />

          {/* Right panel */}
          <div className="flex flex-col gap-4">

            {/* Session stats */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { icon: Activity,   label: 'Detections', value: log.length,                  color: '#818cf8' },
                { icon: TrendingUp, label: 'Avg Conf',   value: avgConf ? `${avgConf}%` : '—', color: '#22c55e' },
                { icon: Clock,      label: 'Top Emotion', value: topEmotion || '—',            color: '#f59e0b' },
              ].map(({ icon: Icon, label, value, color }) => (
                <motion.div key={label}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl p-3 flex flex-col gap-1"
                  style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}>
                  <Icon size={13} color={color} />
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.02em' }}>{value}</div>
                  <div style={{ fontSize: 10, color: '#475569', fontWeight: 500 }}>{label}</div>
                </motion.div>
              ))}
            </div>

            {/* Detection log */}
            <div className="rounded-2xl overflow-hidden" style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}>
              <div className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: '1px solid rgba(30,45,74,0.6)' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0' }}>Detection Log</span>
                {log.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full"
                    style={{ fontSize: 10, fontWeight: 600, background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>
                    {log.length}
                  </span>
                )}
              </div>

              <div className="overflow-y-auto" style={{ maxHeight: 420 }}>
                {log.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <Activity size={24} color="#1e2d4a" className="mb-2" />
                    <p style={{ fontSize: 12, color: '#334155', margin: 0 }}>No detections yet</p>
                    <p style={{ fontSize: 11, color: '#1e2d4a', margin: '3px 0 0' }}>Start the camera to begin</p>
                  </div>
                ) : (
                  log.map((entry, i) => {
                    const col = EMOTION_COLORS[entry.emotion] || '#94a3b8';
                    return (
                      <motion.div key={i}
                        initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                        className="flex items-center gap-3 px-4 py-2.5"
                        style={{ borderBottom: '1px solid rgba(30,45,74,0.3)', transition: 'background 0.15s' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <span style={{ fontSize: 18, flexShrink: 0 }}>{entry.emoji}</span>
                        <div className="flex-1 min-w-0">
                          <div style={{ fontSize: 12, fontWeight: 600, color: col }}>{entry.emotion}</div>
                          <div style={{ fontSize: 10, color: '#334155' }}>
                            {entry.faces} face{entry.faces !== 1 ? 's' : ''} · {entry.time}
                          </div>
                        </div>
                        <div className="rounded-full px-2 py-0.5 flex-shrink-0"
                          style={{ background: `${col}18`, border: `1px solid ${col}30` }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: col }}>
                            {entry.confidence.toFixed(0)}%
                          </span>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
