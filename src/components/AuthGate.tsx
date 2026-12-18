import React, { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { validateStrongPassword, validateUsername } from '../domain/security';
import { SidebarBrandLogo } from './Illustrations';

const RESET_CONFIRM_PHRASE = 'DELETE MY LOCAL DATA';

export function AuthGate() {
  const {
    gateState,
    initError,
    createWorkspace,
    unlockWorkspace,
    resetLockedWorkspace,
    settings,
    toggleTheme,
  } = useStore();

  const isSetup = gateState === 'setup';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetAcknowledge, setResetAcknowledge] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  if (gateState === 'initializing') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 app-canvas">
        <div className="surface-card rounded-3xl p-8 max-w-md w-full text-center">
          <div className="flex justify-center mb-4">
            <SidebarBrandLogo className="w-14 h-14" />
          </div>
          <h1 className="text-xl font-bold">Opening Local Workspace…</h1>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
            Initializing browser IndexedDB storage.
          </p>
        </div>
      </div>
    );
  }

  if (gateState === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 app-canvas">
        <div className="surface-card rounded-3xl p-8 max-w-lg w-full">
          <div className="flex items-center gap-3 text-red-600 mb-3">
            <ShieldAlert className="w-7 h-7 shrink-0" />
            <h1 className="text-xl font-bold">Local Storage Unavailable</h1>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {initError ??
              'IndexedDB is required to store your store data locally in this browser profile.'}
          </p>
          <p className="text-xs mt-4" style={{ color: 'var(--text-muted)' }}>
            Please enable site data/IndexedDB or use a standard desktop/mobile browser window.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      const userErr = validateUsername(username);
      if (userErr) {
        setError(userErr);
        return;
      }
      const passErr = validateStrongPassword(password, username);
      if (passErr) {
        setError(passErr);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else {
      if (!username.trim() || !password) {
        setError('Enter your workspace username and password.');
        return;
      }
    }

    setBusy(true);
    try {
      if (isSetup) {
        await createWorkspace(username, password);
      } else {
        await unlockWorkspace(username, password);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access local workspace.');
    } finally {
      setBusy(false);
    }
  };

  const openResetModal = () => {
    setResetAcknowledge(false);
    setResetPhrase('');
    setResetError(null);
    setResetModalOpen(true);
  };

  const handleConfirmForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);

    if (!resetAcknowledge) {
      setResetError('Please confirm that you understand all local workspace data will be permanently deleted.');
      return;
    }
    if (resetPhrase.trim() !== RESET_CONFIRM_PHRASE) {
      setResetError(`Please type "${RESET_CONFIRM_PHRASE}" exactly to confirm.`);
      return;
    }

    setResetBusy(true);
    try {
      await resetLockedWorkspace();
      setResetModalOpen(false);
      setResetAcknowledge(false);
      setResetPhrase('');
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setError(null);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset local workspace.');
    } finally {
      setResetBusy(false);
    }
  };

  const passwordChecks = [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number or symbol', ok: /[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password) },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8 app-canvas">
      <div className="surface-card rounded-[28px] overflow-hidden max-w-4xl w-full grid md:grid-cols-5">
        {/* Left Navy Branding Column */}
        <div className="sidebar-navy text-white p-7 sm:p-9 md:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-7">
              <SidebarBrandLogo className="w-11 h-11 shrink-0" />
              <div>
                <div className="font-bold text-lg leading-tight">Grocery Store</div>
                <div className="text-sm text-indigo-200 font-medium">Manager</div>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-emerald-300 mb-4">
              <HardDrive className="w-3.5 h-3.5" />
              Local-First Browser Storage
            </div>

            <h2 className="text-2xl font-bold leading-snug mb-3">
              {isSetup ? 'Create Local Workspace' : 'Unlock Workspace'}
            </h2>
            <p className="text-sm text-indigo-100/80 leading-relaxed">
              {isSetup
                ? 'Set a custom username and strong password to gate your store workspace on this browser and device.'
                : 'Enter your local workspace credentials to access your inventory, sales, and reports.'}
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 space-y-2.5 text-xs text-indigo-100/80">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>
                Business records are stored locally in IndexedDB on this browser profile—not synced to a cloud server.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                No server-side password reset exists. Export JSON backups regularly to transfer or recover data.
              </span>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="p-7 sm:p-9 md:col-span-3 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold">
                {isSetup ? 'First-Run Workspace Setup' : 'Welcome Back'}
              </h1>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                {isSetup
                  ? 'This workspace belongs only to this browser profile on this device.'
                  : 'Local credentials do not retrieve data from another device.'}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-interactive px-3 py-1.5 rounded-full text-xs font-semibold border"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {settings.theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="ws-username">
                Workspace Username
              </label>
              <input
                id="ws-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isSetup ? 'Choose a distinctive username' : 'Enter workspace username'}
                className="w-full px-4 py-2.5 rounded-xl text-sm border"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="ws-password">
                Password
              </label>
              <div className="relative">
                <input
                  id="ws-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSetup ? 'Create a strong password' : 'Enter workspace password'}
                  className="w-full px-4 py-2.5 pr-11 rounded-xl text-sm border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" htmlFor="ws-confirm">
                    Confirm Password
                  </label>
                  <input
                    id="ws-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full px-4 py-2.5 rounded-xl text-sm border"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                    }}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {passwordChecks.map((check) => (
                    <div
                      key={check.label}
                      className={`text-xs flex items-center gap-1.5 ${
                        check.ok ? 'text-emerald-600 font-semibold' : ''
                      }`}
                      style={!check.ok ? { color: 'var(--text-muted)' } : undefined}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          check.ok ? 'bg-emerald-500' : 'bg-slate-400/50'
                        }`}
                      />
                      {check.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-interactive w-full py-3 px-5 rounded-xl font-semibold text-sm text-white nav-pill-active flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {isSetup ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              {busy
                ? isSetup
                  ? 'Creating Workspace…'
                  : 'Verifying…'
                : isSetup
                ? 'Create Local Workspace'
                : 'Unlock Workspace'}
            </button>

            {!isSetup && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={openResetModal}
                  className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Forgot Password? Reset Workspace
                </button>
              </div>
            )}
          </form>

          <p className="text-[11px] mt-5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Security note: This local gate protects workspace access inside this app session. Anyone with full access to this device or browser developer tools can inspect or clear browser storage.
          </p>
        </div>
      </div>

      {resetModalOpen && !isSetup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-reset-title"
        >
          <div className="surface-card rounded-3xl max-w-md w-full p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-500/15 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="forgot-reset-title" className="text-lg font-bold">
                    Reset Workspace?
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Permanent Factory Reset
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                aria-label="Close reset dialog"
                className="p-1.5 rounded-xl hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 space-y-2 mb-4">
              <p className="font-bold">Permanent Data-Loss Warning</p>
              <p>
                Because your workspace is stored locally with no server password reset, resetting it will permanently delete all local workspace data in this browser—including all products, categories, sales, images, stock movements, and settings.
              </p>
              <p>This action cannot be undone and old data cannot be recovered. Afterward, you can create a new username and password.</p>
            </div>

            <form onSubmit={handleConfirmForgotReset} className="space-y-3.5">
              <label className="flex items-start gap-2.5 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetAcknowledge}
                  onChange={(e) => setResetAcknowledge(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span>
                  I understand all local products, sales, images, and records will be permanently deleted.
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="forgot-reset-phrase">
                  Type <span className="font-mono text-red-600">{RESET_CONFIRM_PHRASE}</span>
                </label>
                <input
                  id="forgot-reset-phrase"
                  type="text"
                  value={resetPhrase}
                  onChange={(e) => setResetPhrase(e.target.value)}
                  placeholder={RESET_CONFIRM_PHRASE}
                  className="w-full px-3.5 py-2 rounded-xl text-sm border font-mono"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  required
                />
              </div>

              {resetError && (
                <div role="alert" className="text-xs text-red-600 font-medium">
                  {resetError}
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="btn-interactive flex-1 py-2.5 rounded-xl text-sm font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="btn-interactive flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  {resetBusy ? 'Resetting…' : 'Reset Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
