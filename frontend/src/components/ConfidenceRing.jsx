import { motion } from 'framer-motion';

export default function ConfidenceRing({ confidence, color = '#22c55e' }) {
  const r      = 44;
  const circ   = 2 * Math.PI * r;
  const offset = circ - (confidence / 100) * circ;

  return (
    <div className="relative flex-shrink-0" style={{ width: 120, height: 120 }}>
      <svg width="120" height="120" style={{ transform: 'rotate(-90deg)' }}>
        {/* Track */}
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(30,45,74,0.8)" strokeWidth="8" />
        {/* Glow layer */}
        <motion.circle
          cx="60" cy="60" r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.4, ease: [0.34, 1.56, 0.64, 1] }}
          style={{ filter: `drop-shadow(0 0 8px ${color})`, opacity: 0.3 }}
        />
        {/* Main arc */}
        <motion.circle
          cx="60" cy="60" r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.4, ease: [0.34, 1.56, 0.64, 1] }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          style={{ fontSize: 26, fontWeight: 800, color: '#f1f5f9', lineHeight: 1, letterSpacing: '-0.03em' }}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5, type: 'spring' }}
        >
          {confidence.toFixed(0)}%
        </motion.span>
        <span style={{ fontSize: 10, color: '#475569', fontWeight: 500, marginTop: 2 }}>confidence</span>
      </div>
    </div>
  );
}
