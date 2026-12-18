import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  ReceiptText,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildReceiptModel,
  DEFAULT_RECEIPT_SETTINGS,
  MAX_LOGO_DATA_URL_LENGTH,
  normalizeReceiptSettings,
  receiptSettingsFromCsv,
  receiptSettingsFromJson,
  receiptSettingsToCsv,
  receiptSettingsToJson,
  type ReceiptAdditionalField,
  type ReceiptSettings,
} from '../domain/receipt';
import { ReceiptView } from '../components/ReceiptView';

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read the selected settings file.'));
    reader.readAsText(file);
  });
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  borderColor: 'var(--border-subtle)',
};

const labelClass = 'block text-xs font-semibold mb-1';
const inputClass = 'w-full px-3.5 py-2 rounded-xl text-sm border';

export function ReceiptSettingsPage() {
  const { receiptSettings, settings, sales, saleItems, updateReceiptSettings } = useStore();

  const [form, setForm] = useState<ReceiptSettings>(receiptSettings);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const fieldCounter = useRef(0);

  useEffect(() => {
    setForm(receiptSettings);
  }, [receiptSettings]);

  const update = <K extends keyof ReceiptSettings>(key: K, value: ReceiptSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const latestSale = useMemo(() => {
    if (sales.length === 0) return null;
    return [...sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  }, [sales]);

  const latestSaleItems = useMemo(
    () => (latestSale ? saleItems.filter((item) => item.saleId === latestSale.id) : []),
    [latestSale, saleItems]
  );

  const previewModel = useMemo(() => {
    if (!latestSale) return null;
    return buildReceiptModel({
      sale: latestSale,
      items: latestSaleItems,
      receiptSettings: form,
      currencySymbol: settings.currencySymbol,
    });
  }, [latestSale, latestSaleItems, form, settings.currencySymbol]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await updateReceiptSettings(normalizeReceiptSettings(form));
      setFeedback({
        type: 'success',
        message: 'Receipt settings saved. They will appear on every customer receipt.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save receipt settings.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const defaults: ReceiptSettings = {
        ...DEFAULT_RECEIPT_SETTINGS,
        storeName: settings.storeName,
      };
      await updateReceiptSettings(defaults);
      setFeedback({ type: 'success', message: 'Receipt settings reset to defaults.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to reset receipt settings.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLogoSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFeedback(null);
    if (!file.type.startsWith('image/')) {
      setFeedback({
        type: 'error',
        message: 'Choose an image file (PNG, JPG, WebP, GIF or SVG) for the store logo.',
      });
      return;
    }
    if (file.size > Math.floor(MAX_LOGO_DATA_URL_LENGTH * 0.72)) {
      setFeedback({
        type: 'error',
        message: 'Logo image is too large. Please choose an image under 1.4 MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!/^data:image\//i.test(result)) {
        setFeedback({ type: 'error', message: 'Unable to read that image file.' });
        return;
      }
      setForm((prev) => ({ ...prev, logoDataUrl: result }));
      setFeedback({
        type: 'success',
        message: 'Logo loaded. Click Save Receipt Settings to persist it on receipts.',
      });
    };
    reader.onerror = () => {
      setFeedback({ type: 'error', message: 'Unable to read the selected logo image.' });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    update('logoDataUrl', '');
    setFeedback({
      type: 'success',
      message: 'Logo removed from the form. Click Save Receipt Settings to persist it.',
    });
  };

  const addAdditionalField = () => {
    if (form.additionalFields.length >= 20) return;
    fieldCounter.current += 1;
    const newField: ReceiptAdditionalField = {
      id: `field-${Date.now()}-${fieldCounter.current}`,
      label: '',
      value: '',
    };
    update('additionalFields', [...form.additionalFields, newField]);
  };

  const updateAdditionalField = (id: string, patch: Partial<ReceiptAdditionalField>) => {
    update(
      'additionalFields',
      form.additionalFields.map((field) => (field.id === id ? { ...field, ...patch } : field))
    );
  };

  const removeAdditionalField = (id: string) => {
    update(
      'additionalFields',
      form.additionalFields.filter((field) => field.id !== id)
    );
  };

  const handleExportJson = () => {
    setFeedback(null);
    try {
      downloadTextFile(
        'receipt-settings.json',
        receiptSettingsToJson(form),
        'application/json'
      );
      setFeedback({ type: 'success', message: 'Receipt settings exported as JSON.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'JSON export failed.',
      });
    }
  };

  const handleExportCsv = () => {
    setFeedback(null);
    try {
      downloadTextFile('receipt-settings.csv', receiptSettingsToCsv(form), 'text/csv');
      setFeedback({ type: 'success', message: 'Receipt settings exported as CSV.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'CSV export failed.',
      });
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFeedback(null);
    setBusy(true);
    try {
      const text = await readFileText(file);
      const trimmed = text.trim();
      if (!trimmed) throw new Error('Selected file is empty.');
      const isJson = file.name.toLowerCase().endsWith('.json') || trimmed.startsWith('{');
      const imported = isJson
        ? receiptSettingsFromJson(text, settings.storeName)
        : receiptSettingsFromCsv(text, settings.storeName);
      await updateReceiptSettings(imported);
      setForm(imported);
      setFeedback({
        type: 'success',
        message: `${isJson ? 'JSON' : 'CSV'} receipt settings imported and saved.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Receipt settings import failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl nav-pill-active text-white flex items-center justify-center shrink-0">
            <ReceiptText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Receipt Settings</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Customize the customer receipt, tax/VAT details, additional fields, and import or
              export your configuration.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/settings"
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            Back to Settings
          </Link>
          <button
            type="submit"
            form="receipt-settings-form"
            disabled={busy}
            className="btn-interactive px-5 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Receipt Settings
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form id="receipt-settings-form" onSubmit={handleSave} className="xl:col-span-7 space-y-5">
          {/* Store Details */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-bold text-base">Store Details</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="rs-store-name">
                  Store Name
                </label>
                <input
                  id="rs-store-name"
                  type="text"
                  value={form.storeName}
                  onChange={(e) => update('storeName', e.target.value)}
                  placeholder="Grocery Store"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-manager">
                  Manager Name
                </label>
                <input
                  id="rs-manager"
                  type="text"
                  value={form.managerName}
                  onChange={(e) => update('managerName', e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-phone">
                  Phone Number
                </label>
                <input
                  id="rs-phone"
                  type="text"
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="rs-address">
                  Store Address
                </label>
                <textarea
                  id="rs-address"
                  rows={2}
                  value={form.address}
                  onChange={(e) => update('address', e.target.value)}
                  placeholder="Optional"
                  className={`${inputClass} resize-y`}
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="pt-2 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs font-semibold">Store Logo</div>
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="w-16 h-16 rounded-2xl border flex items-center justify-center overflow-hidden shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {form.logoDataUrl ? (
                    <img
                      src={form.logoDataUrl}
                      alt="Store logo preview"
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6" style={{ color: 'var(--text-muted)' }} />
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={handleLogoSelected}
                  aria-label="Upload store logo file"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 cursor-pointer"
                  style={inputStyle}
                >
                  <Upload className="w-4 h-4 text-indigo-500" />
                  {form.logoDataUrl ? 'Change Logo' : 'Upload Logo'}
                </button>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border text-red-600 inline-flex items-center gap-2 cursor-pointer"
                    style={inputStyle}
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove Logo
                  </button>
                )}
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  PNG, JPG, WebP or SVG up to 1.4 MB. Stored locally in this workspace.
                </span>
              </div>
            </div>
          </section>

          {/* Receipt Texts */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-bold text-base">Receipt Headings &amp; Footer</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="rs-heading-title">
                  Receipt Heading
                </label>
                <input
                  id="rs-heading-title"
                  type="text"
                  value={form.headingTitle}
                  onChange={(e) => update('headingTitle', e.target.value)}
                  placeholder="RECEIPT"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-heading-tagline">
                  Heading Tagline
                </label>
                <input
                  id="rs-heading-tagline"
                  type="text"
                  value={form.headingTagline}
                  onChange={(e) => update('headingTagline', e.target.value)}
                  placeholder="Leave empty to hide"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-footer-message">
                  Footer Message
                </label>
                <input
                  id="rs-footer-message"
                  type="text"
                  value={form.footerMessage}
                  onChange={(e) => update('footerMessage', e.target.value)}
                  placeholder="Thank You!"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-footer-submessage">
                  Footer Submessage
                </label>
                <input
                  id="rs-footer-submessage"
                  type="text"
                  value={form.footerSubmessage}
                  onChange={(e) => update('footerSubmessage', e.target.value)}
                  placeholder="Visit Again Soon"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Empty optional text fields are automatically hidden on the receipt.
            </p>
          </section>

          {/* Tax / VAT & Discount */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-bold text-base">Tax / VAT &amp; Discount Details</h2>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.taxEnabled}
                  onChange={(e) => update('taxEnabled', e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                Show tax / VAT breakdown on receipts
              </label>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass} htmlFor="rs-tax-label">
                  Tax Label
                </label>
                <input
                  id="rs-tax-label"
                  type="text"
                  value={form.taxLabel}
                  onChange={(e) => update('taxLabel', e.target.value)}
                  placeholder="VAT"
                  disabled={!form.taxEnabled}
                  className={`${inputClass} disabled:opacity-50`}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-tax-rate">
                  Tax Rate (%)
                </label>
                <input
                  id="rs-tax-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.taxRatePercent}
                  onChange={(e) => update('taxRatePercent', Number(e.target.value))}
                  disabled={!form.taxEnabled}
                  className={`${inputClass} disabled:opacity-50`}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-tax-number">
                  Tax Registration Number
                </label>
                <input
                  id="rs-tax-number"
                  type="text"
                  value={form.taxNumber}
                  onChange={(e) => update('taxNumber', e.target.value)}
                  placeholder="Optional"
                  disabled={!form.taxEnabled}
                  className={`${inputClass} disabled:opacity-50`}
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="rs-discount-label">
                  Discount Label
                </label>
                <input
                  id="rs-discount-label"
                  type="text"
                  value={form.discountLabel}
                  onChange={(e) => update('discountLabel', e.target.value)}
                  placeholder="Sale Discount"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="rs-discount-details">
                  Discount Details
                </label>
                <input
                  id="rs-discount-details"
                  type="text"
                  value={form.discountDetails}
                  onChange={(e) => update('discountDetails', e.target.value)}
                  placeholder="Optional note shown under totals"
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Prices in this workspace already include tax, so the receipt shows the included tax
              portion of the final total. Stored sale totals and profit are never changed.
            </p>
          </section>

          {/* Additional Fields */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base">Additional Receipt Fields</h2>
              <button
                type="button"
                onClick={addAdditionalField}
                disabled={form.additionalFields.length >= 20}
                className="btn-interactive px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                style={inputStyle}
              >
                <Plus className="w-3.5 h-3.5 text-indigo-500" />
                Add Additional Field
              </button>
            </div>

            {form.additionalFields.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                No additional fields yet. Add custom details such as Branch, Cashier, Loyalty ID or
                Return Policy; they appear on every receipt. Empty fields are hidden.
              </p>
            ) : (
              <div className="space-y-3">
                {form.additionalFields.map((field, idx) => (
                  <div key={field.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-5">
                      <label
                        className={labelClass}
                        htmlFor={`rs-extra-label-${field.id}`}
                      >
                        Field {idx + 1} Label
                      </label>
                      <input
                        id={`rs-extra-label-${field.id}`}
                        type="text"
                        value={field.label}
                        onChange={(e) => updateAdditionalField(field.id, { label: e.target.value })}
                        placeholder="e.g., Branch"
                        className={inputClass}
                        style={inputStyle}
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label
                        className={labelClass}
                        htmlFor={`rs-extra-value-${field.id}`}
                      >
                        Field {idx + 1} Value
                      </label>
                      <input
                        id={`rs-extra-value-${field.id}`}
                        type="text"
                        value={field.value}
                        onChange={(e) => updateAdditionalField(field.id, { value: e.target.value })}
                        placeholder="e.g., Main Street"
                        className={inputClass}
                        style={inputStyle}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAdditionalField(field.id)}
                      aria-label={`Remove additional field ${idx + 1}`}
                      className="btn-interactive sm:col-span-1 h-[38px] rounded-xl border text-red-500 flex items-center justify-center cursor-pointer"
                      style={inputStyle}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Import / Export */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-bold text-base">Import, Export &amp; Reset</h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Back up receipt settings as JSON or CSV, or import a previously exported file. Imports
              are validated and saved to your local workspace right away.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 cursor-pointer"
                style={inputStyle}
              >
                <FileJson className="w-4 h-4 text-indigo-500" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 cursor-pointer"
                style={inputStyle}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Export CSV
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleImportFile}
                aria-label="Import receipt settings file"
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => importInputRef.current?.click()}
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                style={inputStyle}
              >
                <Upload className="w-4 h-4 text-indigo-500" />
                Import JSON / CSV
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border text-red-600 inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                style={inputStyle}
              >
                <RotateCcw className="w-4 h-4" />
                Reset Receipt Settings
              </button>
            </div>

            <details className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              <summary className="cursor-pointer font-semibold">
                CSV format reference (field,value)
              </summary>
              <pre
                className="mt-2 p-3 rounded-xl overflow-x-auto text-[11px] leading-relaxed border"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
{`field,value
storeName,My Grocery Store
address,12 Market Road
phone,555-0100
managerName,Ali
taxEnabled,true
taxLabel,VAT
taxRatePercent,16
additionalField.Branch,Downtown`}
              </pre>
            </details>
          </section>
        </form>

        {/* Live Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base">Live Receipt Preview</h2>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {latestSale
                ? `Latest sale · ${latestSale.receiptNumber}`
                : 'No sale yet'}
            </span>
          </div>

          {previewModel ? (
            <div
              className="rounded-2xl border p-4 flex justify-center overflow-x-auto"
              style={{
                backgroundColor: 'rgba(148, 163, 184, 0.16)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <ReceiptView model={previewModel} format="80mm" />
            </div>
          ) : (
            <div
              className="surface-card rounded-2xl p-8 text-center space-y-2"
            >
              <ReceiptText className="w-8 h-8 mx-auto text-indigo-500" />
              <div className="font-bold text-sm">Receipt preview appears here</div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Complete a sale in Sales Management to preview the live receipt with your saved
                settings.
              </p>
              <Link
                to="/sales"
                className="btn-interactive inline-flex mt-2 px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active"
              >
                Go to Sales
              </Link>
            </div>
          )}

          {previewModel && (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Preview reflects unsaved form changes. Click Save Receipt Settings to persist them.
            </p>
          )}

          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <Download className="w-3.5 h-3.5 shrink-0" />
            Receipt settings are stored in local IndexedDB and included in full JSON workspace
            backups.
          </div>
        </div>
      </div>
    </div>
  );
}
