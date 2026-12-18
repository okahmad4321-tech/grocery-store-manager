import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Printer, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildReceiptModel,
  getReceiptFormatOption,
  RECEIPT_FORMAT_OPTIONS,
  type ReceiptFormat,
} from '../domain/receipt';
import type { SaleItemRecord, SaleRecord } from '../domain/types';
import { ReceiptView } from './ReceiptView';

export interface ReceiptModalProps {
  sale: SaleRecord | null;
  items: SaleItemRecord[];
  onClose: () => void;
}

export function ReceiptModal({ sale, items, onClose }: ReceiptModalProps) {
  const { receiptSettings, settings } = useStore();
  const [format, setFormat] = useState<ReceiptFormat>('80mm');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [thermalPageHeightMm, setThermalPageHeightMm] = useState<number | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);

  const open = Boolean(sale);

  useEffect(() => {
    if (!open) return;
    setPdfError(null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('receipt-open');

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove('receipt-open');
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  const model = useMemo(() => {
    if (!sale) return null;
    return buildReceiptModel({
      sale,
      items,
      receiptSettings,
      currencySymbol: settings.currencySymbol,
    });
  }, [sale, items, receiptSettings, settings.currencySymbol]);

  // Measure the off-screen print copy so thermal roll formats can declare a tight
  // `@page` height (a fixed tall page would waste paper or add blank pages).
  useLayoutEffect(() => {
    if (!open || !model || format === 'standard') {
      setThermalPageHeightMm(null);
      return;
    }
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const el = portalRef.current?.querySelector<HTMLElement>('.receipt-view');
      if (!el) return;
      const heightPx = el.getBoundingClientRect().height;
      if (!heightPx) return;
      const option = getReceiptFormatOption(format);
      const contentMm = (heightPx * 25.4) / 96;
      const pageHeight = Math.ceil(contentMm + option.pageMarginMm * 2 + 4);
      setThermalPageHeightMm(Math.max(60, pageHeight));
    };
    measure();
    const timer = window.setTimeout(measure, 180);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, format, model]);

  if (!sale || !model) return null;

  const formatOption = getReceiptFormatOption(format);
  const pageSizeValue =
    format === 'standard'
      ? formatOption.pageSize
      : `${formatOption.pageSize} ${thermalPageHeightMm ?? formatOption.fallbackPageHeightMm}mm`;
  const pageStyle = `@page { size: ${pageSizeValue}; margin: ${formatOption.pageMargin}; }`;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setPdfError(null);
    setPdfBusy(true);
    try {
      const pdfModule = await import('../services/receiptPdf');
      pdfModule.downloadReceiptPdf(model, format);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate the PDF receipt.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <>
      <div
        className="receipt-modal-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Customer Receipt"
      >
        <div
          className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px]"
          onClick={onClose}
          aria-hidden="true"
        />

        <div className="receipt-modal-shell relative z-10 w-full max-w-3xl my-auto sm:my-4 space-y-4">
          {/* Toolbar (never printed) */}
          <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight">Customer Receipt</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Sale {sale.receiptNumber} completed successfully.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="btn-interactive w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl border"
                role="group"
                aria-label="Receipt paper size"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {RECEIPT_FORMAT_OPTIONS.map((option) => {
                  const active = format === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFormat(option.id)}
                      className={`btn-interactive px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        active ? 'nav-pill-active text-white' : ''
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={handleDownloadPdf}
                  className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {pdfBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                  ) : (
                    <Download className="w-4 h-4 text-indigo-500" />
                  )}
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  Close
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>
                Paper: <strong className="font-semibold">{formatOption.label}</strong> ({formatOption.description}). Only the receipt is printed.
              </span>
              <span>Esc to close</span>
            </div>

            {pdfError && (
              <div
                role="alert"
                className="p-3 rounded-xl text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20"
              >
                {pdfError}
              </div>
            )}
          </div>

          {/* On-screen receipt preview */}
          <div className="receipt-modal-scroll rounded-2xl overflow-auto max-h-[72vh] p-3 sm:p-5 bg-slate-200/70 dark:bg-slate-950/50">
            <div className="receipt-preview-stage flex justify-center min-w-fit">
              <ReceiptView model={model} format={format} />
            </div>
          </div>
        </div>
      </div>

      {/* Print-only portal rendered directly under <body> */}
      {createPortal(
        <div ref={portalRef} className={`receipt-print-portal receipt-portal-${format}`}>
          <style>{pageStyle}</style>
          <ReceiptView model={model} format={format} />
        </div>,
        document.body
      )}
    </>
  );
}
