import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  FileText,
  Home,
  Lock,
  Menu,
  Moon,
  Package,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { FactoryResetModal } from './FactoryResetModal';
import { SidebarBrandLogo } from './Illustrations';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: Home },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/receipt-settings', label: 'Receipt Settings', icon: ReceiptText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { workspace, settings, toggleTheme, lockWorkspace, globalSearch, setGlobalSearch } =
    useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.pathname !== '/inventory' && location.pathname !== '/sales') {
      navigate('/inventory');
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full p-5 text-white select-none">
      {/* Brand */}
      <div className="flex items-center justify-between mb-8 px-1">
        <div className="flex items-center gap-3">
          <SidebarBrandLogo className="w-10 h-10 shrink-0" />
          <div className="leading-tight">
            <div className="font-bold text-[15px] tracking-tight">Grocery Store</div>
            <div className="font-bold text-[15px] tracking-tight text-slate-200">Manager</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-2">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `btn-interactive flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold ${
                isActive
                  ? 'nav-pill-active text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Bottom Factory Reset */}
      <div className="pt-4 mt-4 border-t border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setResetOpen(true);
          }}
          className="btn-interactive w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-indigo-400/35 text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Factory Reset</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen p-0 lg:p-5 flex justify-center">
      <div
        className="w-full max-w-[1440px] flex overflow-hidden lg:rounded-[26px] app-canvas"
        style={{ boxShadow: 'var(--shadow-shell)' }}
      >
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-[236px] shrink-0 sidebar-navy no-print">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex no-print">
            <div
              className="fixed inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-64 max-w-[80vw] sidebar-navy h-full">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace Panel */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header */}
          <header
            className="no-print px-4 sm:px-7 py-4 flex items-center justify-between gap-3 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3 flex-1 max-w-xl">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <Menu className="w-5 h-5" />
              </button>

              <form onSubmit={handleSearchSubmit} className="relative flex-1">
                <Search
                  className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search products..."
                  aria-label="Search products"
                  className="w-full pl-11 pr-4 py-2.5 rounded-full text-sm border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </form>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={lockWorkspace}
                title={`Lock local workspace (${workspace?.username ?? ''})`}
                className="btn-interactive px-3 py-2 rounded-full text-xs font-semibold border flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Lock className="w-3.5 h-3.5 text-indigo-500" />
                <span className="hidden sm:inline">{workspace?.username}</span>
                <span className="text-[11px] opacity-75">· Lock</span>
              </button>

              {/* Light / Dark Theme Toggle Pill */}
              <div
                className="flex items-center p-1 rounded-full border"
                style={{
                  backgroundColor: 'var(--bg-pill)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => settings.theme !== 'dark' && toggleTheme()}
                  aria-label="Dark theme"
                  className={`btn-interactive p-1.5 rounded-full cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => settings.theme !== 'light' && toggleTheme()}
                  aria-label="Light theme"
                  className={`btn-interactive p-1.5 rounded-full cursor-pointer ${
                    settings.theme === 'light'
                      ? 'bg-white text-amber-500 shadow-xs'
                      : 'text-slate-300'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Route View */}
          <main className="flex-1 p-4 sm:p-7 overflow-x-hidden">{children}</main>
        </div>
      </div>

      <FactoryResetModal open={resetOpen} onClose={() => setResetOpen(false)} />
    </div>
  );
}
