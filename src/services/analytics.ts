import type {
  CategoryRecord,
  ProductRecord,
  SaleItemRecord,
  SaleRecord,
} from '../domain/types';

export type SalesTimeframe = 'week' | 'month' | 'all';

export interface DashboardKPIs {
  totalProducts: number;
  totalSalesMinor: number;
  totalProfitMinor: number;
  lowStockCount: number;
}

export interface SalesSeriesPoint {
  label: string;
  amountMinor: number;
  profitMinor: number;
  orderCount: number;
}

export interface StockOverviewMetrics {
  hasData: boolean;
  inStockPercent: number;
  soldPercent: number;
  remainingPercent: number;
  lowStockPercent: number;
  totalRemainingUnits: number;
  totalSoldUnits: number;
  lowStockProductCount: number;
}

export interface TopProductStat {
  productId: string;
  name: string;
  quantitySold: number;
  revenueMinor: number;
  profitMinor: number;
}

export interface CategoryStat {
  categoryId: string;
  categoryName: string;
  productCount: number;
  stockUnits: number;
  inventoryValueMinor: number;
}

export function isLowStock(product: ProductRecord): boolean {
  return product.isActive && product.stockQuantity <= product.lowStockThreshold;
}

export function computeDashboardKPIs(
  products: ProductRecord[],
  sales: SaleRecord[]
): DashboardKPIs {
  const activeProducts = products.filter((p) => p.isActive);
  let totalSalesMinor = 0;
  let totalProfitMinor = 0;
  for (const sale of sales) {
    totalSalesMinor += sale.totalAmountMinor;
    totalProfitMinor += sale.grossProfitMinor;
  }
  const lowStockCount = activeProducts.filter(isLowStock).length;

  return {
    totalProducts: activeProducts.length,
    totalSalesMinor,
    totalProfitMinor,
    lowStockCount,
  };
}

export function computeSalesSeries(
  sales: SaleRecord[],
  timeframe: SalesTimeframe,
  referenceDate = new Date()
): SalesSeriesPoint[] {
  if (timeframe === 'week') {
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const currentDay = referenceDate.getDay(); // 0=Sun..6=Sat
    const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
    const monday = new Date(referenceDate);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() + diffToMonday);

    const points: SalesSeriesPoint[] = dayLabels.map((label) => ({
      label,
      amountMinor: 0,
      profitMinor: 0,
      orderCount: 0,
    }));

    for (const sale of sales) {
      const saleDate = new Date(sale.createdAt);
      const dayStart = new Date(saleDate);
      dayStart.setHours(0, 0, 0, 0);
      const diffDays = Math.round((dayStart.getTime() - monday.getTime()) / 86_400_000);
      if (diffDays >= 0 && diffDays < 7) {
        points[diffDays].amountMinor += sale.totalAmountMinor;
        points[diffDays].profitMinor += sale.grossProfitMinor;
        points[diffDays].orderCount += 1;
      }
    }
    return points;
  }

  if (timeframe === 'month') {
    const year = referenceDate.getFullYear();
    const month = referenceDate.getMonth();
    const points: SalesSeriesPoint[] = [
      { label: 'Wk 1', amountMinor: 0, profitMinor: 0, orderCount: 0 },
      { label: 'Wk 2', amountMinor: 0, profitMinor: 0, orderCount: 0 },
      { label: 'Wk 3', amountMinor: 0, profitMinor: 0, orderCount: 0 },
      { label: 'Wk 4', amountMinor: 0, profitMinor: 0, orderCount: 0 },
      { label: 'Wk 5', amountMinor: 0, profitMinor: 0, orderCount: 0 },
    ];
    for (const sale of sales) {
      const d = new Date(sale.createdAt);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const weekIdx = Math.min(4, Math.floor((d.getDate() - 1) / 7));
        points[weekIdx].amountMinor += sale.totalAmountMinor;
        points[weekIdx].profitMinor += sale.grossProfitMinor;
        points[weekIdx].orderCount += 1;
      }
    }
    return points;
  }

  // 'all' — group by YYYY-MM
  const byMonth = new Map<string, SalesSeriesPoint>();
  const sorted = [...sales].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const sale of sorted) {
    const d = new Date(sale.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    const existing = byMonth.get(key) ?? {
      label,
      amountMinor: 0,
      profitMinor: 0,
      orderCount: 0,
    };
    existing.amountMinor += sale.totalAmountMinor;
    existing.profitMinor += sale.grossProfitMinor;
    existing.orderCount += 1;
    byMonth.set(key, existing);
  }
  return Array.from(byMonth.values());
}

export function computeStockOverview(
  products: ProductRecord[],
  saleItems: SaleItemRecord[]
): StockOverviewMetrics {
  const activeProducts = products.filter((p) => p.isActive);
  const totalRemainingUnits = activeProducts.reduce((sum, p) => sum + p.stockQuantity, 0);
  const totalSoldUnits = saleItems.reduce((sum, item) => sum + item.quantity, 0);
  const lowStockProductCount = activeProducts.filter(isLowStock).length;

  const totalPool = totalRemainingUnits + totalSoldUnits;
  if (totalPool === 0 && activeProducts.length === 0) {
    return {
      hasData: false,
      inStockPercent: 0,
      soldPercent: 0,
      remainingPercent: 0,
      lowStockPercent: 0,
      totalRemainingUnits: 0,
      totalSoldUnits: 0,
      lowStockProductCount: 0,
    };
  }

  const soldPercent = totalPool > 0 ? Math.round((totalSoldUnits / totalPool) * 100) : 0;
  const remainingPercent = totalPool > 0 ? 100 - soldPercent : 0;
  const lowStockPercent =
    activeProducts.length > 0
      ? Math.round((lowStockProductCount / activeProducts.length) * 100)
      : 0;

  return {
    hasData: true,
    inStockPercent: remainingPercent,
    soldPercent,
    remainingPercent,
    lowStockPercent,
    totalRemainingUnits,
    totalSoldUnits,
    lowStockProductCount,
  };
}

export function computeTopProducts(saleItems: SaleItemRecord[], limit = 5): TopProductStat[] {
  const map = new Map<string, TopProductStat>();
  for (const item of saleItems) {
    const existing = map.get(item.productId) ?? {
      productId: item.productId,
      name: item.productNameSnapshot,
      quantitySold: 0,
      revenueMinor: 0,
      profitMinor: 0,
    };
    existing.quantitySold += item.quantity;
    existing.revenueMinor += item.lineTotalMinor;
    existing.profitMinor += item.lineProfitMinor;
    map.set(item.productId, existing);
  }
  return Array.from(map.values())
    .sort((a, b) => b.revenueMinor - a.revenueMinor)
    .slice(0, limit);
}

export function computeCategoryStats(
  products: ProductRecord[],
  categories: CategoryRecord[]
): CategoryStat[] {
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const stats = new Map<string, CategoryStat>();

  for (const cat of categories) {
    stats.set(cat.id, {
      categoryId: cat.id,
      categoryName: cat.name,
      productCount: 0,
      stockUnits: 0,
      inventoryValueMinor: 0,
    });
  }

  for (const p of products.filter((prod) => prod.isActive)) {
    const catName = categoryNameById.get(p.categoryId) ?? 'Uncategorized';
    const existing = stats.get(p.categoryId) ?? {
      categoryId: p.categoryId,
      categoryName: catName,
      productCount: 0,
      stockUnits: 0,
      inventoryValueMinor: 0,
    };
    existing.productCount += 1;
    existing.stockUnits += p.stockQuantity;
    existing.inventoryValueMinor += p.costPriceMinor * p.stockQuantity;
    stats.set(p.categoryId, existing);
  }

  return Array.from(stats.values()).sort((a, b) => b.inventoryValueMinor - a.inventoryValueMinor);
}
