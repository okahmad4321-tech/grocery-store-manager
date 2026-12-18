import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Lock,
  Plus,
  ReceiptText,
  Settings as SettingsIcon,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { BackupDataBundle, BackupSummary, RestoreMode, StorageUsageInfo } from '../domain/types';
import { FactoryResetModal } from '../components/FactoryResetModal';

function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsPage() {
  const {
    workspace,
    categories,
    settings,
    updateSetting,
    createCategory,
    deleteCategory,
    exportBackup,
    validateAndParseBackup,
    restoreBackup,
    getStorageUsage,
    lockWorkspace,
  } = useStore();

  const [storeName, setStoreName] = useState(settings.storeName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [autoLockMinutes, setAutoLockMinutes] = useState(String(settings.autoLockMinutes));

  const [newCategoryName, setNewCategoryName] = useState('');
  const [storageInfo, setStorageInfo] = useState<StorageUsageInfo | null>(null);

  // Backup / Restore state
  const [backupPassword, setBackupPassword] = useState('');
  const [restoreRawJson, setRestoreRawJson] = useState<string | null>(null);
  const [restoreFileName, setRestoreFileName] = useState<string | null>(null);
  const [restoreDecryptPass, setRestoreDecryptPass] = useState('');
  const [needsDecryptPass, setNeedsDecryptPass] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    data: BackupDataBundle;
    summary: BackupSummary;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('replace');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStoreName(settings.storeName);
    setCurrencySymbol(settings.currencySymbol);
    setAutoLockMinutes(String(settings.autoLockMinutes));
  }, [settings]);

  useEffect(() => {
    let active = true;
    getStorageUsage()
      .then((info) => {
        if (active) setStorageInfo(info);
      })
      .catch(() => {
        if (active) setStorageInfo(null);
      });
    return () => {
      active = false;
    };
  }, [getStorageUsage, categories.length]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedMinutes = Number(autoLockMinutes);
    if (!Number.isFinite(parsedMinutes) || parsedMinutes < 0 || parsedMinutes > 240) {
      setFeedback({ type: 'error', message: 'Auto-lock minutes must be between 0 and 240.' });
      return;
    }
    try {
      await updateSetting('storeName', storeName.trim() || 'Grocery Store');
      await updateSetting('currencySymbol', currencySymbol.trim() || 'Rs.');
      await updateSetting('autoLockMinutes', Math.round(parsedMinutes));
      setFeedback({ type: 'success', message: 'Workspace preferences saved locally.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save preferences.',
      });
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!newCategoryName.trim()) return;
    try {
      await createCategory(newCategoryName);
      setNewCategoryName('');
      setFeedback({ type: 'success', message: 'Category added.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to add category.',
      });
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setFeedback(null);
    try {
      await deleteCategory(id);
      setFeedback({ type: 'success', message: 'Category removed.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove category.',
      });
    }
  };

  const handleExportBackup = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const payload = await exportBackup(backupPassword.trim() || undefined);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `grocery-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        message: payload.encrypted
          ? 'Encrypted JSON backup downloaded. Keep your backup password safe for restore.'
          : 'Full JSON backup (including product images) downloaded.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Backup export failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const inspectBackupText = async (rawText: string, passphrase?: string) => {
    setFeedback(null);
    try {
      const parsed = await validateAndParseBackup(rawText, passphrase);
      setPendingRestore({ data: parsed.data, summary: parsed.summary });
      setNeedsDecryptPass(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid backup file.';
      if (message.toLowerCase().includes('encrypted')) {
        setNeedsDecryptPass(true);
      }
      setPendingRestore(null);
      setFeedback({ type: 'error', message });
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreFileName(file.name);
    setRestoreDecryptPass('');
    const text = await file.text();
    setRestoreRawJson(text);
    await inspectBackupText(text);
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setFeedback(null);
    setBusy(true);
    try {
      await restoreBackup(pendingRestore.data, restoreMode);
      setPendingRestore(null);
      setRestoreRawJson(null);
      setRestoreFileName(null);
      setRestoreDecryptPass('');
      const refreshed = await getStorageUsage();
      setStorageInfo(refreshed);
      setFeedback({
        type: 'success',
        message: 'Backup restored and committed atomically to local IndexedDB.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Restore failed; existing data unchanged.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl nav-pill-active text-white flex items-center justify-center shrink-0">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Settings &amp; Backup</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Manage local workspace preferences, categories, JSON backups, and device storage.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Link
            to="/receipt-settings"
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active flex items-center gap-2"
          >
            <ReceiptText className="w-4 h-4" />
            Configure Receipt
          </Link>
          <button
            type="button"
            onClick={lockWorkspace}
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <Lock className="w-4 h-4 text-indigo-500" />
            Lock Workspace ({workspace?.username})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
              : 'bg-red-500/10 text-red-600 border-red-500/20'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Store Preferences */}
        <form onSubmit={handleSavePreferences} className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-base">Workspace Preferences</h2>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1" htmlFor="set-store-name">
                Store Display Name
              </label>
              <input
                id="set-store-name"
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" htmlFor="set-currency">
                Currency Prefix
              </label>
              <input
                id="set-currency"
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" htmlFor="set-autolock">
              Auto-Lock Inactivity Timeout (minutes, 0 = disabled)
            </label>
            <input
              id="set-autolock"
              type="number"
              min="0"
              max="240"
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2 rounded-xl text-sm border"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <button
            type="submit"
            className="btn-interactive px-5 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active cursor-pointer"
          >
            Save Preferences
          </button>
        </form>

        {/* Categories */}
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-base">Product Categories</h2>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g., Food, Drinks)"
              aria-label="New category name"
              className="flex-1 px-3.5 py-2 rounded-xl text-sm border"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
            <button
              type="submit"
              className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>

          {categories.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              No categories yet. Add one here or directly inside the Add Product modal.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>{cat.name}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    aria-label={`Delete category ${cat.name}`}
                    className="text-red-500 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* JSON Export & Restore */}
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-indigo-500" />
            <h2 className="font-bold text-base">Backup &amp; Cross-Device Transfer (JSON)</h2>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Business records and product photos stay inside this browser profile on this device. To move data to another device or protect against cleared browser storage, export a JSON backup file and import it on the target device.
          </p>

          <div
            className="p-4 rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-bold">Export Full JSON Backup</div>
            <input
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder="Optional encryption password (leave blank for plain JSON)"
              aria-label="Optional backup encryption password"
              className="w-full px-3.5 py-2 rounded-xl text-xs border"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleExportBackup}
              className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export JSON Backup
            </button>
          </div>

          <div
            className="p-4 rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-bold">Restore from JSON Backup</div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleBackupFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
            >
              <Upload className="w-4 h-4 text-indigo-500" />
              {restoreFileName ? `Selected: ${restoreFileName}` : 'Choose Backup JSON File'}
            </button>

            {needsDecryptPass && restoreRawJson && (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={restoreDecryptPass}
                  onChange={(e) => setRestoreDecryptPass(e.target.value)}
                  placeholder="Enter backup decryption password"
                  className="flex-1 px-3 py-2 rounded-xl text-xs border"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                />
                <button
                  type="button"
                  onClick={() => inspectBackupText(restoreRawJson, restoreDecryptPass)}
                  className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active cursor-pointer"
                >
                  Decrypt
                </button>
              </div>
            )}

            {pendingRestore && (
              <div
                className="p-3.5 rounded-xl border space-y-3"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-xs font-bold text-emerald-600">
                  Backup Verified (v{pendingRestore.summary.schemaVersion})
                </div>
                <div className="text-[11px] space-y-1" style={{ color: 'var(--text-secondary)' }}>
                  <div>Source workspace: {pendingRestore.summary.sourceUsername}</div>
                  <div>
                    Exported: {new Date(pendingRestore.summary.exportedAt).toLocaleString()}
                  </div>
                  <div>
                    Contains: {pendingRestore.summary.counts.products} products,{' '}
                    {pendingRestore.summary.counts.productImages} images,{' '}
                    {pendingRestore.summary.counts.sales} sales,{' '}
                    {pendingRestore.summary.counts.categories} categories
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                    />
                    Replace current workspace
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'merge'}
                      onChange={() => setRestoreMode('merge')}
                    />
                    Merge records
                  </label>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmRestore}
                    className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active cursor-pointer"
                  >
                    Confirm Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRestore(null);
                      setRestoreRawJson(null);
                      setRestoreFileName(null);
                    }}
                    className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Storage Usage, Architecture & Danger Zone */}
        <div className="space-y-5">
          <div className="surface-card rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-indigo-500" />
              <h2 className="font-bold text-base">Local Browser Storage Usage</h2>
            </div>

            {storageInfo ? (
              <>
                <div className="text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
                  <div>
                    Browser Estimate:{' '}
                    <span className="font-bold text-current">
                      {storageInfo.supported
                        ? `${formatBytes(storageInfo.usedBytes)} used of ${formatBytes(
                            storageInfo.quotaBytes
                          )} (${storageInfo.percentUsed ?? 0}%)`
                        : 'StorageManager estimate unavailable in this browser'}
                    </span>
                  </div>
                  <div>
                    Records: {storageInfo.recordCounts.products} products ·{' '}
                    {storageInfo.recordCounts.productImages} image Blobs ·{' '}
                    {storageInfo.recordCounts.sales} sales ·{' '}
                    {storageInfo.recordCounts.stockMovements} movements
                  </div>
                </div>
                {storageInfo.percentUsed !== null && (
                  <div className="w-full h-2.5 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full nav-pill-active"
                      style={{ width: `${Math.max(2, storageInfo.percentUsed)}%` }}
                    />
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Loading storage estimate…
              </p>
            )}

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Note: Local IndexedDB capacity depends on your browser and device disk space and can be cleared if site data is wiped in browser settings.
            </p>
          </div>

          <div className="surface-card rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-indigo-500" />
              <h2 className="font-bold text-base">Architecture &amp; Danger Zone</h2>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              This release operates purely with local IndexedDB persistence. No cloud database, external API, or automatic cross-device sync is active.
            </p>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700 inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Factory Reset Local Workspace
            </button>
          </div>
        </div>
      </div>

      <FactoryResetModal open={resetOpen} onClose={() => setResetOpen(false)} />
    </div>
  );
}
