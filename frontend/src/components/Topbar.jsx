import { useState } from 'react';
import { Search, Sun, Moon, Bell, Command, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useBackendStatus } from '../hooks/useBackendStatus';

// ── Backend status pill ───────────────────────────────────────────────────────
function BackendStatus() {
  const { status, latencyMs, refresh } = useBackendStatus(12_000);

  const cfg = {
    checking: { color: 'var(--text-muted)', dot: 'var(--text-muted)', label: 'Connecting' },
    online:   { color: '#22c55e',           dot: '#22c55e',           label: 'API Online'  },
    offline:  { color: '#ef4444',           dot: '#ef4444',           label: 'API Offline' },
  }[status];

  return (
    <button
      onClick={refresh}
      title="Click to re-check backend status"
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
      style={{
        background: 'var(--surface-hover)', border: '1px solid var(--border)',
        cursor: 'pointer',
        // subtle color tint when offline
        outline: status === 'offline' ? '1px solid rgba(239,68,68,0.25)' : 'none',
      }}
    >
      {/* Status dot */}
      <div className="relative flex-shrink-0" style={{ width: 7, height: 7 }}>
        <div className="rounded-full w-full h-full" style={{ background: cfg.dot }} />
        {status === 'online' && (
          <div className="absolute inset-0 rounded-full animate-ping"
            style={{ background: cfg.dot, opacity: 0.4 }} />
        )}
        {status === 'checking' && (
          <motion.div className="absolute inset-0 rounded-full"
            style={{ background: cfg.dot }}
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 1.2, repeat: Infinity }} />
        )}
      </div>

      {/* Label */}
      <span style={{ fontSize: 12, fontWeight: 500, color: cfg.color }}>{cfg.label}</span>

      {/* Latency badge — only when online */}
      {status === 'online' && latencyMs != null && (
        <span className="px-1.5 py-0.5 rounded"
          style={{
            fontSize: 10, fontWeight: 600,
            background: latencyMs < 200 ? 'rgba(34,197,94,0.12)' : latencyMs < 600 ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)',
            color:      latencyMs < 200 ? '#22c55e'              : latencyMs < 600 ? '#f59e0b'              : '#ef4444',
          }}>
          {latencyMs}ms
        </span>
      )}

      {/* Refresh icon */}
      <RefreshCw size={10} color="var(--text-faint)"
        style={{ animation: status === 'checking' ? 'spin 1s linear infinite' : 'none' }} />
    </button>
  );
}

// ── Theme toggle pill ─────────────────────────────────────────────────────────
function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      onClick={onToggle}
      className="theme-toggle"
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      <div className="theme-toggle-thumb">
        <AnimatePresence mode="wait">
          {isDark
            ? <motion.div key="moon"
                initial={{ rotate: -30, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0,   opacity: 1, scale: 1   }}
                exit={{    rotate:  30, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}>
                <Moon size={11} color="#fff" />
              </motion.div>
            : <motion.div key="sun"
                initial={{ rotate:  30, opacity: 0, scale: 0.7 }}
                animate={{ rotate:  0,  opacity: 1, scale: 1   }}
                exit={{    rotate: -30, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}>
                <Sun size={11} color="#fff" />
              </motion.div>
          }
        </AnimatePresence>
      </div>
    </button>
  );
}

// ── Topbar ────────────────────────────────────────────────────────────────────
export default function Topbar({ theme, onToggle, title = 'Dashboard', subtitle }) {
  const [search,  setSearch]  = useState('');
  const [focused, setFocused] = useState(false);
  const isDark = theme === 'dark';

  return (
    <header
      className="topbar flex items-center justify-between flex-shrink-0 px-6"
      style={{ height: 60 }}
    >
      {/* Left: page title */}
      <div>
        <h1 style={{
          fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: '-0.02em',
          color: 'var(--text-primary)',
        }}>
          {title}
        </h1>
        {subtitle && (
          <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>{subtitle}</p>
        )}
      </div>

      {/* Centre: search */}
      <motion.div
        animate={{ width: focused ? 280 : 220 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="relative hidden md:flex items-center"
      >
        <Search size={13} color="var(--text-muted)" className="absolute left-3 pointer-events-none" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Search analyses…"
          className="input-theme w-full rounded-lg pl-8 pr-10 py-2"
          style={{ fontSize: 12 }}
        />
        <div className="absolute right-3 flex items-center gap-1 pointer-events-none">
          <Command size={10} color="var(--text-faint)" />
          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>K</span>
        </div>
      </motion.div>

      {/* Right: actions */}
      <div className="flex items-center gap-2">
        <BackendStatus />

        {/* Notification bell */}
        <button
          className="relative flex items-center justify-center rounded-lg"
          style={{
            width: 34, height: 34, cursor: 'pointer',
            background: 'var(--surface-hover)',
            border: '1px solid var(--border)',
          }}
          aria-label="Notifications"
        >
          <Bell size={14} color="var(--text-muted)" />
          <div className="absolute top-1.5 right-1.5 rounded-full"
            style={{ width: 5, height: 5, background: '#6366f1' }} />
        </button>

        {/* Theme toggle */}
        <ThemeToggle isDark={isDark} onToggle={onToggle} />

        {/* Avatar */}
        <div
          className="flex items-center justify-center rounded-full font-bold text-xs flex-shrink-0"
          style={{
            width: 32, height: 32, cursor: 'pointer',
            background: 'linear-gradient(135deg,#4f46e5,#7c3aed)',
            color: '#fff',
          }}
        >
          AI
        </div>
      </div>
    </header>
  );
}
