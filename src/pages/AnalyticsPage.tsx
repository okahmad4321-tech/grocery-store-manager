import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, BarChart3, Layers, PackageCheck, TrendingUp } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../domain/money';
import { computeCategoryStats, computeTopProducts } from '../services/analytics';

export function AnalyticsPage() {
  const { products, categories, sales, saleItems, stockMovements, settings } = useStore();

  const productNameById = useMemo(
    () => new Map(products.map((p) => [p.id, p.name])),
    [products]
  );

  const topProducts = useMemo(() => computeTopProducts(saleItems, 8), [saleItems]);
  const categoryStats = useMemo(
    () => computeCategoryStats(products, categories),
    [products, categories]
  );

  const metrics = useMemo(() => {
    const totalRevenueMinor = sales.reduce((s, r) => s + r.totalAmountMinor, 0);
    const totalProfitMinor = sales.reduce((s, r) => s + r.grossProfitMinor, 0);
    const avgOrderMinor = sales.length > 0 ? Math.round(totalRevenueMinor / sales.length) : 0;
    const marginPercent =
      totalRevenueMinor > 0 ? Math.round((totalProfitMinor / totalRevenueMinor) * 1000) / 10 : 0;
    const inventoryCostValueMinor = products
      .filter((p) => p.isActive)
      .reduce((s, p) => s + p.costPriceMinor * p.stockQuantity, 0);
    const unitsSold = saleItems.reduce((s, i) => s + i.quantity, 0);

    return {
      avgOrderMinor,
      marginPercent,
      inventoryCostValueMinor,
      unitsSold,
    };
  }, [products, sales, saleItems]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-2xl nav-pill-active text-white flex items-center justify-center shrink-0">
          <BarChart3 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Store Analytics</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Real performance metrics calculated directly from your local IndexedDB records.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
            Average Bill Value
          </div>
          <div className="text-2xl font-extrabold mt-2">
            {formatMoney(metrics.avgOrderMinor, settings.currencySymbol)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <BarChart3 className="w-4 h-4 text-emerald-500" />
            Gross Margin
          </div>
          <div className="text-2xl font-extrabold mt-2">{metrics.marginPercent}%</div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <Layers className="w-4 h-4 text-amber-500" />
            Inventory Value (Cost)
          </div>
          <div className="text-2xl font-extrabold mt-2">
            {formatMoney(metrics.inventoryCostValueMinor, settings.currencySymbol)}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <PackageCheck className="w-4 h-4 text-blue-500" />
            Total Units Sold
          </div>
          <div className="text-2xl font-extrabold mt-2">{metrics.unitsSold}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Top Selling Products */}
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-bold text-base mb-4">Top Selling Products</h2>
          {topProducts.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No sales recorded yet. Top-performing items will appear here after checkout.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="py-2.5 pr-3">Product</th>
                    <th className="py-2.5 px-3">Qty Sold</th>
                    <th className="py-2.5 px-3">Revenue</th>
                    <th className="py-2.5 pl-3 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {topProducts.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2.5 pr-3 font-semibold">{item.name}</td>
                      <td className="py-2.5 px-3">{item.quantitySold}</td>
                      <td className="py-2.5 px-3">
                        {formatMoney(item.revenueMinor, settings.currencySymbol)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-semibold text-emerald-600">
                        {formatMoney(item.profitMinor, settings.currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="surface-card rounded-2xl p-5">
          <h2 className="font-bold text-base mb-4">Category Stock Valuation</h2>
          {categoryStats.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No categories created yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 px-3">Products</th>
                    <th className="py-2.5 px-3">Units</th>
                    <th className="py-2.5 pl-3 text-right">Cost Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {categoryStats.map((cat) => (
                    <tr key={cat.categoryId}>
                      <td className="py-2.5 pr-3 font-semibold">{cat.categoryName}</td>
                      <td className="py-2.5 px-3">{cat.productCount}</td>
                      <td className="py-2.5 px-3">{cat.stockUnits}</td>
                      <td className="py-2.5 pl-3 text-right font-semibold">
                        {formatMoney(cat.inventoryValueMinor, settings.currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Stock Movements */}
      <div className="surface-card rounded-2xl p-5">
        <h2 className="font-bold text-base mb-4">Recent Stock Movements</h2>
        {stockMovements.length === 0 ? (
          <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
            No stock movements logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Change</th>
                  <th className="py-2.5 pl-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {stockMovements.slice(0, 20).map((mv) => (
                  <tr key={mv.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      {new Date(mv.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">
                      {productNameById.get(mv.productId) ?? 'Deleted product'}
                    </td>
                    <td className="py-2.5 px-3 capitalize">{mv.movementType}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          mv.quantityChange >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {mv.quantityChange >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {mv.quantityChange > 0 ? `+${mv.quantityChange}` : mv.quantityChange}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3" style={{ color: 'var(--text-secondary)' }}>
                      {mv.note ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
