export type ProductUnit = 'KG' | 'Litre' | 'Packet' | 'Piece' | 'Box' | 'Dozen' | 'Gram' | 'ML';

export type MovementType = 'initial' | 'restock' | 'sale' | 'adjustment' | 'restore';

export interface WorkspaceRecord {
  id: string;
  username: string;
  passwordHash: string;
  salt: string;
  kdfIterations: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  workspaceId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  workspaceId: string;
  name: string;
  categoryId: string;
  sku?: string;
  description?: string;
  /** Cost price in integer minor units (e.g., 100 minor units = 1 major currency unit). */
  costPriceMinor: number;
  /** Selling price in integer minor units. */
  sellingPriceMinor: number;
  stockQuantity: number;
  unit: ProductUnit;
  lowStockThreshold: number;
  imageId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductImageRecord {
  id: string;
  workspaceId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SaleRecord {
  id: string;
  workspaceId: string;
  receiptNumber: string;
  subtotalMinor: number;
  discountAmountMinor: number;
  totalAmountMinor: number;
  totalCostMinor: number;
  grossProfitMinor: number;
  note?: string;
  createdAt: string;
}

export interface SaleItemRecord {
  id: string;
  workspaceId: string;
  saleId: string;
  productId: string;
  productNameSnapshot: string;
  quantity: number;
  unitPriceMinor: number;
  unitCostSnapshotMinor: number;
  lineTotalMinor: number;
  lineCostMinor: number;
  lineProfitMinor: number;
}

export interface StockMovementRecord {
  id: string;
  workspaceId: string;
  productId: string;
  movementType: MovementType;
  quantityChange: number;
  referenceType?: 'sale' | 'manual' | 'backup';
  referenceId?: string;
  note?: string;
  createdAt: string;
}

export interface AppSettingRecord {
  id: string;
  workspaceId: string;
  key: string;
  value: string | number | boolean;
  updatedAt: string;
}

export interface CheckoutItemInput {
  productId: string;
  quantity: number;
}

export interface CheckoutInput {
  items: CheckoutItemInput[];
  discountAmountMinor?: number;
  note?: string;
}

export interface CheckoutResult {
  sale: SaleRecord;
  items: SaleItemRecord[];
  movements: StockMovementRecord[];
}

export interface SerializedProductImage {
  id: string;
  workspaceId: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  createdAt: string;
}

export interface BackupDataBundle {
  categories: CategoryRecord[];
  products: ProductRecord[];
  productImages: SerializedProductImage[];
  sales: SaleRecord[];
  saleItems: SaleItemRecord[];
  stockMovements: StockMovementRecord[];
  appSettings: AppSettingRecord[];
}

export interface BackupFilePayload {
  format: 'grocery-store-manager-backup';
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  workspace: {
    id: string;
    username: string;
    createdAt: string;
  };
  encrypted: boolean;
  integritySha256: string;
  data?: BackupDataBundle;
  encryptedPayload?: {
    algorithm: 'AES-GCM';
    kdf: 'PBKDF2-SHA256';
    iterations: number;
    salt: string;
    iv: string;
    ciphertext: string;
  };
}

export interface BackupSummary {
  exportedAt: string;
  sourceUsername: string;
  schemaVersion: number;
  encrypted: boolean;
  counts: {
    categories: number;
    products: number;
    productImages: number;
    sales: number;
    saleItems: number;
    stockMovements: number;
    appSettings: number;
  };
}

export type RestoreMode = 'replace' | 'merge';

export interface StorageUsageInfo {
  supported: boolean;
  usedBytes: number | null;
  quotaBytes: number | null;
  percentUsed: number | null;
  recordCounts: {
    categories: number;
    products: number;
    productImages: number;
    sales: number;
    saleItems: number;
    stockMovements: number;
  };
}

export interface WorkspaceSettings {
  currencySymbol: string;
  storeName: string;
  autoLockMinutes: number;
  theme: 'light' | 'dark';
}
