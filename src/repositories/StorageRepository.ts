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
  StockMovementRecord,
  StorageUsageInfo,
  WorkspaceRecord,
} from '../domain/types';

/**
 * Local-first storage repository boundary.
 * All UI and domain services read and write through this interface so persistence
 * remains decoupled from UI components.
 */
export interface StorageRepository {
  initialize(): Promise<void>;

  // Workspace identity & auth gate (local browser profile only)
  getActiveWorkspace(): Promise<WorkspaceRecord | null>;
  createWorkspace(username: string, password: string): Promise<WorkspaceRecord>;
  unlockWorkspace(username: string, password: string): Promise<WorkspaceRecord>;

  // Categories
  listCategories(workspaceId: string): Promise<CategoryRecord[]>;
  getCategory(workspaceId: string, id: string): Promise<CategoryRecord | null>;
  createCategory(workspaceId: string, name: string): Promise<CategoryRecord>;
  updateCategory(workspaceId: string, id: string, name: string): Promise<CategoryRecord>;
  deleteCategory(workspaceId: string, id: string): Promise<void>;

  // Products
  listProducts(workspaceId: string): Promise<ProductRecord[]>;
  getProduct(workspaceId: string, id: string): Promise<ProductRecord | null>;
  createProduct(
    workspaceId: string,
    input: Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>,
    imageFile?: Blob | null
  ): Promise<ProductRecord>;
  updateProduct(
    workspaceId: string,
    id: string,
    updates: Partial<Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>,
    imageUpdate?: { mode: 'keep' } | { mode: 'remove' } | { mode: 'replace'; file: Blob }
  ): Promise<ProductRecord>;
  deleteProduct(workspaceId: string, id: string): Promise<void>;

  // Product Images (binary Blob records)
  getProductImage(workspaceId: string, imageId: string): Promise<ProductImageRecord | null>;

  // Sales & Atomic Checkout
  listSales(workspaceId: string): Promise<SaleRecord[]>;
  listSaleItems(workspaceId: string, saleId?: string): Promise<SaleItemRecord[]>;
  listStockMovements(workspaceId: string, productId?: string): Promise<StockMovementRecord[]>;
  checkoutAtomic(workspaceId: string, input: CheckoutInput): Promise<CheckoutResult>;

  // Settings
  listSettings(workspaceId: string): Promise<AppSettingRecord[]>;
  setSetting(
    workspaceId: string,
    key: string,
    value: string | number | boolean
  ): Promise<AppSettingRecord>;

  // Transactions, Backup & Restore, Quota, Factory Reset
  runTransaction<T>(fn: () => Promise<T>): Promise<T>;
  exportBackup(workspaceId: string, encryptionPassphrase?: string): Promise<BackupFilePayload>;
  validateAndParseBackup(
    rawJson: string,
    decryptionPassphrase?: string
  ): Promise<{ payload: BackupFilePayload; data: BackupDataBundle; summary: BackupSummary }>;
  restoreBackup(
    workspaceId: string,
    data: BackupDataBundle,
    mode: RestoreMode
  ): Promise<void>;
  getStorageUsage(workspaceId: string): Promise<StorageUsageInfo>;
  factoryReset(workspaceId: string, username: string, password: string): Promise<void>;
  resetLockedWorkspace(workspaceId: string): Promise<void>;
}

/**
 * EXTENSION POINT ONLY — NOT ACTIVE IN THIS RELEASE.
 *
 * A future phase may implement this adapter only after separate approval covering:
 * backend/API provider, workspace ownership, encryption, authorization, conflict
 * resolution, offline retry queues, and migration strategy.
 *
 * Do NOT instantiate, call external APIs, or claim cloud sync in the current release.
 */
export type SyncDirection = 'push' | 'pull' | 'two-way';

export type ConflictStrategy = 'server-wins' | 'local-wins' | 'manual-review';

export interface CloudSyncStatus {
  enabled: false;
  lastSyncedAt: null;
  pendingMutations: 0;
}

export interface CloudSyncAdapter {
  readonly adapterName: string;
  getStatus(): CloudSyncStatus;
  authenticate(credentials: unknown): Promise<never>;
  syncWorkspace(
    workspaceId: string,
    direction: SyncDirection,
    conflictStrategy: ConflictStrategy
  ): Promise<never>;
}
