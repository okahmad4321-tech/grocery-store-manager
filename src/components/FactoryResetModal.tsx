import React, { useState } from 'react';
import { AlertTriangle, Download, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function FactoryResetModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { workspace, exportBackup, factoryReset } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const expectedPhrase = 'DELETE MY LOCAL DATA';

  const handleExportFirst = async () => {
    try {
      const payload = await exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      anchor.href = url;
      anchor.download = `grocery-store-backup-${dateStr}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export backup.');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (confirmPhrase.trim() !== expectedPhrase) {
      setError(`Please type "${expectedPhrase}" exactly to confirm.`);
      return;
    }
    setBusy(true);
    try {
      await factoryReset(username, password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Factory reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="factory-reset-title"
    >
      <div className="surface-card rounded-3xl max-w-md w-full p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-500/15 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="factory-reset-title" className="text-lg font-bold">
                Factory Reset Workspace
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Permanent deletion on this browser profile
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl hover:bg-slate-500/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 space-y-2 mb-4">
          <p className="font-semibold">
            This permanently deletes all local categories, products, images, sales, stock movements, and settings for workspace "{workspace?.username}" from this browser.
          </p>
          <p>After reset, the app returns to first-run workspace setup. This cannot be undone.</p>
        </div>

        <button
          type="button"
          onClick={handleExportFirst}
          className="btn-interactive w-full mb-4 py-2.5 px-4 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Download className="w-4 h-4 text-indigo-500" />
          Export JSON Backup Before Reset
        </button>

        <form onSubmit={handleReset} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1" htmlFor="reset-user">
              Confirm Username
            </label>
            <input
              id="reset-user"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter current workspace username"
              className="w-full px-3.5 py-2 rounded-xl text-sm border"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" htmlFor="reset-pass">
              Confirm Password
            </label>
            <input
              id="reset-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter current workspace password"
              className="w-full px-3.5 py-2 rounded-xl text-sm border"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" htmlFor="reset-phrase">
              Type <span className="font-mono text-red-600">{expectedPhrase}</span>
            </label>
            <input
              id="reset-phrase"
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder={expectedPhrase}
              className="w-full px-3.5 py-2 rounded-xl text-sm border font-mono"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              required
            />
          </div>

          {error && (
            <div role="alert" className="text-xs text-red-600 font-medium">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-interactive flex-1 py-2.5 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-interactive flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {busy ? 'Resetting…' : 'Delete All Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
