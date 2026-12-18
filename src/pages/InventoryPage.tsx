import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../domain/money';
import type { ProductRecord } from '../domain/types';
import { isLowStock } from '../services/analytics';
import { InventoryBoxIcon } from '../components/Illustrations';
import { ProductModal } from '../components/ProductModal';

type StockFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';

export function InventoryPage() {
  const {
    categories,
    products,
    imageUrls,
    settings,
    globalSearch,
    deleteProduct,
  } = useStore();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const combinedQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (stockFilter === 'in_stock' && p.stockQuantity <= 0) return false;
      if (stockFilter === 'low_stock' && !isLowStock(p)) return false;
      if (stockFilter === 'out_of_stock' && p.stockQuantity > 0) return false;
      if (combinedQuery) {
        const catName = categoryNameById.get(p.categoryId)?.toLowerCase() ?? '';
        const matches =
          p.name.toLowerCase().includes(combinedQuery) ||
          catName.includes(combinedQuery) ||
          (p.sku?.toLowerCase().includes(combinedQuery) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [products, selectedCategory, stockFilter, combinedQuery, categoryNameById]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (product: ProductRecord) => {
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleDelete = async (product: ProductRecord) => {
    setError(null);
    setDeletingId(product.id);
    try {
      await deleteProduct(product.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <InventoryBoxIcon className="w-11 h-11 shrink-0" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Inventory Management</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Add, edit or manage your products.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="btn-interactive px-5 py-2.5 rounded-xl text-sm font-semibold text-white nav-pill-active flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {/* Category Chips + Search + Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`btn-interactive px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              selectedCategory === 'all'
                ? 'nav-pill-active text-white'
                : 'border'
            }`}
            style={
              selectedCategory !== 'all'
                ? {
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }
                : undefined
            }
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`btn-interactive px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                selectedCategory === cat.id ? 'nav-pill-active text-white' : 'border'
              }`}
              style={
                selectedCategory !== cat.id
                  ? {
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }
                  : undefined
              }
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-52">
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search..."
              aria-label="Filter inventory products"
              className="w-full pl-3.5 pr-9 py-2 rounded-xl text-xs border"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            <Search
              className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
          </div>

          <select
            aria-label="Stock filter"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as StockFilter)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <option value="all">Filter: All</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20"
        >
          {error}
        </div>
      )}

      {/* Products Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center">
            <div className="text-base font-bold">
              {products.length === 0
                ? 'No products in inventory yet'
                : 'No products match your search or filter'}
            </div>
            <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              {products.length === 0
                ? 'Click "Add Product" to create your first item with price, stock, and photo.'
                : 'Try clearing the search box or selecting another category.'}
            </p>
            {products.length === 0 && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="btn-interactive mt-4 px-5 py-2.5 rounded-xl text-xs font-semibold text-white nav-pill-active inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className="text-xs font-bold border-b"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <th className="py-3.5 px-4 w-12">#</th>
                  <th className="py-3.5 px-4">Product</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Price</th>
                  <th className="py-3.5 px-4">Stock</th>
                  <th className="py-3.5 px-4">Unit</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredProducts.map((product, index) => {
                  const thumbUrl = product.imageId ? imageUrls[product.imageId] : undefined;
                  const low = isLowStock(product);
                  const categoryLabel =
                    categoryNameById.get(product.categoryId) ?? 'Uncategorized';

                  return (
                    <tr
                      key={product.id}
                      className="text-sm hover:bg-indigo-500/4 transition-colors"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3.5 px-4 font-medium" style={{ color: 'var(--text-muted)' }}>
                        {index + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-indigo-500/10 flex items-center justify-center shrink-0">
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
                            <div className="font-semibold">{product.name}</div>
                            {product.sku && (
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                SKU: {product.sku}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4" style={{ color: 'var(--text-secondary)' }}>
                        {categoryLabel}
                      </td>
                      <td className="py-3.5 px-4 font-semibold">
                        {formatMoney(product.sellingPriceMinor, settings.currencySymbol)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            product.stockQuantity === 0
                              ? 'text-red-600'
                              : low
                              ? 'text-amber-600'
                              : ''
                          }`}
                        >
                          {product.stockQuantity}
                          {low && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Low
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-3.5 px-4" style={{ color: 'var(--text-secondary)' }}>
                        {product.unit}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(product)}
                            aria-label={`Edit ${product.name}`}
                            className="btn-interactive w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === product.id}
                            onClick={() => handleDelete(product)}
                            aria-label={`Delete ${product.name}`}
                            className="btn-interactive w-8 h-8 rounded-lg bg-red-500 text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ProductModal
        open={modalOpen}
        editingProduct={editingProduct}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
