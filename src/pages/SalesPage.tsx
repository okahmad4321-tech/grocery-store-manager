import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney, parseMajorToMinor } from '../domain/money';
import type { CheckoutResult } from '../domain/types';
import { ReceiptModal } from '../components/ReceiptModal';

export function SalesPage() {
  const { products, imageUrls, settings, globalSearch, checkout } = useStore();

  const [localSearch, setLocalSearch] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [discountInput, setDiscountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastCompleted, setLastCompleted] = useState<CheckoutResult | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const activeProducts = useMemo(
    () =>
      products.filter((p) => {
        if (!p.isActive) return false;
        if (!query) return true;
        return (
          p.name.toLowerCase().includes(query) ||
          (p.sku?.toLowerCase().includes(query) ?? false)
        );
      }),
    [products, query]
  );

  const cartItems = useMemo(() => {
    return products
      .filter((p) => (quantities[p.id] ?? 0) > 0)
      .map((p) => ({
        product: p,
        quantity: quantities[p.id] ?? 0,
      }));
  }, [products, quantities]);

  const subtotalMinor = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.product.sellingPriceMinor * item.quantity,
        0
      ),
    [cartItems]
  );

  const totalItems = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  let discountMinor = 0;
  let discountError: string | null = null;
  if (discountInput.trim()) {
    try {
      discountMinor = parseMajorToMinor(discountInput);
      if (discountMinor > subtotalMinor) {
        discountError = 'Discount cannot exceed subtotal.';
      }
    } catch {
      discountError = 'Enter a valid non-negative discount.';
    }
  }

  const totalAmountMinor = Math.max(0, subtotalMinor - (discountError ? 0 : discountMinor));

  const adjustQty = (productId: string, maxStock: number, delta: number) => {
    setError(null);
    setLastCompleted(null);
    setReceiptOpen(false);
    setQuantities((prev) => {
      const current = prev[productId] ?? 0;
      const next = Math.max(0, Math.min(maxStock, current + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handleCompleteSale = async () => {
    setError(null);
    if (cartItems.length === 0) {
      setError('Select at least one item quantity before completing a sale.');
      return;
    }
    if (discountError) {
      setError(discountError);
      return;
    }

    setBusy(true);
    try {
      const result = await checkout({
        items: cartItems.map((ci) => ({
          productId: ci.product.id,
          quantity: ci.quantity,
        })),
        discountAmountMinor: discountMinor,
        note: noteInput.trim() || undefined,
      });
      setLastCompleted(result);
      setReceiptOpen(true);
      setQuantities({});
      setDiscountInput('');
      setNoteInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header matching Sales Management reference */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl nav-pill-active text-white flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Sales Management</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Sell products and generate bills.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search products..."
            aria-label="Search sellable products"
            className="px-4 py-2.5 rounded-xl text-xs border w-56"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          />
          <Link
            to="/receipt-settings"
            className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-2"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <ReceiptText className="w-4 h-4 text-indigo-500" />
            Configure Receipt
          </Link>
          <button
            type="button"
            disabled={busy || cartItems.length === 0}
            onClick={handleCompleteSale}
            className="btn-interactive px-5 py-2.5 rounded-xl text-sm font-semibold text-white nav-pill-active flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{busy ? 'Processing…' : 'Complete Sale'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20"
        >
          {error}
        </div>
      )}

      {/* Two-Column POS Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Product Rows */}
        <div className="surface-card rounded-2xl p-4 lg:col-span-8 space-y-3">
          {products.length === 0 ? (
            <div className="p-8 text-center">
              <div className="text-base font-bold">No products available to sell</div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                Add products with available stock in Inventory first.
              </p>
              <Link
                to="/inventory"
                className="btn-interactive mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active"
              >
                Go to Inventory
              </Link>
            </div>
          ) : activeProducts.length === 0 ? (
            <div className="p-8 text-center text-xs" style={{ color: 'var(--text-secondary)' }}>
              No products match "{query}".
            </div>
          ) : (
            activeProducts.map((product) => {
              const qty = quantities[product.id] ?? 0;
              const thumbUrl = product.imageId ? imageUrls[product.imageId] : undefined;
              const outOfStock = product.stockQuantity <= 0;

              return (
                <div
                  key={product.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border"
                  style={{
                    backgroundColor: qty > 0 ? 'rgba(102, 72, 246, 0.05)' : 'var(--bg-canvas)',
                    borderColor: qty > 0 ? 'rgba(102, 72, 246, 0.3)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-indigo-500/10 flex items-center justify-center shrink-0">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-indigo-600">
                          {product.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-sm">{product.name}</div>
                      <div className="text-xs flex items-center gap-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        <span className="font-semibold">
                          {formatMoney(product.sellingPriceMinor, settings.currencySymbol)}
                        </span>
                        <span>·</span>
                        <span className={outOfStock ? 'text-red-600 font-semibold' : ''}>
                          {outOfStock
                            ? 'Out of stock'
                            : `${product.stockQuantity} ${product.unit} available`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* - qty + controls */}
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      type="button"
                      disabled={qty <= 0}
                      onClick={() => adjustQty(product.id, product.stockQuantity, -1)}
                      aria-label={`Decrease quantity of ${product.name}`}
                      className="btn-interactive w-9 h-9 rounded-xl border flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <span
                      className="w-10 text-center font-bold text-sm"
                      aria-label={`${product.name} quantity`}
                    >
                      {qty}
                    </span>

                    <button
                      type="button"
                      disabled={qty >= product.stockQuantity}
                      onClick={() => adjustQty(product.id, product.stockQuantity, 1)}
                      aria-label={`Increase quantity of ${product.name}`}
                      className="btn-interactive w-9 h-9 rounded-xl border flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Summary & Completion Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div>
              <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Total Amount
              </div>
              <div className="text-3xl font-extrabold mt-1 text-indigo-600 dark:text-indigo-400">
                {formatMoney(totalAmountMinor, settings.currencySymbol)}
              </div>
            </div>

            <div className="pt-3 border-t space-y-2 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <ShoppingBag className="w-4 h-4 text-indigo-500" />
                  Total Items:
                </span>
                <span className="font-bold">{totalItems}</span>
              </div>

              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--text-secondary)' }}>Subtotal:</span>
                <span className="font-semibold">
                  {formatMoney(subtotalMinor, settings.currencySymbol)}
                </span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1" htmlFor="sale-discount">
                  Discount ({settings.currencySymbol}, optional)
                </label>
                <input
                  id="sale-discount"
                  type="text"
                  inputMode="decimal"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl text-xs border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                {discountError && (
                  <p className="text-[11px] text-red-600 mt-1">{discountError}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" htmlFor="sale-note">
                  Bill Note (optional)
                </label>
                <input
                  id="sale-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Customer or payment note"
                  className="w-full px-3 py-2 rounded-xl text-xs border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold pt-1">
              <CheckCircle2
                className={`w-4 h-4 ${
                  cartItems.length > 0 ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
              <span className={cartItems.length > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                {cartItems.length > 0 ? 'Ready to Sell' : 'Select quantities to start bill'}
              </span>
            </div>
          </div>

          {/* Sale Completed Receipt Card */}
          <div className="surface-card rounded-2xl p-6 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-indigo-500/12 text-indigo-600 relative">
              <ReceiptText className="w-6 h-6" />
              {lastCompleted && (
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center absolute -bottom-1 -right-1">
                  <Check className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
            {lastCompleted ? (
              <>
                <div className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  Sale Completed!
                </div>
                <div className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                  {lastCompleted.sale.receiptNumber} ·{' '}
                  {formatMoney(lastCompleted.sale.totalAmountMinor, settings.currencySymbol)}
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptOpen(true)}
                  className="btn-interactive mt-2 px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  View / Print Receipt
                </button>
              </>
            ) : (
              <>
                <div className="font-bold text-sm">Bill Status</div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Completed receipts atomically update stock and profit in IndexedDB.
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      <ReceiptModal
        sale={receiptOpen && lastCompleted ? lastCompleted.sale : null}
        items={lastCompleted?.items ?? []}
        onClose={() => setReceiptOpen(false)}
      />
    </div>
  );
}
