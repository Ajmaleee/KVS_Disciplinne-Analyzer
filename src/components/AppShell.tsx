import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { BarChart3, FileText, History, LayoutDashboard, LogOut, MoreHorizontal, Settings, Upload, Users, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface Item { to: string; label: string; icon: LucideIcon }
const ITEMS: Item[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload Records', icon: Upload },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/history', label: 'Upload History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];
const PRIMARY = ITEMS.slice(0, 4);
const MORE = ITEMS.slice(4);

function Mark() {
  return (
    <div className="flex items-center gap-3">
      <div className="h-9 w-9 rounded bg-kvs grid place-items-center font-semibold text-ink" aria-hidden>KD</div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">Discipline Analytics</div>
        <div className="text-xs text-ink-mute">Kendriya Vidyalaya</div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { logout } = useAuth();
  const [more, setMore] = useState(false);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      {/* Sidebar: desktop and iPad landscape */}
      <aside className="hidden lg:flex flex-col bg-paper border-r border-line h-screen sticky top-0">
        <div className="px-5 py-5 border-b border-line"><Mark /></div>
        <nav className="flex-1 py-3" aria-label="Main">
          {ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 min-h-[44px] text-sm border-l-4 ${
                  isActive ? 'border-kvs bg-kvs-soft font-medium' : 'border-transparent text-ink-soft hover:bg-paper-warm'}`}>
              <Icon size={18} aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <button onClick={logout} className="flex items-center gap-3 px-5 min-h-[48px] text-sm text-ink-soft border-t border-line hover:bg-paper-warm">
          <LogOut size={18} aria-hidden /> Sign out
        </button>
      </aside>

      <div className="min-w-0">
        <header className="lg:hidden bg-paper border-b border-line px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]"><Mark /></header>
        <main className="px-4 md:px-8 py-6 pb-28 lg:pb-10 max-w-[1200px]"><Outlet /></main>
      </div>

      {/* Bottom bar: phones and iPad portrait */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-paper border-t border-line pb-[env(safe-area-inset-bottom)] z-20" aria-label="Main">
        <div className="grid grid-cols-5">
          {PRIMARY.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setMore(false)}
              className={({ isActive }) => `flex flex-col items-center justify-center gap-1 min-h-[56px] text-xs ${isActive ? 'font-semibold border-t-2 border-kvs' : 'text-ink-soft border-t-2 border-transparent'}`}>
              <Icon size={20} aria-hidden /> {label.replace(' Records', '')}
            </NavLink>
          ))}
          <button onClick={() => setMore((m) => !m)} aria-expanded={more}
            className="flex flex-col items-center justify-center gap-1 min-h-[56px] text-xs text-ink-soft border-t-2 border-transparent">
            <MoreHorizontal size={20} aria-hidden /> More
          </button>
        </div>
        {more && (
          <div className="absolute bottom-full right-2 mb-2 w-52 panel shadow-md py-1">
            {MORE.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={() => setMore(false)} className="flex items-center gap-3 px-4 min-h-[44px] text-sm hover:bg-paper-warm">
                <Icon size={18} aria-hidden /> {label}
              </NavLink>
            ))}
            <button onClick={logout} className="flex w-full items-center gap-3 px-4 min-h-[44px] text-sm border-t border-line hover:bg-paper-warm">
              <LogOut size={18} aria-hidden /> Sign out
            </button>
          </div>
        )}
      </nav>
    </div>
  );
}
