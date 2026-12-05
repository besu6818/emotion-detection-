
import { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  History, Trash2, Search, SlidersHorizontal, X,
  ChevronLeft, ChevronRight, Download, Eye,
  Camera, Upload, ArrowUpDown, ArrowUp, ArrowDown,
  CheckSquare, Square, AlertTriangle,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import { useTheme } from '../hooks/useTheme';
import { getHistory, deleteRecord, deleteRecords, clearHistory } from '../utils/historyStorage';

// ── Constants ─────────────────────────────────────────────────────────────────
const EMOJIS = { Angry: '😡', Disgust: '🤢', Fear: '😨', Happy: '😄', Neutral: '😐', Sad: '😢', Surprise: '😲', Uncertain: '🎭', Unknown: '❔' };
const COLORS = { Angry: '#ef4444', Disgust: '#84cc16', Fear: '#8b5cf6', Happy: '#22c55e', Neutral: '#94a3b8', Sad: '#3b82f6', Surprise: '#f59e0b', Uncertain: '#6b7280', Unknown: '#64748b' };
const EMOTIONS = Object.keys(EMOJIS);
const PAGE_SIZE = 10;

// ── Deterministic mock thumbnail (colored SVG data-URL per emotion) ───────────
function mockThumb(emotion, id) {
  const col = (COLORS[emotion] || '#4f46e5').replace('#', '%23');
  const emoji = EMOJIS[emotion] || '🎭';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'>
    <rect width='80' height='80' rx='8' fill='${col}18'/>
    <rect x='1' y='1' width='78' height='78' rx='7' fill='none' stroke='${col}' stroke-width='1.5' stroke-opacity='0.3'/>
    <text x='40' y='48' font-size='28' text-anchor='middle' dominant-baseline='middle'>${emoji}</text>
    <text x='40' y='68' font-size='8' text-anchor='middle' fill='${col}' font-family='system-ui' font-weight='600'>#${id}</text>
  </svg>`;
  return `data:image/svg+xml,${svg}`;
}

// ── Seeded random ─────────────────────────────────────────────────────────────
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}

// ── Generate 60 realistic mock records ───────────────────────────────────────
function generateRecords() {
  const rng = seeded(7);
  const sources = ['Upload', 'Webcam'];
  const weights = [8, 3, 7, 35, 22, 14, 11];
  const now = Date.now();
  const records = [];

  for (let i = 1; i <= 60; i++) {
    // weighted emotion pick
    const roll = rng() * weights.reduce((a, b) => a + b, 0);
    let acc = 0, emotionIdx = 0;
    for (let j = 0; j < weights.length; j++) { acc += weights[j]; if (roll < acc) { emotionIdx = j; break; } }
    const emotion = EMOTIONS[emotionIdx];
    const confidence = +(55 + rng() * 43).toFixed(1);
    const source = sources[Math.floor(rng() * 2)];
    const msAgo = Math.floor(rng() * 7 * 24 * 60 * 60 * 1000);
    const date = new Date(now - msAgo);
    const faces = rng() > 0.85 ? 2 : 1;

    // per-emotion probabilities
    const raw = EMOTIONS.map(() => rng());
    const sum = raw.reduce((a, b) => a + b, 0);
    const probs = Object.fromEntries(EMOTIONS.map((e, j) => [e, +(raw[j] / sum).toFixed(3)]));
    // boost the detected emotion
    probs[emotion] = +(confidence / 100).toFixed(3);

    records.push({
      id: i,
      emotion,
      confidence,
      source,
      faces,
      date,
      dateStr: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      timeStr: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      thumb: mockThumb(emotion, i),
      probs,
      faceDetected: rng() > 0.08,
    });
  }
  return records.sort((a, b) => b.date - a.date);
}

const INITIAL_RECORDS = generateRecords();

// ── Sub-components ────────────────────────────────────────────────────────────

// Confidence bar pill
function ConfBar({ value, color }) {
  return (
    <div className="flex items-center gap-2">
      <div className="rounded-full overflow-hidden flex-shrink-0" style={{ width: 64, height: 4, background: 'rgba(30,45,74,0.8)' }}>
        <motion.div className="h-full rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          style={{ background: color }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, color, fontFamily: 'monospace', minWidth: 36 }}>
        {value.toFixed(0)}%
      </span>
    </div>
  );
}

// Sort icon helper
function SortIcon({ field, sortField, sortDir }) {
  if (sortField !== field) return <ArrowUpDown size={11} color="#334155" />;
  return sortDir === 'asc'
    ? <ArrowUp size={11} color="#818cf8" />
    : <ArrowDown size={11} color="#818cf8" />;
}

// Image preview modal
function PreviewModal({ record, onClose }) {
  if (!record) return null;
  const col = COLORS[record.emotion];
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="rounded-2xl overflow-hidden flex flex-col"
        style={{ background: '#0d1117', border: `1px solid ${col}44`, maxWidth: 420, width: '100%', boxShadow: `0 24px 80px rgba(0,0,0,0.7)` }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid rgba(30,45,74,0.6)' }}>
          <div className="flex items-center gap-2">
            <span style={{ fontSize: 20 }}>{EMOJIS[record.emotion]}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: col }}>{record.emotion}</span>
          </div>
          <button onClick={onClose}
            className="flex items-center justify-center rounded-lg"
            style={{ width: 28, height: 28, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
            <X size={13} color="#64748b" />
          </button>
        </div>

        {/* Thumbnail */}
        <div className="flex items-center justify-center p-6"
          style={{ background: 'rgba(0,0,0,0.3)' }}>
          <img src={record.thumb} alt={record.emotion}
            style={{ width: 160, height: 160, borderRadius: 16, border: `2px solid ${col}44`, objectFit: 'cover' }} />
        </div>

        {/* Details */}
        <div className="p-5 flex flex-col gap-3">
          {/* Confidence */}
          <div>
            <div style={{ fontSize: 10, color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
              Confidence
            </div>
            <ConfBar value={record.confidence} color={col} />
          </div>

          {/* Probability breakdown */}
          <div>
            <div style={{ fontSize: 10, color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              All Emotions
            </div>
            <div className="flex flex-col gap-1.5">
              {Object.entries(record.probs)
                .sort((a, b) => b[1] - a[1])
                .map(([e, p]) => (
                  <div key={e} className="flex items-center gap-2">
                    <span style={{ fontSize: 11, width: 56, color: e === record.emotion ? '#e2e8f0' : '#475569', fontWeight: e === record.emotion ? 600 : 400 }}>{e}</span>
                    <div className="flex-1 rounded-full overflow-hidden" style={{ height: 3, background: 'rgba(30,45,74,0.8)' }}>
                      <div className="h-full rounded-full" style={{ width: `${p * 100}%`, background: COLORS[e] }} />
                    </div>
                    <span style={{ fontSize: 10, color: '#475569', width: 30, textAlign: 'right', fontFamily: 'monospace' }}>
                      {(p * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {/* Meta row */}
          <div className="flex items-center gap-3 pt-1" style={{ borderTop: '1px solid rgba(30,45,74,0.5)' }}>
            <div className="flex items-center gap-1.5">
              {record.source === 'Upload' ? <Upload size={11} color="#475569" /> : <Camera size={11} color="#475569" />}
              <span style={{ fontSize: 11, color: '#475569' }}>{record.source}</span>
            </div>
            <span style={{ fontSize: 11, color: '#334155' }}>·</span>
            <span style={{ fontSize: 11, color: '#475569' }}>{record.dateStr} {record.timeStr}</span>
            <span style={{ fontSize: 11, color: '#334155' }}>·</span>
            <span style={{ fontSize: 11, color: '#475569' }}>{record.faces} face{record.faces > 1 ? 's' : ''}</span>
          </div>

          {!record.faceDetected && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg"
              style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}>
              <AlertTriangle size={12} color="#f59e0b" />
              <span style={{ fontSize: 11, color: '#fcd34d' }}>No face detected — result may be less accurate</span>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// Delete confirm toast
function DeleteToast({ count, onConfirm, onCancel }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 px-5 py-3 rounded-2xl z-40"
      style={{ background: '#0d1117', border: '1px solid rgba(239,68,68,0.3)', boxShadow: '0 16px 48px rgba(0,0,0,0.6)', backdropFilter: 'blur(12px)' }}
    >
      <AlertTriangle size={15} color="#ef4444" />
      <span style={{ fontSize: 13, color: '#e2e8f0' }}>
        Delete <strong style={{ color: '#f87171' }}>{count}</strong> record{count > 1 ? 's' : ''}?
      </span>
      <button onClick={onConfirm}
        className="px-3 py-1.5 rounded-lg font-semibold"
        style={{ background: '#ef4444', color: '#fff', fontSize: 12, border: 'none', cursor: 'pointer' }}>
        Delete
      </button>
      <button onClick={onCancel}
        className="px-3 py-1.5 rounded-lg"
        style={{ background: 'rgba(255,255,255,0.06)', color: '#94a3b8', fontSize: 12, border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
        Cancel
      </button>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function HistoryPage() {
  const { theme, toggle } = useTheme();

  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [emotion, setEmotion] = useState('All');
  const [source, setSource] = useState('All');
  const [sortField, setSortField] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const [preview, setPreview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showFilter, setShowFilter] = useState(false);
  const [confRange, setConfRange] = useState([0, 100]);

  // Load history from localStorage on mount and set up auto-refresh
  useEffect(() => {
    const loadRecords = () => {
      const history = getHistory();
      setRecords(history);
    };

    loadRecords();

    // Refresh every 2 seconds to pick up new analyses
    const interval = setInterval(loadRecords, 2000);
    return () => clearInterval(interval);
  }, []);

  // ── Filtering + sorting ───────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let out = records.filter(r => {
      const matchEmotion = emotion === 'All' || r.emotion === emotion;
      const matchSource = source === 'All' || r.source === source;
      const matchSearch = !search || r.emotion.toLowerCase().includes(search.toLowerCase());
      const matchConf = r.confidence >= confRange[0] && r.confidence <= confRange[1];
      return matchEmotion && matchSource && matchSearch && matchConf;
    });

    out.sort((a, b) => {
      let av = a[sortField], bv = b[sortField];
      if (sortField === 'date') { av = a.date.getTime(); bv = b.date.getTime(); }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return out;
  }, [records, search, emotion, source, sortField, sortDir, confRange]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRecords = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Reset to page 1 when filters change — handled inline at each setter

  // ── Sort toggle ───────────────────────────────────────────────────────────
  const toggleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
    setPage(1);
  };

  // ── Selection ─────────────────────────────────────────────────────────────
  const allPageSelected = pageRecords.length > 0 && pageRecords.every(r => selected.has(r.id));
  const toggleAll = () => {
    setSelected(prev => {
      const next = new Set(prev);
      if (allPageSelected) pageRecords.forEach(r => next.delete(r.id));
      else pageRecords.forEach(r => next.add(r.id));
      return next;
    });
  };
  const toggleOne = (id) => setSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  // ── Delete ────────────────────────────────────────────────────────────────
  const confirmDelete = () => {
    if (deleteTarget === 'all') {
      clearHistory();
      setRecords([]);
      setSelected(new Set());
    } else if (deleteTarget === 'selected') {
      deleteRecords([...selected]);
      setRecords(r => r.filter(rec => !selected.has(rec.id)));
      setSelected(new Set());
    } else if (deleteTarget !== null) {
      // single row id
      deleteRecord(deleteTarget);
      setRecords(r => r.filter(rec => rec.id !== deleteTarget));
      setSelected(prev => { const n = new Set(prev); n.delete(deleteTarget); return n; });
    }
    setDeleteTarget(null);
    setPage(1);
  };

  const cancelDelete = () => setDeleteTarget(null);

  // ── Export CSV ────────────────────────────────────────────────────────────
  const exportCSV = () => {
    const rows = [['ID', 'Emotion', 'Confidence', 'Source', 'Faces', 'Date', 'Time', 'Face Detected']];
    filtered.forEach(r => rows.push([r.id, r.emotion, r.confidence, r.source, r.faces, r.dateStr, r.timeStr, r.faceDetected]));
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'emotion_history.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  // ── Column header ─────────────────────────────────────────────────────────
  const ColHead = ({ label, field, style }) => (
    <button onClick={() => toggleSort(field)}
      className="flex items-center gap-1.5 group"
      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, ...style }}>
      <span style={{ fontSize: 11, fontWeight: 600, color: sortField === field ? '#818cf8' : '#334155', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
        {label}
      </span>
      <SortIcon field={field} sortField={sortField} sortDir={sortDir} />
    </button>
  );

  const activeFilters = (emotion !== 'All' ? 1 : 0) + (source !== 'All' ? 1 : 0) + (confRange[0] > 0 || confRange[1] < 100 ? 1 : 0);

  return (
    <div className="flex flex-col flex-1 overflow-hidden min-w-0">
      <Topbar theme={theme} onToggle={toggle}
        title="History"
        subtitle={`${records.length} total analyses · ${filtered.length} matching`} />

      <main className="flex-1 overflow-hidden p-6 flex flex-col gap-4" style={{ minHeight: 0 }}>

        {/* ── Toolbar ── */}
        <div className="flex items-center gap-3 flex-wrap">

          {/* Search */}
          <div className="relative flex items-center flex-shrink-0">
            <Search size={13} color="#475569" className="absolute left-3 pointer-events-none" />
            <input value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search emotion…"
              className="rounded-xl pl-8 pr-4 py-2 outline-none"
              style={{
                background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)', color: '#e2e8f0', fontSize: 13, width: 200,
                boxShadow: search ? '0 0 0 2px rgba(79,70,229,0.2)' : 'none', transition: 'box-shadow 0.2s'
              }} />
            {search && (
              <button onClick={() => { setSearch(''); setPage(1); }}
                className="absolute right-2.5 flex items-center justify-center rounded"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
                <X size={11} color="#475569" />
              </button>
            )}
          </div>

          {/* Emotion pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {['All', ...EMOTIONS].map(e => {
              const active = emotion === e;
              const col = COLORS[e];
              return (
                <motion.button key={e} whileTap={{ scale: 0.95 }}
                  onClick={() => { setEmotion(e); setPage(1); }}
                  style={{
                    padding: '5px 11px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                    cursor: 'pointer', border: 'none',
                    background: active ? (col ? `${col}22` : 'rgba(99,102,241,0.2)') : 'rgba(255,255,255,0.04)',
                    color: active ? (col || '#818cf8') : '#475569',
                    outline: active ? `1px solid ${col ? col + '44' : 'rgba(99,102,241,0.4)'}` : '1px solid transparent',
                    transition: 'all 0.15s',
                  }}>
                  {e !== 'All' && EMOJIS[e]} {e}
                </motion.button>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="ml-auto flex items-center gap-2">
            {/* Advanced filter toggle */}
            <button onClick={() => setShowFilter(f => !f)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl"
              style={{
                background: showFilter || activeFilters > 0 ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${showFilter || activeFilters > 0 ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.08)'}`,
                color: showFilter || activeFilters > 0 ? '#818cf8' : '#475569',
                cursor: 'pointer', fontSize: 12, fontWeight: 500,
              }}>
              <SlidersHorizontal size={12} />
              Filters
              {activeFilters > 0 && (
                <span className="flex items-center justify-center rounded-full text-xs font-bold"
                  style={{ width: 16, height: 16, background: '#6366f1', color: '#fff', fontSize: 9 }}>
                  {activeFilters}
                </span>
              )}
            </button>

            {/* Export */}
            <button onClick={exportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#475569', cursor: 'pointer', fontSize: 12 }}>
              <Download size={12} /> Export
            </button>

            {/* Delete selected */}
            {selected.size > 0 && (
              <motion.button initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                onClick={() => setDeleteTarget('selected')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold"
                style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', color: '#f87171', cursor: 'pointer', fontSize: 12 }}>
                <Trash2 size={12} /> Delete ({selected.size})
              </motion.button>
            )}

            {/* Clear all */}
            {records.length > 0 && selected.size === 0 && (
              <button onClick={() => setDeleteTarget('all')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl"
                style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.15)', color: '#f87171', cursor: 'pointer', fontSize: 12 }}>
                <Trash2 size={12} /> Clear All
              </button>
            )}
          </div>
        </div>

        {/* ── Advanced filter panel ── */}
        <AnimatePresence>
          {showFilter && (
            <motion.div
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden rounded-2xl"
              style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)' }}
            >
              <div className="p-4 flex flex-wrap gap-6 items-end">
                {/* Source filter */}
                <div>
                  <div style={{ fontSize: 11, color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
                    Source
                  </div>
                  <div className="flex gap-2">
                    {['All', 'Upload', 'Webcam', 'Live Camera'].map(s => (
                      <button key={s} onClick={() => { setSource(s); setPage(1); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                        style={{
                          fontSize: 12, cursor: 'pointer', border: 'none',
                          background: source === s ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
                          color: source === s ? '#818cf8' : '#475569',
                          outline: source === s ? '1px solid rgba(99,102,241,0.35)' : '1px solid rgba(255,255,255,0.06)',
                        }}>
                        {s === 'Webcam' && <Camera size={11} />}
                        {s === 'Upload' && <Upload size={11} />}
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Confidence range */}
                <div className="flex-1" style={{ minWidth: 200 }}>
                  <div style={{ fontSize: 11, color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
                    Confidence: {confRange[0]}% – {confRange[1]}%
                  </div>
                  <div className="flex items-center gap-3">
                    <input type="range" min={0} max={100} value={confRange[0]}
                      onChange={e => { const v = +e.target.value; setConfRange(r => [Math.min(v, r[1] - 5), r[1]]); setPage(1); }}
                      style={{ flex: 1, accentColor: '#6366f1' }} />
                    <input type="range" min={0} max={100} value={confRange[1]}
                      onChange={e => { const v = +e.target.value; setConfRange(r => [r[0], Math.max(v, r[0] + 5)]); setPage(1); }}
                      style={{ flex: 1, accentColor: '#6366f1' }} />
                  </div>
                </div>

                {/* Reset */}
                <button onClick={() => { setSource('All'); setConfRange([0, 100]); setPage(1); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#475569', cursor: 'pointer', fontSize: 12 }}>
                  <X size={11} /> Reset
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Table ── */}
        <div className="rounded-2xl flex flex-col overflow-hidden"
          style={{ background: '#0d1117', border: '1px solid rgba(30,45,74,0.8)', flex: '1 1 auto', minHeight: 0 }}>

          {/* Table head — sticky so it stays visible while rows scroll */}
          <div className="grid items-center px-4 py-3 flex-shrink-0 sticky top-0 z-10"
            style={{ gridTemplateColumns: '36px 56px 1fr 140px 100px 80px 100px 80px', borderBottom: '1px solid rgba(30,45,74,0.6)', gap: 8, background: '#0d1117' }}>
            {/* Select all */}
            <button onClick={toggleAll} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
              {allPageSelected
                ? <CheckSquare size={15} color="#818cf8" />
                : <Square size={15} color="#334155" />}
            </button>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              IMG
            </span>
            <ColHead label="Emotion" field="emotion" />
            <ColHead label="Confidence" field="confidence" />
            <ColHead label="Source" field="source" />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Faces</span>
            <ColHead label="Date" field="date" />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Actions</span>
          </div>

          {/* Rows — scrollable area with sticky header above */}
          {pageRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-20">
              <div className="flex items-center justify-center rounded-2xl mb-4"
                style={{ width: 56, height: 56, background: 'rgba(30,45,74,0.4)', border: '1px solid rgba(30,45,74,0.6)' }}>
                <History size={24} color="#1e2d4a" />
              </div>
              <p style={{ fontSize: 14, fontWeight: 600, color: '#334155', margin: '0 0 4px' }}>No records found</p>
              <p style={{ fontSize: 12, color: '#1e2d4a', margin: 0 }}>Try adjusting your search or filters</p>
              {(search || emotion !== 'All' || source !== 'All') && (
                <button onClick={() => { setSearch(''); setEmotion('All'); setSource('All'); setConfRange([0, 100]); }}
                  className="mt-4 px-4 py-2 rounded-xl"
                  style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.25)', color: '#818cf8', cursor: 'pointer', fontSize: 12 }}>
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-y-auto" style={{ flex: '1 1 auto', minHeight: 0 }}>
              <AnimatePresence initial={false}>
                {pageRecords.map((r, i) => {
                  const col = COLORS[r.emotion];
                  const isSelected = selected.has(r.id);
                  return (
                    <motion.div key={r.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                      transition={{ delay: i * 0.03, duration: 0.25 }}
                      className="grid items-center px-4 py-3"
                      style={{
                        gridTemplateColumns: '36px 56px 1fr 140px 100px 80px 100px 80px',
                        gap: 8,
                        borderBottom: '1px solid rgba(30,45,74,0.35)',
                        background: isSelected ? 'rgba(99,102,241,0.06)' : 'transparent',
                        transition: 'background 0.15s',
                        cursor: 'default',
                      }}
                      onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.025)'; }}
                      onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                    >
                      {/* Checkbox */}
                      <button onClick={() => toggleOne(r.id)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
                        {isSelected
                          ? <CheckSquare size={15} color="#818cf8" />
                          : <Square size={15} color="#334155" />}
                      </button>

                      {/* Thumbnail */}
                      <div className="relative group/thumb" style={{ width: 44, height: 44 }}>
                        <img src={r.thumb} alt={r.emotion}
                          style={{ width: 44, height: 44, borderRadius: 8, border: `1px solid ${col}33`, objectFit: 'cover', display: 'block' }} />
                        {!r.faceDetected && (
                          <div className="absolute -top-1 -right-1 rounded-full flex items-center justify-center"
                            style={{ width: 14, height: 14, background: '#f59e0b', border: '1px solid #0d1117' }}>
                            <span style={{ fontSize: 8, color: '#fff', fontWeight: 700 }}>!</span>
                          </div>
                        )}
                      </div>

                      {/* Emotion */}
                      <div className="flex items-center gap-2 min-w-0">
                        <span style={{ fontSize: 18, flexShrink: 0 }}>{EMOJIS[r.emotion]}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: col, whiteSpace: 'nowrap' }}>{r.emotion}</span>
                      </div>

                      {/* Confidence */}
                      <ConfBar value={r.confidence} color={col} />

                      {/* Source */}
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-full w-fit"
                        style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}>
                        {r.source === 'Upload' ? <Upload size={10} color="#818cf8" /> : <Camera size={10} color="#818cf8" />}
                        <span style={{ fontSize: 11, color: '#818cf8', fontWeight: 500 }}>{r.source}</span>
                      </div>

                      {/* Faces */}
                      <span style={{ fontSize: 12, color: '#475569' }}>{r.faces}</span>

                      {/* Date */}
                      <div>
                        <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>{r.dateStr}</div>
                        <div style={{ fontSize: 10, color: '#334155' }}>{r.timeStr}</div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => setPreview(r)}
                          className="flex items-center justify-center rounded-lg transition-colors"
                          style={{ width: 28, height: 28, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', cursor: 'pointer' }}
                          title="Preview">
                          <Eye size={12} color="#64748b" />
                        </button>
                        <button onClick={() => setDeleteTarget(r.id)}
                          className="flex items-center justify-center rounded-lg transition-colors"
                          style={{ width: 28, height: 28, background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.15)', cursor: 'pointer' }}
                          title="Delete">
                          <Trash2 size={12} color="#f87171" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* ── Pagination ── */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between flex-shrink-0">
            <span style={{ fontSize: 12, color: '#334155' }}>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage === 1}
                className="flex items-center justify-center rounded-lg"
                style={{ width: 32, height: 32, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', cursor: safePage === 1 ? 'not-allowed' : 'pointer', opacity: safePage === 1 ? 0.4 : 1 }}>
                <ChevronLeft size={14} color="#64748b" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                .reduce((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) acc.push('…');
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) => p === '…'
                  ? <span key={`e${i}`} style={{ fontSize: 12, color: '#334155', padding: '0 4px' }}>…</span>
                  : (
                    <button key={p} onClick={() => setPage(p)}
                      className="flex items-center justify-center rounded-lg font-semibold"
                      style={{
                        width: 32, height: 32, fontSize: 12, cursor: 'pointer', border: 'none',
                        background: safePage === p ? 'linear-gradient(135deg,#4f46e5,#7c3aed)' : 'rgba(255,255,255,0.04)',
                        color: safePage === p ? '#fff' : '#475569',
                        boxShadow: safePage === p ? '0 2px 8px rgba(79,70,229,0.35)' : 'none',
                      }}>
                      {p}
                    </button>
                  )
                )}

              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages}
                className="flex items-center justify-center rounded-lg"
                style={{ width: 32, height: 32, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', cursor: safePage === totalPages ? 'not-allowed' : 'pointer', opacity: safePage === totalPages ? 0.4 : 1 }}>
                <ChevronRight size={14} color="#64748b" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ── Preview modal ── */}
      <AnimatePresence>
        {preview && <PreviewModal record={preview} onClose={() => setPreview(null)} />}
      </AnimatePresence>

      {/* ── Delete confirm toast ── */}
      <AnimatePresence>
        {deleteTarget !== null && (
          <DeleteToast
            count={
              deleteTarget === 'all' ? records.length :
                deleteTarget === 'selected' ? selected.size : 1
            }
            onConfirm={confirmDelete}
            onCancel={cancelDelete}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
