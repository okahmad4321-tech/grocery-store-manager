import Dexie, { type Table } from 'dexie';
import {
  base64ToBytes,
  bytesToBase64,
  decryptTextWithPassphrase,
  derivePasswordHash,
  encryptTextWithPassphrase,
  sha256Hex,
  validateStrongPassword,
  validateUsername,
  verifyPasswordHash,
} from '../domain/security';
import type {
  AppSettingRecord,
  BackupDataBundle,
  BackupFilePayload,
  BackupSummary,
  CategoryRecord,
  CheckoutInput,
  CheckoutResult,
  ProductImageRecord,
  ProductRecord,
  RestoreMode,
  SaleItemRecord,
  SaleRecord,
  SerializedProductImage,
  StockMovementRecord,
  StorageUsageInfo,
  WorkspaceRecord,
} from '../domain/types';
import type { StorageRepository } from './StorageRepository';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_BACKUP_JSON_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export class StorageError extends Error {
  readonly code: 'UNAVAILABLE' | 'QUOTA_EXCEEDED' | 'VALIDATION' | 'AUTH' | 'NOT_FOUND' | 'WRITE_FAILED';

  constructor(
    code: 'UNAVAILABLE' | 'QUOTA_EXCEEDED' | 'VALIDATION' | 'AUTH' | 'NOT_FOUND' | 'WRITE_FAILED',
    message: string
  ) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
  }
}

export class GroceryStoreDB extends Dexie {
  workspaces!: Table<WorkspaceRecord, string>;
  categories!: Table<CategoryRecord, string>;
  products!: Table<ProductRecord, string>;
  productImages!: Table<ProductImageRecord, string>;
  sales!: Table<SaleRecord, string>;
  saleItems!: Table<SaleItemRecord, string>;
  stockMovements!: Table<StockMovementRecord, string>;
  appSettings!: Table<AppSettingRecord, string>;

  constructor(dbName = 'grocery_store_manager_db') {
    super(dbName);

    this.version(1).stores({
      workspaces: 'id, username',
      categories: 'id, workspaceId, [workspaceId+name]',
      products: 'id, workspaceId, categoryId, [workspaceId+categoryId], [workspaceId+name]',
      productImages: 'id, workspaceId',
      sales: 'id, workspaceId, receiptNumber, [workspaceId+createdAt]',
      saleItems: 'id, workspaceId, saleId, productId, [workspaceId+saleId]',
      stockMovements: 'id, workspaceId, productId, [workspaceId+productId], [workspaceId+createdAt]',
      appSettings: 'id, workspaceId, [workspaceId+key]',
    });

    // Version 2: Adds sku index and guarantees existing product records retain data cleanly.
    this.version(2)
      .stores({
        workspaces: 'id, username',
        categories: 'id, workspaceId, [workspaceId+name]',
        products: 'id, workspaceId, categoryId, sku, [workspaceId+categoryId], [workspaceId+name]',
        productImages: 'id, workspaceId',
        sales: 'id, workspaceId, receiptNumber, [workspaceId+createdAt]',
        saleItems: 'id, workspaceId, saleId, productId, [workspaceId+saleId]',
        stockMovements: 'id, workspaceId, productId, [workspaceId+productId], [workspaceId+createdAt]',
        appSettings: 'id, workspaceId, [workspaceId+key]',
      })
      .upgrade(async (tx) => {
        await tx
          .table('products')
          .toCollection()
          .modify((product: ProductRecord) => {
            if (typeof product.isActive !== 'boolean') {
              product.isActive = true;
            }
            if (typeof product.lowStockThreshold !== 'number') {
              product.lowStockThreshold = 5;
            }
          });
      });
  }
}

function createId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function wrapDexieError(err: unknown, fallbackMessage: string): never {
  if (err instanceof StorageError) {
    throw err;
  }
  const errObj = err as { name?: string; message?: string } | null;
  const errName = errObj?.name ?? '';
  const errMsg = errObj?.message ?? '';

  if (errName === 'QuotaExceededError' || errMsg.toLowerCase().includes('quota')) {
    throw new StorageError(
      'QUOTA_EXCEEDED',
      'Browser storage quota exceeded. Export a JSON backup and remove unused product images or old data.'
    );
  }
  throw new StorageError('WRITE_FAILED', errMsg || fallbackMessage);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}

function validateProductFields(input: {
  name: string;
  costPriceMinor: number;
  sellingPriceMinor: number;
  stockQuantity: number;
  lowStockThreshold: number;
}) {
  if (!input.name.trim()) {
    throw new StorageError('VALIDATION', 'Product name is required.');
  }
  if (!Number.isSafeInteger(input.costPriceMinor) || input.costPriceMinor < 0) {
    throw new StorageError('VALIDATION', 'Cost price must be a valid non-negative amount.');
  }
  if (!Number.isSafeInteger(input.sellingPriceMinor) || input.sellingPriceMinor < 0) {
    throw new StorageError('VALIDATION', 'Selling price must be a valid non-negative amount.');
  }
  if (!Number.isFinite(input.stockQuantity) || input.stockQuantity < 0) {
    throw new StorageError('VALIDATION', 'Stock quantity cannot be negative.');
  }
  if (!Number.isFinite(input.lowStockThreshold) || input.lowStockThreshold < 0) {
    throw new StorageError('VALIDATION', 'Low stock threshold cannot be negative.');
  }
}

function validateImageFile(file: Blob): void {
  const mime = file.type || 'application/octet-stream';
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new StorageError(
      'VALIDATION',
      'Unsupported image type. Please choose a PNG, JPEG, WebP, or GIF image.'
    );
  }
  if (file.size <= 0) {
    throw new StorageError('VALIDATION', 'Selected image file is empty.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new StorageError('VALIDATION', 'Product image must be 5 MB or smaller.');
  }
}

export class IndexedDBRepository implements StorageRepository {
  private readonly db: GroceryStoreDB;

  constructor(dbName = 'grocery_store_manager_db') {
    this.db = new GroceryStoreDB(dbName);
  }

  getDatabaseInstance(): GroceryStoreDB {
    return this.db;
  }

  async initialize(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      throw new StorageError(
        'UNAVAILABLE',
        'IndexedDB is not supported or is disabled in this browser (such as restricted private browsing). Local persistence cannot start.'
      );
    }
    try {
      await this.db.open();
    } catch (err) {
      wrapDexieError(err, 'Failed to open local IndexedDB database.');
    }
  }

  async getActiveWorkspace(): Promise<WorkspaceRecord | null> {
    const all = await this.db.workspaces.toArray();
    return all[0] ?? null;
  }

  async createWorkspace(username: string, password: string): Promise<WorkspaceRecord> {
    const trimmedUsername = username.trim();
    const userError = validateUsername(trimmedUsername);
    if (userError) {
      throw new StorageError('VALIDATION', userError);
    }
    const passError = validateStrongPassword(password, trimmedUsername);
    if (passError) {
      throw new StorageError('VALIDATION', passError);
    }

    const existing = await this.getActiveWorkspace();
    if (existing) {
      throw new StorageError(
        'VALIDATION',
        'A local workspace already exists in this browser profile. Unlock it or use Factory Reset first.'
      );
    }

    try {
      const { hashBase64, saltBase64, iterations } = await derivePasswordHash(password);
      const timestamp = nowIso();
      const workspace: WorkspaceRecord = {
        id: createId(),
        username: trimmedUsername,
        passwordHash: hashBase64,
        salt: saltBase64,
        kdfIterations: iterations,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      await this.db.transaction('rw', [this.db.workspaces, this.db.appSettings], async () => {
        await this.db.workspaces.add(workspace);
        await this.db.appSettings.bulkAdd([
          {
            id: createId(),
            workspaceId: workspace.id,
            key: 'currencySymbol',
            value: 'Rs.',
            updatedAt: timestamp,
          },
          {
            id: createId(),
            workspaceId: workspace.id,
            key: 'storeName',
            value: 'Grocery Store',
            updatedAt: timestamp,
          },
          {
            id: createId(),
            workspaceId: workspace.id,
            key: 'autoLockMinutes',
            value: 15,
            updatedAt: timestamp,
          },
          {
            id: createId(),
            workspaceId: workspace.id,
            key: 'theme',
            value: 'light',
            updatedAt: timestamp,
          },
        ]);
      });

      return workspace;
    } catch (err) {
      wrapDexieError(err, 'Failed to create local workspace.');
    }
  }

  async unlockWorkspace(username: string, password: string): Promise<WorkspaceRecord> {
    const workspace = await this.getActiveWorkspace();
    if (!workspace) {
      throw new StorageError('NOT_FOUND', 'No local workspace exists in this browser.');
    }
    if (workspace.username.toLowerCase() !== username.trim().toLowerCase()) {
      throw new StorageError('AUTH', 'Invalid workspace username or password.');
    }
    const valid = await verifyPasswordHash(
      password,
      workspace.passwordHash,
      workspace.salt,
      workspace.kdfIterations
    );
    if (!valid) {
      throw new StorageError('AUTH', 'Invalid workspace username or password.');
    }
    return workspace;
  }

  async listCategories(workspaceId: string): Promise<CategoryRecord[]> {
    const list = await this.db.categories.where('workspaceId').equals(workspaceId).toArray();
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  async getCategory(workspaceId: string, id: string): Promise<CategoryRecord | null> {
    const record = await this.db.categories.get(id);
    if (!record || record.workspaceId !== workspaceId) return null;
    return record;
  }

  async createCategory(workspaceId: string, name: string): Promise<CategoryRecord> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new StorageError('VALIDATION', 'Category name is required.');
    }
    const existing = await this.listCategories(workspaceId);
    if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      throw new StorageError('VALIDATION', `Category "${trimmed}" already exists.`);
    }
    const timestamp = nowIso();
    const record: CategoryRecord = {
      id: createId(),
      workspaceId,
      name: trimmed,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    try {
      await this.db.categories.add(record);
      return record;
    } catch (err) {
      wrapDexieError(err, 'Failed to save category.');
    }
  }

  async updateCategory(workspaceId: string, id: string, name: string): Promise<CategoryRecord> {
    const existing = await this.getCategory(workspaceId, id);
    if (!existing) {
      throw new StorageError('NOT_FOUND', 'Category not found in this workspace.');
    }
    const trimmed = name.trim();
    if (!trimmed) {
      throw new StorageError('VALIDATION', 'Category name is required.');
    }
    const updated: CategoryRecord = {
      ...existing,
      name: trimmed,
      updatedAt: nowIso(),
    };
    try {
      await this.db.categories.put(updated);
      return updated;
    } catch (err) {
      wrapDexieError(err, 'Failed to update category.');
    }
  }

  async deleteCategory(workspaceId: string, id: string): Promise<void> {
    const existing = await this.getCategory(workspaceId, id);
    if (!existing) return;
    const productsInCategory = await this.db.products
      .where('[workspaceId+categoryId]')
      .equals([workspaceId, id])
      .count();
    if (productsInCategory > 0) {
      throw new StorageError(
        'VALIDATION',
        'Cannot delete a category that still has products assigned. Reassign those products first.'
      );
    }
    try {
      await this.db.categories.delete(id);
    } catch (err) {
      wrapDexieError(err, 'Failed to delete category.');
    }
  }

  async listProducts(workspaceId: string): Promise<ProductRecord[]> {
    const list = await this.db.products.where('workspaceId').equals(workspaceId).toArray();
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getProduct(workspaceId: string, id: string): Promise<ProductRecord | null> {
    const record = await this.db.products.get(id);
    if (!record || record.workspaceId !== workspaceId) return null;
    return record;
  }

  async createProduct(
    workspaceId: string,
    input: Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>,
    imageFile?: Blob | null
  ): Promise<ProductRecord> {
    validateProductFields(input);
    if (imageFile) {
      validateImageFile(imageFile);
    }

    const timestamp = nowIso();
    const productId = createId();
    const imageId = imageFile ? createId() : undefined;

    const record: ProductRecord = {
      ...input,
      name: input.name.trim(),
      sku: input.sku?.trim() || undefined,
      description: input.description?.trim() || undefined,
      id: productId,
      workspaceId,
      imageId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    try {
      await this.db.transaction(
        'rw',
        [this.db.products, this.db.productImages, this.db.stockMovements],
        async () => {
          if (imageFile && imageId) {
            await this.db.productImages.add({
              id: imageId,
              workspaceId,
              blob: imageFile,
              mimeType: imageFile.type,
              sizeBytes: imageFile.size,
              createdAt: timestamp,
            });
          }
          await this.db.products.add(record);
          if (record.stockQuantity > 0) {
            await this.db.stockMovements.add({
              id: createId(),
              workspaceId,
              productId: record.id,
              movementType: 'initial',
              quantityChange: record.stockQuantity,
              referenceType: 'manual',
              note: 'Initial stock added',
              createdAt: timestamp,
            });
          }
        }
      );
      return record;
    } catch (err) {
      wrapDexieError(err, 'Failed to create product.');
    }
  }

  async updateProduct(
    workspaceId: string,
    id: string,
    updates: Partial<Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>,
    imageUpdate: { mode: 'keep' } | { mode: 'remove' } | { mode: 'replace'; file: Blob } = {
      mode: 'keep',
    }
  ): Promise<ProductRecord> {
    const existing = await this.getProduct(workspaceId, id);
    if (!existing) {
      throw new StorageError('NOT_FOUND', 'Product not found in this workspace.');
    }

    if (imageUpdate.mode === 'replace') {
      validateImageFile(imageUpdate.file);
    }

    const merged: ProductRecord = {
      ...existing,
      ...updates,
      name: (updates.name ?? existing.name).trim(),
      sku: (updates.sku ?? existing.sku)?.trim() || undefined,
      description: (updates.description ?? existing.description)?.trim() || undefined,
      updatedAt: nowIso(),
    };

    validateProductFields(merged);

    const stockDelta = merged.stockQuantity - existing.stockQuantity;
    const timestamp = merged.updatedAt;

    try {
      await this.db.transaction(
        'rw',
        [this.db.products, this.db.productImages, this.db.stockMovements],
        async () => {
          if (imageUpdate.mode === 'remove') {
            if (existing.imageId) {
              await this.db.productImages.delete(existing.imageId);
            }
            merged.imageId = undefined;
          } else if (imageUpdate.mode === 'replace') {
            if (existing.imageId) {
              await this.db.productImages.delete(existing.imageId);
            }
            const newImageId = createId();
            await this.db.productImages.add({
              id: newImageId,
              workspaceId,
              blob: imageUpdate.file,
              mimeType: imageUpdate.file.type,
              sizeBytes: imageUpdate.file.size,
              createdAt: timestamp,
            });
            merged.imageId = newImageId;
          }

          await this.db.products.put(merged);

          if (stockDelta !== 0) {
            await this.db.stockMovements.add({
              id: createId(),
              workspaceId,
              productId: merged.id,
              movementType: stockDelta > 0 ? 'restock' : 'adjustment',
              quantityChange: stockDelta,
              referenceType: 'manual',
              note: stockDelta > 0 ? 'Manual stock increase' : 'Manual stock adjustment',
              createdAt: timestamp,
            });
          }
        }
      );
      return merged;
    } catch (err) {
      wrapDexieError(err, 'Failed to update product.');
    }
  }

  async deleteProduct(workspaceId: string, id: string): Promise<void> {
    const existing = await this.getProduct(workspaceId, id);
    if (!existing) return;

    try {
      await this.db.transaction('rw', [this.db.products, this.db.productImages], async () => {
        if (existing.imageId) {
          await this.db.productImages.delete(existing.imageId);
        }
        await this.db.products.delete(id);
      });
    } catch (err) {
      wrapDexieError(err, 'Failed to delete product.');
    }
  }

  async getProductImage(workspaceId: string, imageId: string): Promise<ProductImageRecord | null> {
    const img = await this.db.productImages.get(imageId);
    if (!img || img.workspaceId !== workspaceId) return null;
    return img;
  }

  async listSales(workspaceId: string): Promise<SaleRecord[]> {
    const list = await this.db.sales.where('workspaceId').equals(workspaceId).toArray();
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listSaleItems(workspaceId: string, saleId?: string): Promise<SaleItemRecord[]> {
    if (saleId) {
      return this.db.saleItems
        .where('[workspaceId+saleId]')
        .equals([workspaceId, saleId])
        .toArray();
    }
    return this.db.saleItems.where('workspaceId').equals(workspaceId).toArray();
  }

  async listStockMovements(workspaceId: string, productId?: string): Promise<StockMovementRecord[]> {
    const rows = productId
      ? await this.db.stockMovements
          .where('[workspaceId+productId]')
          .equals([workspaceId, productId])
          .toArray()
      : await this.db.stockMovements.where('workspaceId').equals(workspaceId).toArray();
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async checkoutAtomic(workspaceId: string, input: CheckoutInput): Promise<CheckoutResult> {
    if (!input.items.length) {
      throw new StorageError('VALIDATION', 'Add at least one product before completing a sale.');
    }

    // Aggregate quantities per productId so duplicate lines cannot bypass stock checks.
    const quantityByProduct = new Map<string, number>();
    for (const item of input.items) {
      if (!Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isInteger(item.quantity)) {
        throw new StorageError('VALIDATION', 'Item quantity must be a positive whole number.');
      }
      quantityByProduct.set(
        item.productId,
        (quantityByProduct.get(item.productId) ?? 0) + item.quantity
      );
    }

    const discountMinor = input.discountAmountMinor ?? 0;
    if (!Number.isSafeInteger(discountMinor) || discountMinor < 0) {
      throw new StorageError('VALIDATION', 'Discount amount must be non-negative.');
    }

    try {
      return await this.db.transaction(
        'rw',
        [this.db.products, this.db.sales, this.db.saleItems, this.db.stockMovements],
        async () => {
          const timestamp = nowIso();
          const saleId = createId();
          const dateSlug = timestamp.slice(0, 10).replace(/-/g, '');
          const shortSuffix = saleId.slice(0, 5).toUpperCase();
          const receiptNumber = `RCP-${dateSlug}-${shortSuffix}`;

          let subtotalMinor = 0;
          let totalCostMinor = 0;
          const saleItems: SaleItemRecord[] = [];
          const movements: StockMovementRecord[] = [];

          for (const [productId, qty] of quantityByProduct.entries()) {
            const product = await this.db.products.get(productId);
            if (!product || product.workspaceId !== workspaceId) {
              throw new StorageError('NOT_FOUND', 'One of the selected products no longer exists.');
            }
            if (!product.isActive) {
              throw new StorageError(
                'VALIDATION',
                `Product "${product.name}" is inactive and cannot be sold.`
              );
            }
            if (product.stockQuantity < qty) {
              throw new StorageError(
                'VALIDATION',
                `Insufficient stock for "${product.name}". Available: ${product.stockQuantity}, requested: ${qty}.`
              );
            }

            const lineTotalMinor = product.sellingPriceMinor * qty;
            const lineCostMinor = product.costPriceMinor * qty;
            const lineProfitMinor = lineTotalMinor - lineCostMinor;

            subtotalMinor += lineTotalMinor;
            totalCostMinor += lineCostMinor;

            const updatedStock = product.stockQuantity - qty;
            await this.db.products.update(product.id, {
              stockQuantity: updatedStock,
              updatedAt: timestamp,
            });

            saleItems.push({
              id: createId(),
              workspaceId,
              saleId,
              productId: product.id,
              productNameSnapshot: product.name,
              quantity: qty,
              unitPriceMinor: product.sellingPriceMinor,
              unitCostSnapshotMinor: product.costPriceMinor,
              lineTotalMinor,
              lineCostMinor,
              lineProfitMinor,
            });

            movements.push({
              id: createId(),
              workspaceId,
              productId: product.id,
              movementType: 'sale',
              quantityChange: -qty,
              referenceType: 'sale',
              referenceId: saleId,
              note: `Sale ${receiptNumber}`,
              createdAt: timestamp,
            });
          }

          if (discountMinor > subtotalMinor) {
            throw new StorageError(
              'VALIDATION',
              'Discount cannot exceed the sale subtotal.'
            );
          }

          const totalAmountMinor = subtotalMinor - discountMinor;
          const grossProfitMinor = totalAmountMinor - totalCostMinor;

          const sale: SaleRecord = {
            id: saleId,
            workspaceId,
            receiptNumber,
            subtotalMinor,
            discountAmountMinor: discountMinor,
            totalAmountMinor,
            totalCostMinor,
            grossProfitMinor,
            note: input.note?.trim() || undefined,
            createdAt: timestamp,
          };

          await this.db.sales.add(sale);
          await this.db.saleItems.bulkAdd(saleItems);
          await this.db.stockMovements.bulkAdd(movements);

          return { sale, items: saleItems, movements };
        }
      );
    } catch (err) {
      wrapDexieError(err, 'Checkout failed and was rolled back cleanly.');
    }
  }

  async listSettings(workspaceId: string): Promise<AppSettingRecord[]> {
    return this.db.appSettings.where('workspaceId').equals(workspaceId).toArray();
  }

  async setSetting(
    workspaceId: string,
    key: string,
    value: string | number | boolean
  ): Promise<AppSettingRecord> {
    const existing = await this.db.appSettings
      .where('[workspaceId+key]')
      .equals([workspaceId, key])
      .first();

    const record: AppSettingRecord = {
      id: existing?.id ?? createId(),
      workspaceId,
      key,
      value,
      updatedAt: nowIso(),
    };
    try {
      await this.db.appSettings.put(record);
      return record;
    } catch (err) {
      wrapDexieError(err, 'Failed to save workspace setting.');
    }
  }

  async runTransaction<T>(fn: () => Promise<T>): Promise<T> {
    return this.db.transaction(
      'rw',
      [
        this.db.workspaces,
        this.db.categories,
        this.db.products,
        this.db.productImages,
        this.db.sales,
        this.db.saleItems,
        this.db.stockMovements,
        this.db.appSettings,
      ],
      fn
    );
  }

  async exportBackup(
    workspaceId: string,
    encryptionPassphrase?: string
  ): Promise<BackupFilePayload> {
    const workspace = await this.db.workspaces.get(workspaceId);
    if (!workspace) {
      throw new StorageError('NOT_FOUND', 'Workspace not found.');
    }

    const [categories, products, rawImages, sales, saleItems, stockMovements, appSettings] =
      await Promise.all([
        this.db.categories.where('workspaceId').equals(workspaceId).toArray(),
        this.db.products.where('workspaceId').equals(workspaceId).toArray(),
        this.db.productImages.where('workspaceId').equals(workspaceId).toArray(),
        this.db.sales.where('workspaceId').equals(workspaceId).toArray(),
        this.db.saleItems.where('workspaceId').equals(workspaceId).toArray(),
        this.db.stockMovements.where('workspaceId').equals(workspaceId).toArray(),
        this.db.appSettings.where('workspaceId').equals(workspaceId).toArray(),
      ]);

    const productImages: SerializedProductImage[] = await Promise.all(
      rawImages.map(async (img) => ({
        id: img.id,
        workspaceId: img.workspaceId,
        mimeType: img.mimeType,
        sizeBytes: img.sizeBytes,
        base64Data: await blobToBase64(img.blob),
        createdAt: img.createdAt,
      }))
    );

    const dataBundle: BackupDataBundle = {
      categories,
      products,
      productImages,
      sales,
      saleItems,
      stockMovements,
      appSettings,
    };

    const canonicalJson = JSON.stringify(dataBundle);
    const integritySha256 = await sha256Hex(canonicalJson);
    const exportedAt = nowIso();

    const basePayload: BackupFilePayload = {
      format: 'grocery-store-manager-backup',
      schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt,
      workspace: {
        id: workspace.id,
        username: workspace.username,
        createdAt: workspace.createdAt,
      },
      encrypted: Boolean(encryptionPassphrase && encryptionPassphrase.length > 0),
      integritySha256,
    };

    if (encryptionPassphrase && encryptionPassphrase.length > 0) {
      basePayload.encryptedPayload = await encryptTextWithPassphrase(
        canonicalJson,
        encryptionPassphrase
      );
      return basePayload;
    }

    basePayload.data = dataBundle;
    return basePayload;
  }

  async validateAndParseBackup(
    rawJson: string,
    decryptionPassphrase?: string
  ): Promise<{ payload: BackupFilePayload; data: BackupDataBundle; summary: BackupSummary }> {
    const byteLength = new TextEncoder().encode(rawJson).byteLength;
    if (byteLength > MAX_BACKUP_JSON_BYTES) {
      throw new StorageError('VALIDATION', 'Backup file exceeds the 50 MB safety limit.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new StorageError('VALIDATION', 'Selected file is not valid JSON.');
    }

    const payload = parsed as Partial<BackupFilePayload>;
    if (
      !payload ||
      payload.format !== 'grocery-store-manager-backup' ||
      typeof payload.schemaVersion !== 'number' ||
      !payload.workspace?.username ||
      !payload.integritySha256
    ) {
      throw new StorageError(
        'VALIDATION',
        'Unrecognized backup format. Expected a Grocery Store Manager JSON backup.'
      );
    }

    if (payload.schemaVersion > CURRENT_BACKUP_SCHEMA_VERSION || payload.schemaVersion < 1) {
      throw new StorageError(
        'VALIDATION',
        `Unsupported backup schema version (${payload.schemaVersion}).`
      );
    }

    let data: BackupDataBundle;
    if (payload.encrypted) {
      if (!payload.encryptedPayload) {
        throw new StorageError('VALIDATION', 'Encrypted backup payload is missing.');
      }
      if (!decryptionPassphrase) {
        throw new StorageError('AUTH', 'This backup is encrypted. Enter the backup password to decrypt it.');
      }
      try {
        const decryptedText = await decryptTextWithPassphrase(
          payload.encryptedPayload,
          decryptionPassphrase
        );
        data = JSON.parse(decryptedText) as BackupDataBundle;
      } catch {
        throw new StorageError('AUTH', 'Could not decrypt backup. Check your backup password.');
      }
    } else {
      if (!payload.data) {
        throw new StorageError('VALIDATION', 'Backup data section is missing.');
      }
      data = payload.data;
    }

    // Verify integrity checksum against canonical JSON before trusting records.
    const computedChecksum = await sha256Hex(JSON.stringify(data));
    if (computedChecksum !== payload.integritySha256) {
      throw new StorageError(
        'VALIDATION',
        'Backup integrity verification failed. The file may be corrupted or modified.'
      );
    }

    const requiredArrays: Array<keyof BackupDataBundle> = [
      'categories',
      'products',
      'productImages',
      'sales',
      'saleItems',
      'stockMovements',
      'appSettings',
    ];
    for (const key of requiredArrays) {
      if (!Array.isArray(data[key])) {
        throw new StorageError('VALIDATION', `Backup is missing valid "${key}" records.`);
      }
    }

    for (const product of data.products) {
      if (
        !product.id ||
        !product.name ||
        !Number.isSafeInteger(product.costPriceMinor) ||
        !Number.isSafeInteger(product.sellingPriceMinor) ||
        product.stockQuantity < 0
      ) {
        throw new StorageError(
          'VALIDATION',
          `Backup contains an invalid product record (${product?.name ?? 'unknown'}).`
        );
      }
    }

    for (const img of data.productImages) {
      if (!img.id || !img.base64Data || !ALLOWED_IMAGE_MIME_TYPES.has(img.mimeType)) {
        throw new StorageError(
          'VALIDATION',
          'Backup contains an invalid or unsupported product image record.'
        );
      }
    }

    const summary: BackupSummary = {
      exportedAt: payload.exportedAt ?? '',
      sourceUsername: payload.workspace.username,
      schemaVersion: payload.schemaVersion,
      encrypted: Boolean(payload.encrypted),
      counts: {
        categories: data.categories.length,
        products: data.products.length,
        productImages: data.productImages.length,
        sales: data.sales.length,
        saleItems: data.saleItems.length,
        stockMovements: data.stockMovements.length,
        appSettings: data.appSettings.length,
      },
    };

    return { payload: payload as BackupFilePayload, data, summary };
  }

  async restoreBackup(
    workspaceId: string,
    data: BackupDataBundle,
    mode: RestoreMode
  ): Promise<void> {
    try {
      const convertedImages: ProductImageRecord[] = data.productImages.map((img) => {
        const bytes = base64ToBytes(img.base64Data);
        const blob = new Blob([bytes as BlobPart], { type: img.mimeType });
        return {
          id: img.id,
          workspaceId,
          blob,
          mimeType: img.mimeType,
          sizeBytes: blob.size,
          createdAt: img.createdAt,
        };
      });

      const categories = data.categories.map((c) => ({ ...c, workspaceId }));
      const products = data.products.map((p) => ({ ...p, workspaceId }));
      const sales = data.sales.map((s) => ({ ...s, workspaceId }));
      const saleItems = data.saleItems.map((si) => ({ ...si, workspaceId }));
      const stockMovements = data.stockMovements.map((sm) => ({ ...sm, workspaceId }));
      const appSettings = data.appSettings.map((st) => ({ ...st, workspaceId }));

      await this.db.transaction(
        'rw',
        [
          this.db.categories,
          this.db.products,
          this.db.productImages,
          this.db.sales,
          this.db.saleItems,
          this.db.stockMovements,
          this.db.appSettings,
        ],
        async () => {
          if (mode === 'replace') {
            await Promise.all([
              this.db.categories.where('workspaceId').equals(workspaceId).delete(),
              this.db.products.where('workspaceId').equals(workspaceId).delete(),
              this.db.productImages.where('workspaceId').equals(workspaceId).delete(),
              this.db.sales.where('workspaceId').equals(workspaceId).delete(),
              this.db.saleItems.where('workspaceId').equals(workspaceId).delete(),
              this.db.stockMovements.where('workspaceId').equals(workspaceId).delete(),
              this.db.appSettings.where('workspaceId').equals(workspaceId).delete(),
            ]);

            if (categories.length) await this.db.categories.bulkAdd(categories);
            if (convertedImages.length) await this.db.productImages.bulkAdd(convertedImages);
            if (products.length) await this.db.products.bulkAdd(products);
            if (sales.length) await this.db.sales.bulkAdd(sales);
            if (saleItems.length) await this.db.saleItems.bulkAdd(saleItems);
            if (stockMovements.length) await this.db.stockMovements.bulkAdd(stockMovements);
            if (appSettings.length) await this.db.appSettings.bulkAdd(appSettings);
          } else {
            if (categories.length) await this.db.categories.bulkPut(categories);
            if (convertedImages.length) await this.db.productImages.bulkPut(convertedImages);
            if (products.length) await this.db.products.bulkPut(products);
            if (sales.length) await this.db.sales.bulkPut(sales);
            if (saleItems.length) await this.db.saleItems.bulkPut(saleItems);
            if (stockMovements.length) await this.db.stockMovements.bulkPut(stockMovements);
            if (appSettings.length) await this.db.appSettings.bulkPut(appSettings);
          }
        }
      );
    } catch (err) {
      wrapDexieError(err, 'Failed to restore backup. Existing workspace data was preserved.');
    }
  }

  async getStorageUsage(workspaceId: string): Promise<StorageUsageInfo> {
    const [categories, products, productImages, sales, saleItems, stockMovements] =
      await Promise.all([
        this.db.categories.where('workspaceId').equals(workspaceId).count(),
        this.db.products.where('workspaceId').equals(workspaceId).count(),
        this.db.productImages.where('workspaceId').equals(workspaceId).count(),
        this.db.sales.where('workspaceId').equals(workspaceId).count(),
        this.db.saleItems.where('workspaceId').equals(workspaceId).count(),
        this.db.stockMovements.where('workspaceId').equals(workspaceId).count(),
      ]);

    let usedBytes: number | null = null;
    let quotaBytes: number | null = null;
    let percentUsed: number | null = null;
    let supported = false;

    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const estimate = await navigator.storage.estimate();
        supported = true;
        usedBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
        quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
        if (usedBytes !== null && quotaBytes !== null && quotaBytes > 0) {
          percentUsed = Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10);
        }
      } catch {
        supported = false;
      }
    }

    return {
      supported,
      usedBytes,
      quotaBytes,
      percentUsed,
      recordCounts: {
        categories,
        products,
        productImages,
        sales,
        saleItems,
        stockMovements,
      },
    };
  }

  private async clearWorkspaceStores(workspaceId: string): Promise<void> {
    try {
      await this.db.transaction(
        'rw',
        [
          this.db.workspaces,
          this.db.categories,
          this.db.products,
          this.db.productImages,
          this.db.sales,
          this.db.saleItems,
          this.db.stockMovements,
          this.db.appSettings,
        ],
        async () => {
          await Promise.all([
            this.db.categories.where('workspaceId').equals(workspaceId).delete(),
            this.db.products.where('workspaceId').equals(workspaceId).delete(),
            this.db.productImages.where('workspaceId').equals(workspaceId).delete(),
            this.db.sales.where('workspaceId').equals(workspaceId).delete(),
            this.db.saleItems.where('workspaceId').equals(workspaceId).delete(),
            this.db.stockMovements.where('workspaceId').equals(workspaceId).delete(),
            this.db.appSettings.where('workspaceId').equals(workspaceId).delete(),
            this.db.workspaces.delete(workspaceId),
          ]);
        }
      );
    } catch (err) {
      wrapDexieError(err, 'Failed to reset local workspace data.');
    }
  }

  async factoryReset(workspaceId: string, username: string, password: string): Promise<void> {
    const workspace = await this.db.workspaces.get(workspaceId);
    if (!workspace) {
      throw new StorageError('NOT_FOUND', 'Workspace not found.');
    }
    if (workspace.username.toLowerCase() !== username.trim().toLowerCase()) {
      throw new StorageError('AUTH', 'Workspace username does not match.');
    }
    const valid = await verifyPasswordHash(
      password,
      workspace.passwordHash,
      workspace.salt,
      workspace.kdfIterations
    );
    if (!valid) {
      throw new StorageError('AUTH', 'Incorrect workspace password.');
    }

    await this.clearWorkspaceStores(workspaceId);
  }

  async resetLockedWorkspace(workspaceId: string): Promise<void> {
    const workspace = await this.db.workspaces.get(workspaceId);
    if (!workspace) {
      throw new StorageError('NOT_FOUND', 'Workspace not found.');
    }
    await this.clearWorkspaceStores(workspaceId);
  }
}

export const defaultRepository = new IndexedDBRepository();
