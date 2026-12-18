import { useMemo, useState } from 'react';
import { AlertTriangle, Download, FileText, Printer, ReceiptText } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney, minorToMajorInput } from '../domain/money';
import { isLowStock } from '../services/analytics';
import { ReceiptModal } from '../components/ReceiptModal';

export function ReportsPage() {
  const { sales, saleItems, products, settings } = useStore();
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [receiptSaleId, setReceiptSaleId] = useState<string | null>(null);

  const receiptSale = useMemo(
    () => sales.find((sale) => sale.id === receiptSaleId) ?? null,
    [sales, receiptSaleId]
  );
  const receiptItems = useMemo(
    () => (receiptSale ? saleItems.filter((item) => item.saleId === receiptSale.id) : []),
    [receiptSale, saleItems]
  );

  const itemsBySaleId = useMemo(() => {
    const map = new Map<string, typeof saleItems>();
    for (const item of saleItems) {
      const list = map.get(item.saleId) ?? [];
      list.push(item);
      map.set(item.saleId, list);
    }
    return map;
  }, [saleItems]);

  const lowStockProducts = useMemo(() => products.filter(isLowStock), [products]);

  const handleExportCsv = () => {
    const header = ['Receipt', 'Date', 'Subtotal', 'Discount', 'Total', 'Cost', 'Profit', 'Note'];
    const rows = sales.map((s) => [
      s.receiptNumber,
      s.createdAt,
      minorToMajorInput(s.subtotalMinor),
      minorToMajorInput(s.discountAmountMinor),
      minorToMajorInput(s.totalAmountMinor),
      minorToMajorInput(s.totalCostMinor),
      minorToMajorInput(s.grossProfitMinor),
      `"${(s.note ?? '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl nav-pill-active text-white flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Reports &amp; Receipts</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Export sales ledgers, inspect receipts, and review low-stock reorder items.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 no-print">
          <button
            type="button"
            disabled={sales.length === 0}
            onClick={handleExportCsv}
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <Download className="w-4 h-4 text-indigo-500" />
            Export Sales CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Report
          </button>
        </div>
      </div>

      {/* Low Stock Reorder Report */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <h2 className="font-bold text-base">
            Low Stock Reorder List ({lowStockProducts.length})
          </h2>
        </div>

        {lowStockProducts.length === 0 ? (
          <p className="text-xs py-3" style={{ color: 'var(--text-muted)' }}>
            {products.length === 0
              ? 'No products added yet.'
              : 'All active products are above their low-stock threshold.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 px-3">Current Stock</th>
                  <th className="py-2.5 px-3">Threshold</th>
                  <th className="py-2.5 pl-3">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {lowStockProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
                    <td className="py-2.5 px-3 font-bold text-red-600">{p.stockQuantity}</td>
                    <td className="py-2.5 px-3">{p.lowStockThreshold}</td>
                    <td className="py-2.5 pl-3">{p.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sales Ledger */}
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-bold text-base mb-4">Sales Receipts Ledger ({sales.length})</h2>
        {sales.length === 0 ? (
          <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
            No completed sales yet.
          </p>
        ) : (
          <div className="space-y-3">
            {sales.map((sale) => {
              const lines = itemsBySaleId.get(sale.id) ?? [];
              const expanded = expandedSaleId === sale.id;
              return (
                <div
                  key={sale.id}
                  className="rounded-2xl border p-4"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm font-mono">{sale.receiptNumber}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {new Date(sale.createdAt).toLocaleString()}
                        {sale.note ? ` · ${sale.note}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="font-extrabold text-sm">
                          {formatMoney(sale.totalAmountMinor, settings.currencySymbol)}
                        </div>
                        <div className="text-[11px] text-emerald-600 font-semibold">
                          Profit: {formatMoney(sale.grossProfitMinor, settings.currencySymbol)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptSaleId(sale.id)}
                        aria-label={`View receipt ${sale.receiptNumber}`}
                        className="btn-interactive no-print px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <ReceiptText className="w-3.5 h-3.5 text-indigo-500" />
                        Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                        className="btn-interactive no-print px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {expanded ? 'Hide Items' : `Items (${lines.length})`}
                      </button>
                    </div>
                  </div>

                  {expanded && lines.length > 0 && (
                    <div
                      className="mt-3 pt-3 border-t text-xs space-y-1.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {lines.map((line) => (
                        <div key={line.id} className="flex justify-between">
                          <span>
                            {line.productNameSnapshot} × {line.quantity}
                          </span>
                          <span className="font-semibold">
                            {formatMoney(line.lineTotalMinor, settings.currencySymbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ReceiptModal
        sale={receiptSale}
        items={receiptItems}
        onClose={() => setReceiptSaleId(null)}
      />
    </div>
  );
}
