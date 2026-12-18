import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart2,
  Box,
  Calendar,
  Database,
  Plus,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../domain/money';
import {
  computeDashboardKPIs,
  computeSalesSeries,
  computeStockOverview,
  type SalesTimeframe,
} from '../services/analytics';
import { GroceryBasketArtwork, StorefrontIcon } from '../components/Illustrations';

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const cx = (curr.x + next.x) / 2;
    path += ` C ${cx} ${curr.y}, ${cx} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

export function DashboardPage() {
  const { products, sales, saleItems, settings } = useStore();
  const [timeframe, setTimeframe] = useState<SalesTimeframe>('week');

  const kpis = useMemo(() => computeDashboardKPIs(products, sales), [products, sales]);
  const series = useMemo(() => computeSalesSeries(sales, timeframe), [sales, timeframe]);
  const stockOverview = useMemo(
    () => computeStockOverview(products, saleItems),
    [products, saleItems]
  );

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  const isFreshWorkspace = products.length === 0 && sales.length === 0;

  // Sales chart SVG coordinates
  const chartW = 380;
  const chartH = 165;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 26;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;

  const maxAmountMinor = Math.max(...series.map((s) => s.amountMinor), 100);
  const yTicks = [0, 0.33, 0.66, 1].map((ratio) => Math.round(maxAmountMinor * ratio));

  const chartPoints = series.map((pt, idx) => {
    const x =
      series.length <= 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (series.length - 1)) * innerW;
    const y = padTop + innerH - (pt.amountMinor / maxAmountMinor) * innerH;
    return { x, y, ...pt };
  });

  const linePath = buildSmoothPath(chartPoints);
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x} ${padTop + innerH} L ${
          chartPoints[0].x
        } ${padTop + innerH} Z`
      : '';

  // Donut chart geometry
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const soldArc = stockOverview.hasData
    ? (stockOverview.soldPercent / 100) * circumference
    : 0;
  const remainingArc = stockOverview.hasData
    ? (stockOverview.remainingPercent / 100) * circumference
    : 0;
  const lowArc =
    stockOverview.hasData && stockOverview.lowStockPercent > 0
      ? Math.min(remainingArc, (stockOverview.lowStockPercent / 100) * circumference)
      : 0;

  const formatYLabel = (minor: number) => {
    const major = Math.round(minor / 100);
    if (major >= 1000) return `${(major / 1000).toFixed(major % 1000 === 0 ? 0 : 1)}k`;
    return String(major);
  };

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <StorefrontIcon className="w-12 h-12 shrink-0" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Welcome to {settings.storeName}!
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Manage your store easily and efficiently.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active self-start sm:self-auto">
          <Calendar className="w-4 h-4" />
          <span>Today: {todayFormatted}</span>
        </div>
      </div>

      {/* Fresh Workspace Empty Guidance */}
      {isFreshWorkspace && (
        <div
          className="surface-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4"
          style={{ borderLeftColor: '#6648f6' }}
        >
          <div>
            <h2 className="text-base font-bold">Your local store workspace is ready</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Start by adding your grocery products in Inventory, or restore an existing JSON backup in Settings. All data stays saved in this browser&apos;s IndexedDB.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/inventory"
              className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add First Product
            </Link>
            <Link
              to="/settings"
              className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Upload className="w-4 h-4 text-indigo-500" />
              Restore Backup
            </Link>
          </div>
        </div>
      )}

      {/* 4 Colored KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="kpi-blue rounded-2xl p-5 text-white flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Box className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-white/90">Total Products</div>
            <div className="text-2xl font-extrabold mt-0.5">{kpis.totalProducts}</div>
          </div>
        </div>

        <div className="kpi-green rounded-2xl p-5 text-white flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-white/90">Total Sales</div>
            <div className="text-2xl font-extrabold mt-0.5">
              {formatMoney(kpis.totalSalesMinor, settings.currencySymbol)}
            </div>
          </div>
        </div>

        <div className="kpi-amber rounded-2xl p-5 text-white flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-white/90">Total Profit</div>
            <div className="text-2xl font-extrabold mt-0.5">
              {formatMoney(kpis.totalProfitMinor, settings.currencySymbol)}
            </div>
          </div>
        </div>

        <div className="kpi-red rounded-2xl p-5 text-white flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-white/90">Low Stock</div>
            <div className="text-2xl font-extrabold mt-0.5">{kpis.lowStockCount}</div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Sales Overview + Stock Overview + Grocery Basket Illustration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Sales Overview */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-indigo-500" />
              <h2 className="font-bold text-base">Sales Overview</h2>
            </div>
            <select
              aria-label="Sales overview timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as SalesTimeframe)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
            </select>
          </div>

          {series.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No sales recorded yet. Complete a sale in Sales to see trends.
            </div>
          ) : (
            <div className="w-full">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto overflow-visible">
                <defs>
                  <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6C4CF7" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#6C4CF7" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal gridlines */}
                {yTicks.map((tick, idx) => {
                  const y = padTop + innerH - (tick / maxAmountMinor) * innerH;
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        x2={chartW - padRight}
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.08"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {formatYLabel(tick)}
                      </text>
                    </g>
                  );
                })}

                {/* Area & Line */}
                {areaPath && <path d={areaPath} fill="url(#salesAreaGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#6C4CF7"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                )}

                {/* Points & X Labels */}
                {chartPoints.map((pt, idx) => (
                  <g key={`${pt.label}-${idx}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="4"
                      fill="#FFFFFF"
                      stroke="#6C4CF7"
                      strokeWidth="2.5"
                    >
                      <title>
                        {pt.label}: {formatMoney(pt.amountMinor, settings.currencySymbol)} ({pt.orderCount} sales)
                      </title>
                    </circle>
                    <text
                      x={pt.x}
                      y={chartH - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>
              {sales.length === 0 && (
                <p className="text-[11px] text-center mt-1" style={{ color: 'var(--text-muted)' }}>
                  No sales recorded in this period yet.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Stock Overview */}
        <div className="surface-card rounded-2xl p-5 xl:col-span-4 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <BarChart2 className="w-5 h-5 text-indigo-500" />
            <h2 className="font-bold text-base">Stock Overview</h2>
          </div>

          <div className="flex items-center justify-around gap-4 my-auto py-2">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.1"
                  strokeWidth="16"
                />
                {stockOverview.hasData && (
                  <>
                    {/* Remaining (Emerald) */}
                    <circle
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke="#00C878"
                      strokeWidth="16"
                      strokeDasharray={`${remainingArc} ${circumference}`}
                    />
                    {/* Sold (Blue) */}
                    <circle
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="16"
                      strokeDasharray={`${soldArc} ${circumference}`}
                      strokeDashoffset={-remainingArc}
                    />
                    {/* Low stock highlight (Amber) */}
                    {lowArc > 0 && (
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke="#FF9F1A"
                        strokeWidth="16"
                        strokeDasharray={`${lowArc} ${circumference}`}
                        strokeDashoffset={-(remainingArc + soldArc)}
                      />
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold">{stockOverview.inStockPercent}%</span>
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  In Stock
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  Sold
                </span>
                <span className="font-bold">{stockOverview.soldPercent}%</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Remaining
                </span>
                <span className="font-bold">{stockOverview.remainingPercent}%</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Low Stock
                </span>
                <span className="font-bold">{stockOverview.lowStockPercent}%</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] pt-2 border-t flex justify-between" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            <span>Remaining: {stockOverview.totalRemainingUnits} units</span>
            <span>Sold: {stockOverview.totalSoldUnits} units</span>
          </div>
        </div>

        {/* Basket & Slogan Artwork */}
        <div className="xl:col-span-3 flex flex-col items-center justify-end py-2">
          <GroceryBasketArtwork className="w-full max-w-[260px]" />
        </div>
      </div>
    </div>
  );
}
