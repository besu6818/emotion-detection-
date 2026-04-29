import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart2, TrendingUp, PieChart as PieIcon,
  Activity, RefreshCw, ArrowUpRight, ArrowDownRight, Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart, Pie, Cell,
  LineChart, Line,
  BarChart, Bar,
  XAxis, YAxis, CartesianGrid,
  Tooltip, Legend,
  ReferenceLine,
} from 'recharts';
import Topbar from '../components/Topbar';
import { useTheme } from '../hooks/useTheme';

// ── Constants ─────────────────────────────────────────────────────────────────
const EMOTION_COLORS = {
  Angry:'#EF4444', Disgust:'#84CC16', Fear:'#8B5CF6',
  Happy:'#22c55e', Neutral:'#94A3B8', Sad:'#3B82F6', Surprise:'#F59E0B',
};
const EMOTIONS = Object.keys(EMOTION_COLORS);

// ── Deterministic seeded mock (matches backend seed=42) ───────────────────────
function seededRand(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}

function buildMockData() {
  const rng     = seededRand(42);
  const weights = [8, 3, 7, 35, 22, 14, 11];
  const emojis  = { Angry:'😡', Disgust:'🤢', Fear:'😨', Happy:'😄', Neutral:'😐', Sad:'😢', Surprise:'😲' };

  // Distribution
  const distribution = EMOTIONS.map((e, i) => ({
    emotion: e, color: EMOTION_COLORS[e], emoji: emojis[e],
    count: Math.round(weights[i] * (0.85 + rng() * 0.30)),
  }));
  const total = distribution.reduce((s, d) => s + d.count, 0);

  // Confidence series (30 points)
  let base = 72;
  const confidence_series = Array.from({ length: 30 }, (_, i) => {
    base += (rng() - 0.45) * 6;
    base  = Math.max(45, Math.min(97, base));
    const idx = Math.floor(rng() * EMOTIONS.length);
    return { index: i + 1, label: `#${i + 1}`, confidence: +base.toFixed(1), emotion: EMOTIONS[idx] };
  });

  // Daily detections (14 days)
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const daily_detections = Array.from({ length: 14 }, (_, d) => {
    const total_d = Math.max(0, Math.round(18 + (rng() - 0.5) * 12));
    const row = { date: days[(d + 3) % 7], total: total_d };
    let rem = total_d;
    EMOTIONS.slice(0, -1).forEach((e, i) => {
      const v = Math.round(rem * weights[i] / weights.slice(i).reduce((a, b) => a + b, 0));
      row[e] = v; rem -= v;
    });
    row[EMOTIONS[EMOTIONS.length - 1]] = rem;
    return row;
  });

  const avgConf = +(confidence_series.reduce((s, p) => s + p.confidence, 0) / confidence_series.length).toFixed(1);
  const top     = distribution.reduce((a, b) => a.count > b.count ? a : b);
  const week    = daily_detections.slice(-7).reduce((s, d) => s + d.total, 0);
  const prev    = daily_detections.slice(0, 7).reduce((s, d) => s + d.total, 0);

  return {
    distribution, confidence_series, daily_detections,
    summary: {
      total_analyses: total, avg_confidence: avgConf,
      top_emotion: top.emotion, top_emoji: top.emoji,
      week_total: week, week_delta_pct: +(((week - prev) / Math.max(prev, 1)) * 100).toFixed(1),
    },
  };
}

const MOCK = buildMockData();

// ── Custom tooltip ────────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#0a0e1a', border: '1px solid rgba(30,45,74,0.9)',
      borderRadius: 10, padding: '10px 14px', boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
    }}>
      {label && <p style={{ fontSize: 11, color: '#475569', margin: '0 0 6px', fontWeight: 500 }}>{label}</p>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 mb-1">
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: p.color || p.fill, flexShrink: 0 }} />
          <span style={{ fontSize: 12, color: '#94a3b8' }}>{p.name}:</span>
          <span style={{ fontSize: 12, color: '#f1f5f9', fontWeight: 600 }}>
            {typeof p.value === 'number' && p.name?.toLowerCase().includes('conf')
              ? `${p.value}%` : p.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// Custom pie label
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent, emotion }) {
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const r  = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x  = cx + r * Math.cos(-midAngle * RADIAN);
  const y  = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central"
      style={{ fontSize: 10, fontWeight: 700, pointerEvents: 'none' }}>
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
}

// ── Skeleton loader ───────────────────────────────────────────────────────────
function Skeleton({ h = 200 }) {
  return <div className="skeleton rounded-xl w-full" style={{ height: h }} />;
}

// ── Chart card wrapper ────────────────────────────────────────────────────────
function ChartCard({ title, subtitle, icon: Icon, iconColor = '#818cf8', iconBg = 'rgba(99,102,241,0.15)',
                     action, delay = 0, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="rounded-2xl flex flex-col"
      style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)', overflow: 'hidden' }}
    >
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(30,45,74,0.5)' }}>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center rounded-lg flex-shrink-0"
            style={{ width: 30, height: 30, background: iconBg, border: `1px solid ${iconColor}30` }}>
            <Icon size={14} color={iconColor} />
          </div>
          <div>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0', margin: 0 }}>{title}</h3>
            {subtitle && <p style={{ fontSize: 11, color: '#475569', margin: 0 }}>{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-5 flex-1">{children}</div>
    </motion.div>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, subUp, color, bg, border, icon: Icon, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="rounded-2xl p-5 relative overflow-hidden card-hover"
      style={{ background: bg, border: `1px solid ${border}` }}
    >
      <div className="absolute -top-4 -right-4 rounded-full opacity-20 pointer-events-none"
        style={{ width: 70, height: 70, background: color, filter: 'blur(18px)' }} />
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center justify-center rounded-xl"
          style={{ width: 36, height: 36, background: `${color}22`, border: `1px solid ${color}33` }}>
          <Icon size={16} color={color} />
        </div>
        {sub != null && (
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full"
            style={{ background: subUp ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                     border: `1px solid ${subUp ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}` }}>
            {subUp
              ? <ArrowUpRight size={10} color="#22c55e" />
              : <ArrowDownRight size={10} color="#ef4444" />}
            <span style={{ fontSize: 10, fontWeight: 600, color: subUp ? '#22c55e' : '#ef4444' }}>
              {Math.abs(sub)}%
            </span>
          </div>
        )}
      </div>
      <div style={{ fontSize: 11, color: '#475569', fontWeight: 500, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.03em', lineHeight: 1 }}>
        {value}
      </div>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function AnalyticsPage() {
  const { theme, toggle } = useTheme();

  // Try to fetch from backend; fall back to mock data if offline
  const [data,      setData]      = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [fetchErr,  setFetchErr]  = useState(null);
  const [lastFetch, setLastFetch] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFetchErr(null);
    try {
      const res = await fetch('http://localhost:8000/analytics', { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setData(json);
    } catch {
      // Backend unavailable — use deterministic mock so the page is never empty
      setData(MOCK);
      setFetchErr('Backend offline — showing demo data');
    } finally {
      setLoading(false);
      setLastFetch(new Date());
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const d       = data ?? MOCK;
  const summary = d.summary;
  const total   = d.distribution?.reduce((s, x) => s + x.count, 0) ?? 0;

  // ── KPI definitions ────────────────────────────────────────────────────────
  const kpis = [
    {
      label: 'Total Analyses', value: summary?.total_analyses ?? total,
      sub: summary?.week_delta_pct, subUp: (summary?.week_delta_pct ?? 0) >= 0,
      color: '#818cf8', bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.2)',
      icon: BarChart2, delay: 0,
    },
    {
      label: 'Avg Confidence', value: `${summary?.avg_confidence ?? '—'}%`,
      sub: null,
      color: '#22c55e', bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.2)',
      icon: TrendingUp, delay: 0.06,
    },
    {
      label: 'Top Emotion',
      value: `${summary?.top_emoji ?? ''} ${summary?.top_emotion ?? '—'}`,
      sub: null,
      color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.2)',
      icon: Activity, delay: 0.12,
    },
    {
      label: 'This Week', value: summary?.week_total ?? '—',
      sub: summary?.week_delta_pct, subUp: (summary?.week_delta_pct ?? 0) >= 0,
      color: '#38bdf8', bg: 'rgba(56,189,248,0.08)', border: 'rgba(56,189,248,0.2)',
      icon: Calendar, delay: 0.18,
    },
  ];

  return (
    <div className="flex flex-col flex-1 overflow-hidden min-w-0">
      <Topbar theme={theme} onToggle={toggle}
        title="Analytics"
        subtitle="Emotion distribution, confidence trends, and daily activity" />

      <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">

        {/* Offline notice */}
        <AnimatePresence>
          {fetchErr && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="flex items-center gap-3 px-4 py-2.5 rounded-xl"
              style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)' }}>
              <Activity size={13} color="#f59e0b" />
              <span style={{ fontSize: 12, color: '#fcd34d' }}>{fetchErr}</span>
              <button onClick={load}
                className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
                style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.2)', color: '#f59e0b', fontSize: 11, cursor: 'pointer' }}>
                <RefreshCw size={10} /> Retry
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* KPI row */}
        <div className="grid grid-cols-4 gap-4">
          {loading
            ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={110} />)
            : kpis.map(k => <KpiCard key={k.label} {...k} />)
          }
        </div>

        {/* Row 1: Pie + Bar distribution */}
        <div className="grid gap-5" style={{ gridTemplateColumns: '1fr 1fr' }}>

          {/* Pie chart */}
          <ChartCard title="Emotion Share" subtitle="Proportional breakdown"
            icon={PieIcon} delay={0.1}
            action={
              <span style={{ fontSize: 10, color: '#334155' }}>
                {total} total
              </span>
            }>
            {loading ? <Skeleton h={220} /> : (
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="55%" height={220}>
                  <PieChart>
                    <Pie data={d.distribution} cx="50%" cy="50%"
                      innerRadius={52} outerRadius={85}
                      dataKey="count" paddingAngle={2}
                      labelLine={false} label={PieLabel}>
                      {d.distribution.map((entry, i) => (
                        <Cell key={i} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>

                {/* Legend */}
                <div className="flex flex-col gap-2 flex-1">
                  {d.distribution
                    .slice()
                    .sort((a, b) => b.count - a.count)
                    .map(item => (
                      <div key={item.emotion} className="flex items-center gap-2">
                        <div className="rounded-full flex-shrink-0"
                          style={{ width: 8, height: 8, background: item.color }} />
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1 }}>
                          {item.emoji} {item.emotion}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: item.color }}>
                          {Math.round((item.count / total) * 100)}%
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </ChartCard>

          {/* Bar distribution */}
          <ChartCard title="Emotion Distribution" subtitle="Detection counts per emotion"
            icon={BarChart2} delay={0.15}>
            {loading ? <Skeleton h={220} /> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={d.distribution} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,74,0.5)" vertical={false} />
                  <XAxis dataKey="emotion" tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                    axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                    axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="count" name="Count" radius={[5, 5, 0, 0]} maxBarSize={40}>
                    {d.distribution.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>

        {/* Row 2: Line chart (confidence over time) */}
        <ChartCard title="Confidence Over Time" subtitle="Per-analysis confidence score"
          icon={TrendingUp} delay={0.2}
          action={
            <button onClick={load}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
              style={{ background: 'var(--surface-hover)', border: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer' }}>
              <RefreshCw size={10} /> Refresh
            </button>
          }>
          {loading ? <Skeleton h={200} /> : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={d.confidence_series} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="confGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#818cf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,74,0.5)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                  axisLine={false} tickLine={false} interval={4} />
                <YAxis domain={[40, 100]} tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                  axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <ReferenceLine y={75} stroke="rgba(99,102,241,0.3)" strokeDasharray="4 4"
                  label={{ value: 'avg', position: 'right', fontSize: 9, fill: '#475569' }} />
                <Line type="monotone" dataKey="confidence" name="Confidence"
                  stroke="#818cf8" strokeWidth={2} dot={false}
                  activeDot={{ r: 4, fill: '#818cf8', stroke: '#0d1117', strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Row 3: Stacked bar (detections per day) */}
        <ChartCard title="Detections Per Day" subtitle="Last 14 days by emotion"
          icon={Calendar} delay={0.25}>
          {loading ? <Skeleton h={200} /> : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={d.daily_detections} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,74,0.5)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                  axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-faint)' }}
                  axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  iconType="circle" iconSize={7}
                  wrapperStyle={{ fontSize: 11, paddingTop: 12 }}
                  formatter={v => <span style={{ color: 'var(--text-muted)' }}>{v}</span>}
                />
                {EMOTIONS.map(e => (
                  <Bar key={e} dataKey={e} name={e} stackId="a"
                    fill={EMOTION_COLORS[e]} maxBarSize={32}
                    radius={e === EMOTIONS[EMOTIONS.length - 1] ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Footer */}
        {lastFetch && (
          <p style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center' }}>
            Last updated {lastFetch.toLocaleTimeString()}
          </p>
        )}
      </main>
    </div>
  );
}
