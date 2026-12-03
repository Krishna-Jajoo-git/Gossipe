import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Ghost,
  LayoutDashboard,
  MessageSquareLock,
  PlusCircle,
  User,
  Moon,
  Sun,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { disconnectSocket } from '../sockets/socket';
import { useAuthStore } from '../stores/authStore';
import { Button, cn } from './ui';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, theme, toggleTheme, clearAuth } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore
    }
    disconnectSocket();
    clearAuth();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/join', label: 'Join Class', icon: PlusCircle },
    { to: '/dm', label: 'Direct Messages', icon: MessageSquareLock },
    { to: '/profile', label: 'Profile & Settings', icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile top bar */}
      <header className="md:hidden flex items-center justify-between px-4 h-14 bg-surface border-b border-subtle sticky top-0 z-30">
        <Link to="/dashboard" className="flex items-center gap-2 font-bold text-lg">
          <Ghost className="w-6 h-6 text-violet-500" />
          <span>Gossipe</span>
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </Button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={cn(
          'w-64 shrink-0 bg-surface border-r border-subtle flex flex-col justify-between p-4 z-20',
          'fixed inset-y-0 left-0 md:static transition-transform md:translate-x-0',
          mobileOpen ? 'translate-x-0 pt-16 md:pt-4' : '-translate-x-full'
        )}
      >
        <div className="space-y-6">
          <Link to="/dashboard" className="hidden md:flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center text-white shadow-md shadow-violet-600/30">
              <Ghost className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight">Gossipe</div>
              <div className="text-[11px] text-muted">Anonymous Campus</div>
            </div>
          </Link>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                    active
                      ? 'bg-violet-600/15 text-violet-400 border border-violet-500/25'
                      : 'text-muted hover:bg-surface-alt'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-subtle">
          <div className="px-2">
            <div className="text-sm font-medium truncate">{user?.fullName}</div>
            <div className="text-xs text-muted truncate">{user?.collegeName}</div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" /> Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" /> Dark
                </>
              )}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Logout">
              <LogOut className="w-4 h-4 text-rose-400" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">{children}</main>
    </div>
  );
}

