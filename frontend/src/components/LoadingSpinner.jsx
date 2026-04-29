import { motion } from 'framer-motion';
import { Brain } from 'lucide-react';

export default function LoadingSpinner({ message = 'Analyzing facial features...' }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex flex-col items-center justify-center py-10 rounded-2xl"
      style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}
    >
      {/* Animated rings */}
      <div className="relative mb-5" style={{ width: 72, height: 72 }}>
        {[0, 1, 2].map(i => (
          <motion.div
            key={i}
            className="absolute inset-0 rounded-full"
            style={{ border: `2px solid rgba(79,70,229,${0.4 - i * 0.12})` }}
            animate={{ scale: [1, 1.2 + i * 0.15, 1], opacity: [0.6, 0.2, 0.6] }}
            transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.3, ease: 'easeInOut' }}
          />
        ))}
        <div className="absolute inset-0 flex items-center justify-center rounded-full"
          style={{ background: 'rgba(79,70,229,0.12)', border: '1px solid rgba(79,70,229,0.25)' }}>
          <Brain size={28} color="#818cf8" />
        </div>
      </div>

      <div style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0', marginBottom: 4 }}>AI Analysis in Progress</div>
      <div style={{ fontSize: 12, color: '#475569', marginBottom: 16 }}>{message}</div>

      {/* Skeleton bars */}
      <div className="w-full max-w-xs px-6 flex flex-col gap-2">
        {[80, 60, 45].map((w, i) => (
          <div key={i} className="skeleton rounded-full" style={{ height: 6, width: `${w}%` }} />
        ))}
      </div>

      {/* Dots */}
      <div className="flex gap-1.5 mt-5">
        {[0, 1, 2].map(i => (
          <motion.div key={i}
            className="rounded-full"
            style={{ width: 6, height: 6, background: '#4f46e5' }}
            animate={{ scale: [1, 1.5, 1], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
          />
        ))}
      </div>
    </motion.div>
  );
}
