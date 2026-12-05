import { motion } from 'framer-motion';
import { Sparkles, Users } from 'lucide-react';
import ConfidenceRing from './ConfidenceRing';

const EMOTION_META = {
  Happy: { color: '#22c55e', emoji: '😄', sentiment: 'Positive', sentColor: '#22c55e' },
  Surprise: { color: '#f59e0b', emoji: '😲', sentiment: 'Positive', sentColor: '#22c55e' },
  Neutral: { color: '#94a3b8', emoji: '😐', sentiment: 'Neutral', sentColor: '#94a3b8' },
  Sad: { color: '#3b82f6', emoji: '😢', sentiment: 'Negative', sentColor: '#ef4444' },
  Angry: { color: '#ef4444', emoji: '😡', sentiment: 'Negative', sentColor: '#ef4444' },
  Disgust: { color: '#84cc16', emoji: '🤢', sentiment: 'Negative', sentColor: '#ef4444' },
  Fear: { color: '#8b5cf6', emoji: '😨', sentiment: 'Negative', sentColor: '#ef4444' },
  Uncertain: { color: '#94a3b8', emoji: '🎭', sentiment: 'Mixed', sentColor: '#f59e0b' },
  Unknown: { color: '#64748b', emoji: '❔', sentiment: 'Unknown', sentColor: '#94a3b8' },
};

export default function ResultPanel({ result }) {
  // When backend reports "Uncertain", show the underlying raw emotion
  // (the model's actual top pick) with a low-confidence badge instead
  // of a generic mask.
  const isUncertain = result.emotion === 'Uncertain' && result.raw_emotion;
  const displayEmotion = isUncertain ? result.raw_emotion : result.emotion;
  const meta = EMOTION_META[displayEmotion] || { color: '#94a3b8', emoji: '🎭', sentiment: 'Unknown', sentColor: '#94a3b8' };

  // Don't render emotion details when no face was detected (confidence=0)
  const noFace = result.face_detected === false || result.confidence === 0;

  const sorted = Object.entries(result.probabilities)
    .map(([label, prob]) => ({ label, prob: prob * 100, ...(EMOTION_META[label] || { color: '#94a3b8', emoji: '🎭' }) }))
    .sort((a, b) => b.prob - a.prob);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl overflow-hidden"
      style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(30,45,74,0.6)' }}>
        <div className="flex items-center gap-2">
          <Sparkles size={14} color="#f59e0b" />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>Detection Result</span>
        </div>
        {result.total_faces > 1 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full"
            style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)' }}>
            <Users size={11} color="#818cf8" />
            <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 600 }}>{result.total_faces} faces</span>
          </div>
        )}
      </div>

      <div className="p-5 flex flex-col gap-5">
        {/* No-face state — show message instead of misleading results */}
        {noFace ? (
          <div className="flex flex-col items-center justify-center py-6 text-center gap-3">
            <div className="text-4xl">🔍</div>
            <p style={{ fontSize: 13, fontWeight: 600, color: '#f59e0b', margin: 0 }}>No Face Detected</p>
            <p style={{ fontSize: 12, color: '#64748b', margin: 0, maxWidth: 240, lineHeight: 1.6 }}>
              {result.message || 'Ensure your face is clearly visible, well-lit, and centred in the frame.'}
            </p>
          </div>
        ) : (
          <>
            {/* Ring + primary emotion */}
            <div className="flex items-center gap-5">
              <ConfidenceRing confidence={result.confidence} color={meta.color} />
              <div className="flex-1">
                <div style={{ fontSize: 10, color: '#475569', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
                  Primary Emotion
                </div>
                <motion.div
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-3 mb-3"
                >
                  <span style={{ fontSize: 32 }}>{meta.emoji}</span>
                  <span style={{ fontSize: 28, fontWeight: 800, color: meta.color, letterSpacing: '-0.03em' }}>
                    {displayEmotion}
                  </span>
                  {isUncertain && (
                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full"
                      style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)' }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#f59e0b', letterSpacing: '0.05em' }}>LOW CONFIDENCE</span>
                    </span>
                  )}
                </motion.div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-shrink-0" style={{ width: 8, height: 8 }}>
                    <div className="rounded-full w-full h-full" style={{ background: meta.sentColor }} />
                    <div className="absolute inset-0 rounded-full animate-ping" style={{ background: meta.sentColor, opacity: 0.4 }} />
                  </div>
                  <span style={{ fontSize: 12, color: meta.sentColor, fontWeight: 600 }}>{meta.sentiment}</span>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: 1, background: 'rgba(30,45,74,0.6)' }} />

            {/* All emotions */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
                All Emotions
              </div>
              <div className="flex flex-col gap-2.5">
                {sorted.map((item, i) => (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-3"
                  >
                    <span style={{ fontSize: 14, width: 20, textAlign: 'center' }}>{item.emoji}</span>
                    <span style={{
                      fontSize: 12, width: 60, fontWeight: item.label === displayEmotion ? 600 : 400,
                      color: item.label === displayEmotion ? '#e2e8f0' : '#475569',
                    }}>
                      {item.label}
                    </span>
                    <div className="flex-1 rounded-full overflow-hidden" style={{ height: 5, background: 'rgba(30,45,74,0.8)' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(item.prob, 100)}%` }}
                        transition={{ duration: 1, ease: 'easeOut', delay: 0.1 + i * 0.05 }}
                        className="h-full rounded-full"
                        style={{
                          background: item.color,
                          boxShadow: item.label === displayEmotion ? `0 0 8px ${item.color}60` : 'none',
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 11, color: '#475569', width: 34, textAlign: 'right', fontFamily: 'monospace', fontWeight: 500 }}>
                      {item.prob.toFixed(0)}%
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
