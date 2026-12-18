import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { minorToMajorInput, parseMajorToMinor } from '../domain/money';
import type { ProductRecord, ProductUnit } from '../domain/types';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from '../repositories/IndexedDBRepository';

const UNITS: ProductUnit[] = ['KG', 'Litre', 'Packet', 'Piece', 'Box', 'Dozen', 'Gram', 'ML'];

export function ProductModal({
  open,
  editingProduct,
  onClose,
}: {
  open: boolean;
  editingProduct: ProductRecord | null;
  onClose: () => void;
}) {
  const { categories, imageUrls, createCategory, createProduct, updateProduct, settings } =
    useStore();

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('0');
  const [unit, setUnit] = useState<ProductUnit>('KG');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');

  const [imageMode, setImageMode] = useState<'keep' | 'remove' | 'replace'>('keep');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAddingCategory(false);
    setNewCategoryName('');

    if (editingProduct) {
      setName(editingProduct.name);
      setCategoryId(editingProduct.categoryId);
      setSku(editingProduct.sku ?? '');
      setDescription(editingProduct.description ?? '');
      setCostPrice(minorToMajorInput(editingProduct.costPriceMinor));
      setSellingPrice(minorToMajorInput(editingProduct.sellingPriceMinor));
      setStockQuantity(String(editingProduct.stockQuantity));
      setUnit(editingProduct.unit);
      setLowStockThreshold(String(editingProduct.lowStockThreshold));
      setImageMode('keep');
      setSelectedFile(null);
      setPreviewUrl(editingProduct.imageId ? imageUrls[editingProduct.imageId] ?? null : null);
    } else {
      setName('');
      setCategoryId(categories[0]?.id ?? '');
      setSku('');
      setDescription('');
      setCostPrice('');
      setSellingPrice('');
      setStockQuantity('0');
      setUnit('KG');
      setLowStockThreshold('5');
      setImageMode('keep');
      setSelectedFile(null);
      setPreviewUrl(null);
    }
  }, [open, editingProduct, categories, imageUrls]);

  // Revoke temporary local object URLs on unmount or when replaced
  useEffect(() => {
    if (!selectedFile || !previewUrl) return;
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [selectedFile, previewUrl]);

  if (!open) return null;

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setError('Unsupported image format. Please choose PNG, JPEG, WebP, or GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image is larger than 5 MB. Please select a smaller image.');
      return;
    }

    setError(null);
    setSelectedFile(file);
    setImageMode('replace');
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setImageMode('remove');
  };

  const handleAddInlineCategory = async () => {
    if (!newCategoryName.trim()) {
      setError('Enter a category name.');
      return;
    }
    setError(null);
    try {
      const created = await createCategory(newCategoryName);
      setCategoryId(created.id);
      setNewCategoryName('');
      setAddingCategory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!categoryId) {
      setError('Please select or create a category.');
      return;
    }

    let costPriceMinor: number;
    let sellingPriceMinor: number;
    try {
      costPriceMinor = parseMajorToMinor(costPrice || '0');
      sellingPriceMinor = parseMajorToMinor(sellingPrice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid price entered.');
      return;
    }

    const parsedStock = Number(stockQuantity);
    const parsedThreshold = Number(lowStockThreshold);
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setError('Stock quantity must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0) {
      setError('Low stock threshold must be 0 or greater.');
      return;
    }

    setBusy(true);
    try {
      if (editingProduct) {
        const imgUpdate =
          imageMode === 'replace' && selectedFile
            ? ({ mode: 'replace', file: selectedFile } as const)
            : imageMode === 'remove'
            ? ({ mode: 'remove' } as const)
            : ({ mode: 'keep' } as const);

        await updateProduct(
          editingProduct.id,
          {
            name: name.trim(),
            categoryId,
            sku: sku.trim() || undefined,
            description: description.trim() || undefined,
            costPriceMinor,
            sellingPriceMinor,
            stockQuantity: parsedStock,
            unit,
            lowStockThreshold: parsedThreshold,
          },
          imgUpdate
        );
      } else {
        await createProduct(
          {
            name: name.trim(),
            categoryId,
            sku: sku.trim() || undefined,
            description: description.trim() || undefined,
            costPriceMinor,
            sellingPriceMinor,
            stockQuantity: parsedStock,
            unit,
            lowStockThreshold: parsedThreshold,
            isActive: true,
          },
          selectedFile
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="surface-card rounded-3xl max-w-2xl w-full p-6 sm:p-7 my-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 id="product-modal-title" className="text-xl font-bold">
              {editingProduct ? 'Edit Product' : 'Add New Product'}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Stored locally in browser IndexedDB with binary image Blob storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl hover:bg-slate-500/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Image Picker & Preview */}
          <div
            className="p-4 rounded-2xl border flex flex-col sm:flex-row items-center gap-4"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-white/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 flex items-center justify-center shrink-0">
              {previewUrl ? (
                <img src={previewUrl} alt="Product preview" className="w-full h-full object-cover" />
              ) : (
                <ImagePlus className="w-7 h-7" style={{ color: 'var(--text-muted)' }} />
              )}
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="text-sm font-semibold">Product Photo</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                PNG, JPEG, WebP, or GIF up to 5 MB.
              </p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-3">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChosen}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChosen}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="btn-interactive px-3 py-1.5 rounded-xl text-xs font-semibold text-white nav-pill-active flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {previewUrl ? 'Replace Photo' : 'Upload Photo'}
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="btn-interactive px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Camera
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="btn-interactive px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 bg-red-500/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-name">
                Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Basmati Rice"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold" htmlFor="prod-category">
                  Category *
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCategory((v) => !v)}
                  className="text-xs font-semibold text-indigo-500 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingCategory ? 'Cancel' : 'New Category'}
                </button>
              </div>
              {addingCategory ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Category name"
                    className="flex-1 px-3 py-2 rounded-xl text-sm border"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddInlineCategory}
                    className="btn-interactive px-3 py-2 rounded-xl text-xs font-semibold text-white nav-pill-active cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  id="prod-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  required
                >
                  <option value="">Select category…</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-cost">
                Cost Price ({settings.currencySymbol}) *
              </label>
              <input
                id="prod-cost"
                type="text"
                inputMode="decimal"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="e.g., 160"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-price">
                Selling Price ({settings.currencySymbol}) *
              </label>
              <input
                id="prod-price"
                type="text"
                inputMode="decimal"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="e.g., 200"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-unit">
                Unit *
              </label>
              <select
                id="prod-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-stock">
                Stock Quantity *
              </label>
              <input
                id="prod-stock"
                type="number"
                min="0"
                step="1"
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-threshold">
                Low Stock Alert At *
              </label>
              <input
                id="prod-threshold"
                type="number"
                min="0"
                step="1"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-sku">
                SKU / Barcode (Optional)
              </label>
              <input
                id="prod-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Optional code"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" htmlFor="prod-desc">
              Description (Optional)
            </label>
            <textarea
              id="prod-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes, brand, or pack details"
              className="w-full px-3.5 py-2 rounded-xl text-sm border resize-none"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-interactive px-5 py-2.5 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-interactive px-6 py-2.5 rounded-xl text-sm font-semibold text-white nav-pill-active disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingProduct ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
