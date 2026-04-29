import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Brain, LayoutDashboard, Video, History, BarChart2, Settings, ChevronRight } from 'lucide-react';

const NAV = [
  { icon: LayoutDashboard, label: 'Dashboard',      to: '/',          badge: null   },
  { icon: Video,           label: 'Live Detection',  to: '/live',      badge: 'Live' },
  { icon: History,         label: 'History',         to: '/history',   badge: null   },
  { icon: BarChart2,       label: 'Analytics',       to: '/analytics', badge: null   },
  { icon: Settings,        label: 'Settings',        to: '/settings',  badge: null   },
];

export default function Sidebar() {
  return (
    <aside
      className="sidebar flex flex-col h-screen sticky top-0 overflow-y-auto flex-shrink-0"
      style={{ width: 240, zIndex: 10 }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center justify-center rounded-xl flex-shrink-0"
          style={{ width: 38, height: 38, background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', boxShadow: '0 4px 14px rgba(79,70,229,0.4)' }}>
          <Brain size={18} color="#fff" />
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
            EmotionAI
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 500 }}>
            Recognition Studio
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4">
        <div style={{
          fontSize: 10, fontWeight: 600, color: 'var(--text-faint)',
          letterSpacing: '0.08em', textTransform: 'uppercase', padding: '0 10px 10px',
        }}>
          Main Menu
        </div>

        {NAV.map(({ icon: Icon, label, to, badge }) => (
          <NavLink key={to} to={to} end={to === '/'} className="block mb-1"
            style={{ textDecoration: 'none' }}>
            {({ isActive }) => (
              <motion.div
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.97 }}
                className="relative flex items-center gap-3 rounded-xl w-full"
                style={{
                  padding: '9px 12px',
                  cursor: 'pointer',
                  border: isActive ? '1px solid rgba(79,70,229,0.3)' : '1px solid transparent',
                  background: isActive
                    ? 'linear-gradient(135deg,rgba(79,70,229,0.15),rgba(124,58,237,0.08))'
                    : 'transparent',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--surface-hover)'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                {/* Active indicator bar */}
                {isActive && (
                  <motion.div layoutId="nav-active-bar" className="absolute rounded-full"
                    style={{ left: 0, top: '50%', transform: 'translateY(-50%)', width: 3, height: 18, background: 'linear-gradient(180deg,#818cf8,#a78bfa)' }} />
                )}

                <Icon size={16} color={isActive ? '#818cf8' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />

                <span style={{
                  fontSize: 13, fontWeight: isActive ? 600 : 500, flex: 1, userSelect: 'none',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}>
                  {label}
                </span>

                {badge && (
                  <span style={{
                    fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 20, flexShrink: 0,
                    background: 'rgba(34,197,94,0.15)', color: '#22c55e',
                    border: '1px solid rgba(34,197,94,0.25)',
                  }}>
                    {badge}
                  </span>
                )}

                {isActive && <ChevronRight size={12} color="#818cf8" style={{ flexShrink: 0 }} />}
              </motion.div>
            )}
          </NavLink>
        ))}
      </nav>


    </aside>
  );
}
