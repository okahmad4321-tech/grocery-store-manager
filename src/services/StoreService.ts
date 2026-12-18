import type {
  AppSettingRecord,
  BackupDataBundle,
  BackupFilePayload,
  BackupSummary,
  CategoryRecord,
  CheckoutInput,
  CheckoutResult,
  ProductRecord,
  RestoreMode,
  SaleItemRecord,
  SaleRecord,
  StockMovementRecord,
  StorageUsageInfo,
  WorkspaceRecord,
  WorkspaceSettings,
} from '../domain/types';
import type { StorageRepository } from '../repositories/StorageRepository';
import { parseReceiptSettings, type ReceiptSettings } from '../domain/receipt';

export interface WorkspaceSnapshot {
  categories: CategoryRecord[];
  products: ProductRecord[];
  sales: SaleRecord[];
  saleItems: SaleItemRecord[];
  stockMovements: StockMovementRecord[];
  settings: WorkspaceSettings;
  receiptSettings: ReceiptSettings;
}

export function parseWorkspaceSettings(records: AppSettingRecord[]): WorkspaceSettings {
  const map = new Map(records.map((r) => [r.key, r.value]));
  return {
    currencySymbol: typeof map.get('currencySymbol') === 'string' ? String(map.get('currencySymbol')) : 'Rs.',
    storeName: typeof map.get('storeName') === 'string' ? String(map.get('storeName')) : 'Grocery Store',
    autoLockMinutes:
      typeof map.get('autoLockMinutes') === 'number' ? Number(map.get('autoLockMinutes')) : 15,
    theme: map.get('theme') === 'dark' ? 'dark' : 'light',
  };
}

export class StoreService {
  private readonly repo: StorageRepository;

  constructor(repo: StorageRepository) {
    this.repo = repo;
  }

  initialize(): Promise<void> {
    return this.repo.initialize();
  }

  getActiveWorkspace(): Promise<WorkspaceRecord | null> {
    return this.repo.getActiveWorkspace();
  }

  createWorkspace(username: string, password: string): Promise<WorkspaceRecord> {
    return this.repo.createWorkspace(username, password);
  }

  unlockWorkspace(username: string, password: string): Promise<WorkspaceRecord> {
    return this.repo.unlockWorkspace(username, password);
  }

  async loadWorkspaceSnapshot(workspaceId: string): Promise<WorkspaceSnapshot> {
    const [categories, products, sales, saleItems, stockMovements, settingRecords] =
      await Promise.all([
        this.repo.listCategories(workspaceId),
        this.repo.listProducts(workspaceId),
        this.repo.listSales(workspaceId),
        this.repo.listSaleItems(workspaceId),
        this.repo.listStockMovements(workspaceId),
        this.repo.listSettings(workspaceId),
      ]);

    const settings = parseWorkspaceSettings(settingRecords);
    return {
      categories,
      products,
      sales,
      saleItems,
      stockMovements,
      settings,
      receiptSettings: parseReceiptSettings(settingRecords, settings.storeName),
    };
  }

  createCategory(workspaceId: string, name: string): Promise<CategoryRecord> {
    return this.repo.createCategory(workspaceId, name);
  }

  updateCategory(workspaceId: string, id: string, name: string): Promise<CategoryRecord> {
    return this.repo.updateCategory(workspaceId, id, name);
  }

  deleteCategory(workspaceId: string, id: string): Promise<void> {
    return this.repo.deleteCategory(workspaceId, id);
  }

  createProduct(
    workspaceId: string,
    input: Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>,
    imageFile?: Blob | null
  ): Promise<ProductRecord> {
    return this.repo.createProduct(workspaceId, input, imageFile);
  }

  updateProduct(
    workspaceId: string,
    id: string,
    updates: Partial<Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>,
    imageUpdate?: { mode: 'keep' } | { mode: 'remove' } | { mode: 'replace'; file: Blob }
  ): Promise<ProductRecord> {
    return this.repo.updateProduct(workspaceId, id, updates, imageUpdate);
  }

  deleteProduct(workspaceId: string, id: string): Promise<void> {
    return this.repo.deleteProduct(workspaceId, id);
  }

  getProductImage(workspaceId: string, imageId: string) {
    return this.repo.getProductImage(workspaceId, imageId);
  }

  checkout(workspaceId: string, input: CheckoutInput): Promise<CheckoutResult> {
    return this.repo.checkoutAtomic(workspaceId, input);
  }

  setSetting(workspaceId: string, key: string, value: string | number | boolean) {
    return this.repo.setSetting(workspaceId, key, value);
  }

  exportBackup(workspaceId: string, encryptionPassphrase?: string): Promise<BackupFilePayload> {
    return this.repo.exportBackup(workspaceId, encryptionPassphrase);
  }

  validateAndParseBackup(
    rawJson: string,
    decryptionPassphrase?: string
  ): Promise<{ payload: BackupFilePayload; data: BackupDataBundle; summary: BackupSummary }> {
    return this.repo.validateAndParseBackup(rawJson, decryptionPassphrase);
  }

  restoreBackup(workspaceId: string, data: BackupDataBundle, mode: RestoreMode): Promise<void> {
    return this.repo.restoreBackup(workspaceId, data, mode);
  }

  getStorageUsage(workspaceId: string): Promise<StorageUsageInfo> {
    return this.repo.getStorageUsage(workspaceId);
  }

  factoryReset(workspaceId: string, username: string, password: string): Promise<void> {
    return this.repo.factoryReset(workspaceId, username, password);
  }

  resetLockedWorkspace(workspaceId: string): Promise<void> {
    return this.repo.resetLockedWorkspace(workspaceId);
  }
}
