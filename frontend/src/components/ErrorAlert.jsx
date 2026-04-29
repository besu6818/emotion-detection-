import { motion } from 'framer-motion';
import { AlertTriangle, X, WifiOff, Clock, ServerCrash } from 'lucide-react';

// Map error codes to friendlier icons + copy
const ERROR_META = {
  NETWORK_ERROR: { icon: WifiOff,     title: 'Connection Failed',  color: '#f87171' },
  TIMEOUT:       { icon: Clock,       title: 'Request Timed Out',  color: '#f59e0b' },
  HTTP_500:      { icon: ServerCrash, title: 'Server Error',       color: '#f87171' },
  HTTP_413:      { icon: AlertTriangle, title: 'File Too Large',   color: '#f59e0b' },
  HTTP_400:      { icon: AlertTriangle, title: 'Invalid Request',  color: '#f59e0b' },
};

export default function ErrorAlert({ message, code, onDismiss }) {
  const meta = ERROR_META[code] || { icon: AlertTriangle, title: 'Error', color: '#f87171' };
  const Icon = meta.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0,  scale: 1    }}
      exit={{    opacity: 0, y: -6, scale: 0.98 }}
      className="flex items-start gap-3 rounded-xl p-4"
      style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)' }}
      role="alert"
    >
      <div className="flex items-center justify-center rounded-lg flex-shrink-0 mt-0.5"
        style={{ width: 28, height: 28, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.2)' }}>
        <Icon size={13} color={meta.color} />
      </div>

      <div className="flex-1 min-w-0">
        <div style={{ fontSize: 12, fontWeight: 700, color: '#fca5a5', marginBottom: 2 }}>
          {meta.title}
        </div>
        <div style={{ fontSize: 12, color: '#f87171', lineHeight: 1.5 }}>{message}</div>
      </div>

      {onDismiss && (
        <button onClick={onDismiss}
          className="flex items-center justify-center rounded-lg flex-shrink-0"
          style={{ width: 24, height: 24, background: 'rgba(239,68,68,0.1)', border: 'none', cursor: 'pointer' }}
          aria-label="Dismiss error">
          <X size={12} color="#f87171" />
        </button>
      )}
    </motion.div>
  );
}
