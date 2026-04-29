import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Trash2, ChevronRight } from 'lucide-react';

const EMOJIS = { Angry:'😡', Disgust:'🤢', Fear:'😨', Happy:'😄', Neutral:'😐', Sad:'😢', Surprise:'😲' };
const COLORS  = { Angry:'#ef4444', Disgust:'#84cc16', Fear:'#8b5cf6', Happy:'#22c55e', Neutral:'#94a3b8', Sad:'#3b82f6', Surprise:'#f59e0b' };

export default function HistoryPanel({ history, onClear }) {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5"
        style={{ borderBottom: '1px solid rgba(30,45,74,0.6)' }}>
        <div className="flex items-center gap-2">
          <Clock size={13} color="#475569" />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>Recent History</span>
          {history.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold"
              style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', fontSize: 10, border: '1px solid rgba(99,102,241,0.2)' }}>
              {history.length}
            </span>
          )}
        </div>
        {history.length > 0 && (
          <button onClick={onClear}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors"
            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.15)', color: '#f87171', fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>
            <Trash2 size={10} /> Clear
          </button>
        )}
      </div>

      {/* List */}
      <div className="p-3">
        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(30,45,74,0.6)' }}>
            <Clock size={20} color="#1e2d4a" className="mb-2" />
            <p style={{ fontSize: 12, color: '#334155', margin: 0 }}>No analyses yet</p>
            <p style={{ fontSize: 11, color: '#1e2d4a', margin: '3px 0 0' }}>Your history will appear here</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
            <AnimatePresence initial={false}>
              {[...history].reverse().map((h, i) => (
                <motion.div
                  key={history.length - 1 - i}
                  initial={{ opacity: 0, x: -8, height: 0 }}
                  animate={{ opacity: 1, x: 0, height: 'auto' }}
                  exit={{ opacity: 0, x: 8, height: 0 }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 group cursor-default"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(30,45,74,0.5)', transition: 'border-color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(79,70,229,0.3)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(30,45,74,0.5)'}
                >
                  <span style={{ fontSize: 18 }}>{EMOJIS[h.emotion] || '🎭'}</span>
                  <div className="flex-1 min-w-0">
                    <div style={{ fontSize: 12, fontWeight: 600, color: COLORS[h.emotion] || '#94a3b8' }}>{h.emotion}</div>
                    <div style={{ fontSize: 10, color: '#334155' }}>{h.time}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="rounded-full px-2 py-0.5"
                      style={{ background: `${COLORS[h.emotion]}18`, border: `1px solid ${COLORS[h.emotion]}30` }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: COLORS[h.emotion] || '#94a3b8' }}>
                        {h.confidence.toFixed(0)}%
                      </span>
                    </div>
                    <ChevronRight size={11} color="#1e2d4a" />
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
