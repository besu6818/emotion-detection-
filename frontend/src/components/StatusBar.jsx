import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, Activity } from 'lucide-react';

export default function StatusBar() {
  const [status, setStatus] = useState('checking'); // 'checking' | 'online' | 'offline'

  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch('http://localhost:8000/health', {
          signal: AbortSignal.timeout(3000),
        });
        setStatus(r.ok ? 'online' : 'offline');
      } catch {
        setStatus('offline');
      }
    };
    check();
    const id = setInterval(check, 10000);
    return () => clearInterval(id);
  }, []);

  const cfg = {
    checking: { icon: Activity,  color: 'var(--text-3)', label: 'Checking...' },
    online:   { icon: Wifi,      color: '#22c55e',       label: 'Backend Online' },
    offline:  { icon: WifiOff,   color: '#ef4444',       label: 'Backend Offline' },
  }[status];

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6,
      background: 'var(--bg-card)', border: '1px solid var(--border)',
      borderRadius: 20, padding: '5px 12px',
    }}>
      <cfg.icon size={13} color={cfg.color} />
      <span style={{ fontSize: 12, color: cfg.color, fontWeight: 500 }}>{cfg.label}</span>
    </div>
  );
}
