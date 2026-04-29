import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Trash2, ChevronRight } from 'lucide-react';

const EMOJIS = { Angry:'😡', Disgust:'🤢', Fear:'😨', Happy:'😄', Neutral:'😐', Sad:'😢', Surprise:'😲' };
const COLORS  = { Angry:'#ef4444', Disgust:'#84cc16', Fear:'#8b5cf6', Happy:'#22c55e', Neutral:'#94a3b8', Sad:'#3b82f6', Surprise:'#f59e0b' };

export default function HistoryPanel({ history, onClear }) {
  // Only show entries where a face was actually detected (confidence > 0)
  const validHistory = history.filter(h => h.confidence > 0);

  return (
    <div className="rounded-2xl overflow-hidden"
      style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5"
        style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <Clock size={13} color="var(--text-muted)" />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
            Session History
          </span>
          {validHistory.length > 0 && (
            <span className="px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', fontSize: 10, fontWeight: 600, border: '1px solid rgba(99,102,241,0.2)' }}>
              {validHistory.length}
            </span>
          )}
        </div>
        {validHistory.length > 0 && (
          <button onClick={onClear}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.15)', color: '#f87171', fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>
            <Trash2 size={10} /> Clear
          </button>
        )}
      </div>

      {/* List */}
      <div className="p-3">
        {validHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 rounded-xl"
            style={{ background: 'var(--surface-hover)', border: '1px dashed var(--border-subtle)' }}>
            <Clock size={20} color="var(--text-faint)" className="mb-2" />
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>No analyses yet</p>
            <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '3px 0 0' }}>
              Successful detections will appear here
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 overflow-y-auto" style={{ maxHeight: 220 }}>
            <AnimatePresence initial={false}>
              {[...validHistory].reverse().map((h, i) => {
                // Use a stable key: combine emotion+time+confidence
                const key = `${h.time}-${h.emotion}-${h.confidence}`;
                const col = COLORS[h.emotion] || '#94a3b8';
                return (
                  <motion.div
                    key={key}
                    initial={{ opacity: 0, x: -8, height: 0 }}
                    animate={{ opacity: 1, x: 0, height: 'auto' }}
                    exit={{ opacity: 0, x: 8, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5"
                    style={{
                      background: 'var(--surface-hover)',
                      border: '1px solid var(--border-subtle)',
                      transition: 'border-color 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(79,70,229,0.3)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-subtle)'}
                  >
                    <span style={{ fontSize: 18, flexShrink: 0 }}>{EMOJIS[h.emotion] || '🎭'}</span>
                    <div className="flex-1 min-w-0">
                      <div style={{ fontSize: 12, fontWeight: 600, color: col }}>{h.emotion}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{h.time}</div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <div className="rounded-full px-2 py-0.5"
                        style={{ background: `${col}18`, border: `1px solid ${col}30` }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: col }}>
                          {h.confidence.toFixed(0)}%
                        </span>
                      </div>
                      <ChevronRight size={11} color="var(--text-faint)" />
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
