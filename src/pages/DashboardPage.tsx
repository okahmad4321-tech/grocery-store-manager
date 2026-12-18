import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  BarChart3,
  Box,
  Calendar,
  Database,
  FileText,
  Package,
  Plus,
  ReceiptText,
  Settings,
  ShoppingCart,
  TrendingUp,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../domain/money';
import {
  computeDashboardKPIs,
  computeSalesSeries,
  computeStockOverview,
  type SalesTimeframe,
  type StockOverviewMetrics,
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

const SHORTCUT_CARDS: Array<{
  to: string;
  title: string;
  description: string;
  cta: string;
  Icon: LucideIcon;
  accent: string;
  accentSoft: string;
}> = [
  {
    to: '/inventory',
    title: 'Inventory Management',
    description: 'Add, restock and organize products, categories and product photos.',
    cta: 'Manage Inventory',
    Icon: Package,
    accent: '#0082f3',
    accentSoft: 'rgba(0, 130, 243, 0.12)',
  },
  {
    to: '/sales',
    title: 'Sales & Billing (POS)',
    description: 'Build a bill, apply discounts and generate a customer receipt instantly.',
    cta: 'Start Selling',
    Icon: ShoppingCart,
    accent: '#6648f6',
    accentSoft: 'rgba(102, 72, 246, 0.12)',
  },
  {
    to: '/analytics',
    title: 'Analytics & Insights',
    description: 'Track top-selling products, category valuation and stock movements.',
    cta: 'View Analytics',
    Icon: BarChart3,
    accent: '#00b56c',
    accentSoft: 'rgba(0, 200, 118, 0.12)',
  },
  {
    to: '/reports',
    title: 'Reports & Receipts',
    description: 'Review low-stock reorder items, sales ledger and export CSV reports.',
    cta: 'Open Reports',
    Icon: FileText,
    accent: '#f08c00',
    accentSoft: 'rgba(255, 145, 0, 0.14)',
  },
  {
    to: '/receipt-settings',
    title: 'Receipt Settings',
    description: 'Customize store details, logo, tax/VAT, footer and import or export settings.',
    cta: 'Customize Receipts',
    Icon: ReceiptText,
    accent: '#2563eb',
    accentSoft: 'rgba(37, 99, 235, 0.12)',
  },
  {
    to: '/settings',
    title: 'Settings & Backup',
    description: 'Manage workspace preferences, JSON backup & restore and local storage.',
    cta: 'Open Settings',
    Icon: Settings,
    accent: '#e5484d',
    accentSoft: 'rgba(229, 72, 77, 0.12)',
  },
];

function AnimatedKpiRing({
  label,
  percent,
  valueText,
}: {
  label: string;
  percent: number;
  valueText: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const [progress, setProgress] = useState(0);
  const testId = label.toLowerCase().replace(/\s+/g, '-');

  useEffect(() => {
    setProgress(0);
    const timer = window.setTimeout(() => setProgress(clamped), 80);
    return () => window.clearTimeout(timer);
  }, [clamped]);

  return (
    <div
      className="kpi-ring relative w-14 h-14 shrink-0"
      role="progressbar"
      aria-label={`${label} circular indicator`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-valuetext={`${clamped}% — ${valueText}`}
      data-testid={`kpi-ring-${testId}`}
    >
      <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="5"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (progress / 100) * circumference}
          className="kpi-ring-progress"
          data-testid={`kpi-ring-progress-${testId}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold pointer-events-none">
        {clamped}%
      </span>
    </div>
  );
}

function StockDonut({ overview }: { overview: StockOverviewMetrics }) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const [active, setActive] = useState(false);

  useEffect(() => {
    setActive(false);
    const timer = window.setTimeout(() => setActive(true), 80);
    return () => window.clearTimeout(timer);
  }, [overview.soldPercent, overview.remainingPercent, overview.lowStockPercent, overview.hasData]);

  const scale = active && overview.hasData ? 1 : 0;
  const remainingArc = overview.hasData
    ? (overview.remainingPercent / 100) * circumference * scale
    : 0;
  const soldArc = overview.hasData ? (overview.soldPercent / 100) * circumference * scale : 0;
  const lowArc =
    overview.hasData && overview.lowStockPercent > 0
      ? Math.min(
          (overview.remainingPercent / 100) * circumference * scale,
          (overview.lowStockPercent / 100) * circumference * scale
        )
      : 0;

  const arcTransition = 'stroke-dasharray 900ms cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div className="relative w-32 h-32 shrink-0" data-testid="stock-donut">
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
        {overview.hasData && (
          <>
            {/* Remaining (Emerald) */}
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#00C878"
              strokeWidth="16"
              style={{
                strokeDasharray: `${remainingArc} ${circumference}`,
                strokeDashoffset: 0,
                transition: arcTransition,
              }}
            />
            {/* Sold (Blue) */}
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#2563EB"
              strokeWidth="16"
              style={{
                strokeDasharray: `${soldArc} ${circumference}`,
                strokeDashoffset: -remainingArc,
                transition: arcTransition,
              }}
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
                style={{
                  strokeDasharray: `${lowArc} ${circumference}`,
                  strokeDashoffset: -(remainingArc + soldArc),
                  transition: arcTransition,
                }}
              />
            )}
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold">{overview.inStockPercent}%</span>
        <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          In Stock
        </span>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { products, sales, saleItems, settings } = useStore();
  const navigate = useNavigate();
  const [timeframe, setTimeframe] = useState<SalesTimeframe>('week');

  const kpis = useMemo(() => computeDashboardKPIs(products, sales), [products, sales]);
  const series = useMemo(() => computeSalesSeries(sales, timeframe), [sales, timeframe]);
  const stockOverview = useMemo(
    () => computeStockOverview(products, saleItems),
    [products, saleItems]
  );

  const kpiRings = useMemo(() => {
    const activeProducts = products.filter((product) => product.isActive);
    const totalActive = activeProducts.length;
    const inStockCount = activeProducts.filter((product) => product.stockQuantity > 0).length;

    const now = new Date();
    const monthSalesMinor = sales.reduce((sum, sale) => {
      const date = new Date(sale.createdAt);
      if (
        !Number.isNaN(date.getTime()) &&
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      ) {
        return sum + sale.totalAmountMinor;
      }
      return sum;
    }, 0);

    const productsPercent = totalActive > 0 ? (inStockCount / totalActive) * 100 : 0;
    const salesPercent =
      kpis.totalSalesMinor > 0 ? (monthSalesMinor / kpis.totalSalesMinor) * 100 : 0;
    const profitPercent =
      kpis.totalSalesMinor > 0 ? (kpis.totalProfitMinor / kpis.totalSalesMinor) * 100 : 0;
    const lowStockPercent = totalActive > 0 ? (kpis.lowStockCount / totalActive) * 100 : 0;

    return {
      products: {
        percent: productsPercent,
        valueText: `${inStockCount} of ${totalActive} active products in stock`,
      },
      sales: {
        percent: salesPercent,
        valueText: 'Share of all-time sales recorded this month',
      },
      profit: {
        percent: profitPercent,
        valueText: 'Profit margin on total sales',
      },
      lowStock: {
        percent: lowStockPercent,
        valueText: `${kpis.lowStockCount} of ${totalActive} active products low on stock`,
      },
    };
  }, [kpis, products, sales]);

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
  const seriesSignature = series
    .map((pt) => `${pt.label}:${pt.amountMinor}:${pt.orderCount}`)
    .join('|');

  const formatYLabel = (minor: number) => {
    const major = Math.round(minor / 100);
    if (major >= 1000) return `${(major / 1000).toFixed(major % 1000 === 0 ? 0 : 1)}k`;
    return String(major);
  };

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="dash-enter flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
          className="dash-enter surface-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4"
          style={{ borderLeftColor: '#6648f6', animationDelay: '60ms' }}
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

      {/* 4 Colored KPI Cards with animated circular indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          className="kpi-blue dash-enter rounded-2xl p-4 text-white flex items-center gap-3"
          style={{ animationDelay: '90ms' }}
        >
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white/90">Total Products</div>
            <div className="text-2xl font-extrabold mt-0.5">{kpis.totalProducts}</div>
          </div>
          <AnimatedKpiRing
            label="Total Products"
            percent={kpiRings.products.percent}
            valueText={kpiRings.products.valueText}
          />
        </div>

        <div
          className="kpi-green dash-enter rounded-2xl p-4 text-white flex items-center gap-3"
          style={{ animationDelay: '150ms' }}
        >
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white/90">Total Sales</div>
            <div className="text-2xl font-extrabold mt-0.5 truncate">
              {formatMoney(kpis.totalSalesMinor, settings.currencySymbol)}
            </div>
          </div>
          <AnimatedKpiRing
            label="Total Sales"
            percent={kpiRings.sales.percent}
            valueText={kpiRings.sales.valueText}
          />
        </div>

        <div
          className="kpi-amber dash-enter rounded-2xl p-4 text-white flex items-center gap-3"
          style={{ animationDelay: '210ms' }}
        >
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white/90">Total Profit</div>
            <div className="text-2xl font-extrabold mt-0.5 truncate">
              {formatMoney(kpis.totalProfitMinor, settings.currencySymbol)}
            </div>
          </div>
          <AnimatedKpiRing
            label="Total Profit"
            percent={kpiRings.profit.percent}
            valueText={kpiRings.profit.valueText}
          />
        </div>

        <div
          className="kpi-red dash-enter rounded-2xl p-4 text-white flex items-center gap-3"
          style={{ animationDelay: '270ms' }}
        >
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white/90">Low Stock</div>
            <div className="text-2xl font-extrabold mt-0.5">{kpis.lowStockCount}</div>
          </div>
          <AnimatedKpiRing
            label="Low Stock"
            percent={kpiRings.lowStock.percent}
            valueText={kpiRings.lowStock.valueText}
          />
        </div>
      </div>

      {/* Large Shortcut Cards */}
      <section aria-label="Dashboard shortcuts" className="space-y-3">
        <div className="dash-enter flex items-end justify-between gap-2" style={{ animationDelay: '300ms' }}>
          <div>
            <h2 className="text-base font-bold">Quick Shortcuts</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Jump straight to the workspace area you need.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {SHORTCUT_CARDS.map((card, idx) => (
            <button
              key={card.to}
              type="button"
              onClick={() => navigate(card.to)}
              data-target={card.to}
              className="dash-shortcut dash-enter surface-card rounded-2xl p-5 flex items-start gap-4 group text-left w-full cursor-pointer"
              style={
                {
                  animationDelay: `${330 + idx * 60}ms`,
                  '--shortcut-accent': card.accent,
                  '--shortcut-soft': card.accentSoft,
                } as CSSProperties
              }
            >
              <div
                className="shortcut-icon w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: card.accentSoft, color: card.accent }}
              >
                <card.Icon className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-[15px] tracking-tight">{card.title}</h3>
                <p
                  className="text-xs leading-relaxed mt-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {card.description}
                </p>
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold mt-3"
                  style={{ color: card.accent }}
                >
                  {card.cta}
                  <ArrowRight className="shortcut-arrow w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Bottom Row: Sales Overview + Stock Overview + Grocery Basket Illustration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Sales Overview */}
        <div
          className="dash-enter surface-card rounded-2xl p-5 xl:col-span-5 flex flex-col justify-between"
          style={{ animationDelay: '360ms' }}
        >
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
              <svg
                key={`${timeframe}:${seriesSignature}`}
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label={`Sales overview chart for ${timeframe}`}
              >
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
                {areaPath && (
                  <path d={areaPath} fill="url(#salesAreaGrad)" className="chart-area-anim" />
                )}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#6C4CF7"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    pathLength={1}
                    className="chart-line-anim"
                  />
                )}

                {/* Points & X Labels */}
                {chartPoints.map((pt, idx) => (
                  <g
                    key={`${pt.label}-${idx}`}
                    className="chart-point-anim"
                    style={{ animationDelay: `${Math.min(250 + idx * 55, 700)}ms` }}
                  >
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
        <div
          className="dash-enter surface-card rounded-2xl p-5 xl:col-span-4 flex flex-col justify-between"
          style={{ animationDelay: '420ms' }}
        >
          <div className="flex items-center gap-2 mb-3">
            <BarChart2 className="w-5 h-5 text-indigo-500" />
            <h2 className="font-bold text-base">Stock Overview</h2>
          </div>

          <div className="flex items-center justify-around gap-4 my-auto py-2">
            <StockDonut overview={stockOverview} />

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
        <div
          className="dash-enter xl:col-span-3 flex flex-col items-center justify-end py-2"
          style={{ animationDelay: '480ms' }}
        >
          <GroceryBasketArtwork className="w-full max-w-[260px]" />
        </div>
      </div>
    </div>
  );
}
