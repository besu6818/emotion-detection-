import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import DashboardPage from './pages/DashboardPage';
import LivePage      from './pages/LivePage';
import HistoryPage   from './pages/HistoryPage';
import AnalyticsPage from './pages/AnalyticsPage';

// Placeholder for Settings (not yet built)
function SettingsPage() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center" style={{ color: '#475569', fontSize: 14 }}>
      ⚙️ Settings — coming soon
    </div>
  );
}

export default function App() {
  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#080c14' }}>
      <Sidebar />

      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <Routes>
          <Route path="/"          element={<DashboardPage />} />
          <Route path="/live"      element={<LivePage />} />
          <Route path="/history"   element={<HistoryPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/settings"  element={<SettingsPage />} />
          <Route path="*"          element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}
