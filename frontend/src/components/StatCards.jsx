import { motion } from 'framer-motion';
import { BarChart2, Smile, TrendingUp, Clock, ArrowUpRight } from 'lucide-react';

const CARDS = [
  {
    icon: BarChart2,
    iconGrad: 'linear-gradient(135deg,#4f46e5,#6d28d9)',
    iconGlow: 'rgba(79,70,229,0.3)',
    label: 'Total Analyses',
    valueKey: 'total',
    subKey: 'totalSub',
    subColorKey: 'totalSubColor',
    accent: '#818cf8',
  },
  {
    icon: Smile,
    iconGrad: 'linear-gradient(135deg,#059669,#10b981)',
    iconGlow: 'rgba(16,185,129,0.3)',
    label: 'Top Emotion',
    valueKey: 'emotion',
    subKey: 'emotionSub',
    subColorKey: 'emotionSubColor',
    accent: '#34d399',
  },
  {
    icon: TrendingUp,
    iconGrad: 'linear-gradient(135deg,#0ea5e9,#6366f1)',
    iconGlow: 'rgba(14,165,233,0.3)',
    label: 'Avg. Confidence',
    valueKey: 'conf',
    subKey: 'confSub',
    subColorKey: 'confSubColor',
    accent: '#38bdf8',
  },
  {
    icon: Clock,
    iconGrad: 'linear-gradient(135deg,#d97706,#f59e0b)',
    iconGlow: 'rgba(245,158,11,0.3)',
    label: 'Session Time',
    valueKey: 'time',
    subKey: 'timeSub',
    subColorKey: 'timeSubColor',
    accent: '#fbbf24',
  },
];

export default function StatCards({ totalAnalyses, mostDetected, avgConfidence, sessionTime }) {
  const data = {
    total:          totalAnalyses.toLocaleString(),
    totalSub:       totalAnalyses > 0 ? '↑ 12.5% vs last session' : 'Start analyzing to track',
    totalSubColor:  totalAnalyses > 0 ? '#22c55e' : '#475569',

    emotion:        mostDetected.emotion || '—',
    emotionSub:     mostDetected.pct ? `${mostDetected.pct}% of detections` : 'No data yet',
    emotionSubColor:'#94a3b8',

    conf:           avgConfidence != null ? `${avgConfidence.toFixed(1)}%` : '—',
    confSub:        avgConfidence != null ? '↑ 5.3% accuracy' : 'No data yet',
    confSubColor:   avgConfidence != null ? '#22c55e' : '#475569',

    time:           sessionTime,
    timeSub:        'Active session',
    timeSubColor:   '#6366f1',
  };

  return (
    <div className="grid grid-cols-4 gap-4">
      {CARDS.map(({ icon: Icon, iconGrad, iconGlow, label, valueKey, subKey, subColorKey, accent }, i) => (
        <motion.div
          key={label}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07, duration: 0.4 }}
          className="card-hover rounded-2xl p-5 relative overflow-hidden"
          style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}
        >
          {/* Subtle glow accent */}
          <div className="absolute -top-6 -right-6 rounded-full opacity-20 pointer-events-none"
            style={{ width: 80, height: 80, background: iconGlow, filter: 'blur(20px)' }} />

          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center justify-center rounded-xl flex-shrink-0"
              style={{ width: 38, height: 38, background: iconGrad, boxShadow: `0 4px 12px ${iconGlow}` }}>
              <Icon size={16} color="#fff" />
            </div>
            <div className="flex items-center gap-1 rounded-lg px-2 py-1"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <ArrowUpRight size={10} color={accent} />
              <span style={{ fontSize: 10, color: accent, fontWeight: 600 }}>Live</span>
            </div>
          </div>

          <div style={{ fontSize: 11, color: '#475569', fontWeight: 500, marginBottom: 4 }}>{label}</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.03em', lineHeight: 1, marginBottom: 6 }}>
            {data[valueKey]}
          </div>
          <div style={{ fontSize: 11, color: data[subColorKey], fontWeight: 500 }}>{data[subKey]}</div>
        </motion.div>
      ))}
    </div>
  );
}
