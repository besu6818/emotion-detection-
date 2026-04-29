import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ThemeToggle({ theme, onToggle }) {
  const dark = theme === 'dark';
  return (
    <button
      onClick={onToggle}
      title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      style={{
        width: 52, height: 28, borderRadius: 14, padding: 3,
        cursor: 'pointer', border: 'none', outline: 'none',
        background: dark ? '#1e2d4a' : '#e0e7ff',
        display: 'flex', alignItems: 'center', position: 'relative',
        flexShrink: 0,
      }}
    >
      <motion.div
        animate={{ x: dark ? 0 : 24 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        style={{
          width: 22, height: 22, borderRadius: '50%',
          background: dark
            ? 'linear-gradient(135deg,#4f46e5,#7c3aed)'
            : 'linear-gradient(135deg,#f59e0b,#f97316)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
        }}
      >
        {dark ? <Moon size={11} color="#fff" /> : <Sun size={11} color="#fff" />}
      </motion.div>
    </button>
  );
}
