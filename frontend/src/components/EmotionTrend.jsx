import { motion } from 'framer-motion';
import { TrendingUp, BarChart2 } from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import { useState } from 'react';

const EMOTION_COLORS = {
  Happy: '#22c55e', Sad: '#3b82f6', Angry: '#ef4444',
  Surprise: '#f59e0b', Neutral: '#94a3b8', Disgust: '#84cc16', Fear: '#8b5cf6',
};
const EMOTIONS = Object.keys(EMOTION_COLORS);

function buildChartData(history) {
  const last = history.slice(-15);
  return last.map((h, i) => {
    const point = { name: h.time || `#${i + 1}`, confidence: Math.round(h.confidence) };
    EMOTIONS.forEach(e => { point[e] = h.emotion === e ? Math.round(h.confidence) : 0; });
    return point;
  });
}

function buildBarData(history) {
  const counts = EMOTIONS.reduce((a, e) => { a[e] = 0; return a; }, {});
  history.forEach(h => { if (counts[h.emotion] !== undefined) counts[h.emotion]++; });
  return EMOTIONS.map(e => ({ emotion: e, count: counts[e], color: EMOTION_COLORS[e] })).filter(d => d.count > 0);
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl p-3" style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
      <p style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>{label}</p>
      {payload.map(p => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="rounded-full" style={{ width: 6, height: 6, background: p.color }} />
          <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500 }}>{p.name}: {p.value}%</span>
        </div>
      ))}
    </div>
  );
};

export default function EmotionTrend({ history }) {
  const [view, setView] = useState('area');
  const chartData = buildChartData(history);
  const barData   = buildBarData(history);
  const isEmpty   = history.length === 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="rounded-2xl p-5"
      style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center rounded-lg"
            style={{ width: 30, height: 30, background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.2)' }}>
            <TrendingUp size={14} color="#818cf8" />
          </div>
          <div>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0', margin: 0 }}>Emotion Trend</h3>
            <p style={{ fontSize: 11, color: '#475569', margin: 0 }}>Last {Math.min(history.length, 15)} analyses</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Legend pills */}
          <div className="hidden lg:flex items-center gap-3 mr-2">
            {EMOTIONS.slice(0, 4).map(e => (
              <div key={e} className="flex items-center gap-1.5">
                <div className="rounded-full" style={{ width: 6, height: 6, background: EMOTION_COLORS[e] }} />
                <span style={{ fontSize: 10, color: '#475569' }}>{e}</span>
              </div>
            ))}
          </div>

          {/* View toggle */}
          <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid rgba(30,45,74,0.8)' }}>
            {[
              { id: 'area', icon: TrendingUp },
              { id: 'bar',  icon: BarChart2  },
            ].map(({ id, icon: Icon }) => (
              <button key={id} onClick={() => setView(id)}
                className="flex items-center justify-center transition-all"
                style={{
                  width: 30, height: 28, cursor: 'pointer', border: 'none',
                  background: view === id ? 'rgba(79,70,229,0.25)' : 'transparent',
                  color: view === id ? '#818cf8' : '#475569',
                }}>
                <Icon size={12} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      {isEmpty ? (
        <div className="flex flex-col items-center justify-center rounded-xl"
          style={{ height: 160, background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(30,45,74,0.6)' }}>
          <TrendingUp size={24} color="#1e2d4a" className="mb-2" />
          <p style={{ fontSize: 12, color: '#334155', margin: 0 }}>No trend data yet</p>
          <p style={{ fontSize: 11, color: '#1e2d4a', margin: '4px 0 0' }}>Analyze some images to see the chart</p>
        </div>
      ) : view === 'area' ? (
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <defs>
              {EMOTIONS.map(e => (
                <linearGradient key={e} id={`grad-${e}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={EMOTION_COLORS[e]} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={EMOTION_COLORS[e]} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,74,0.5)" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} domain={[0, 100]} />
            <Tooltip content={<CustomTooltip />} />
            {EMOTIONS.map(e => (
              <Area key={e} type="monotone" dataKey={e}
                stroke={EMOTION_COLORS[e]} strokeWidth={2}
                fill={`url(#grad-${e})`} dot={false} activeDot={{ r: 4 }} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={barData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,74,0.5)" vertical={false} />
            <XAxis dataKey="emotion" tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: '#334155' }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {barData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </motion.div>
  );
}
