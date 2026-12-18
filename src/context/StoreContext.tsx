import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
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
import { defaultRepository } from '../repositories/IndexedDBRepository';
import type { StorageRepository } from '../repositories/StorageRepository';
import { StoreService } from '../services/StoreService';
import {
  DEFAULT_RECEIPT_SETTINGS,
  normalizeReceiptSettings,
  serializeReceiptSettings,
  type ReceiptSettings,
} from '../domain/receipt';

export type AppGateState = 'initializing' | 'error' | 'setup' | 'locked' | 'unlocked';

interface StoreContextValue {
  gateState: AppGateState;
  initError: string | null;
  existingWorkspaceMeta: WorkspaceRecord | null;
  workspace: WorkspaceRecord | null;
  categories: CategoryRecord[];
  products: ProductRecord[];
  sales: SaleRecord[];
  saleItems: SaleItemRecord[];
  stockMovements: StockMovementRecord[];
  settings: WorkspaceSettings;
  receiptSettings: ReceiptSettings;
  globalSearch: string;
  setGlobalSearch: (value: string) => void;
  imageUrls: Record<string, string>;
  loadProductImageUrl: (imageId?: string) => Promise<string | null>;

  // Auth & lifecycle
  createWorkspace: (username: string, password: string) => Promise<void>;
  unlockWorkspace: (username: string, password: string) => Promise<void>;
  lockWorkspace: () => void;
  refreshData: () => Promise<void>;

  // Domain actions
  createCategory: (name: string) => Promise<CategoryRecord>;
  updateCategory: (id: string, name: string) => Promise<CategoryRecord>;
  deleteCategory: (id: string) => Promise<void>;

  createProduct: (
    input: Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>,
    imageFile?: Blob | null
  ) => Promise<ProductRecord>;
  updateProduct: (
    id: string,
    updates: Partial<Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>,
    imageUpdate?: { mode: 'keep' } | { mode: 'remove' } | { mode: 'replace'; file: Blob }
  ) => Promise<ProductRecord>;
  deleteProduct: (id: string) => Promise<void>;

  checkout: (input: CheckoutInput) => Promise<CheckoutResult>;
  updateSetting: (key: keyof WorkspaceSettings, value: string | number | boolean) => Promise<void>;
  updateReceiptSettings: (next: ReceiptSettings) => Promise<void>;
  toggleTheme: () => Promise<void>;

  // Backup, restore, quota, reset
  exportBackup: (passphrase?: string) => Promise<BackupFilePayload>;
  validateAndParseBackup: (
    rawJson: string,
    passphrase?: string
  ) => Promise<{ payload: BackupFilePayload; data: BackupDataBundle; summary: BackupSummary }>;
  restoreBackup: (data: BackupDataBundle, mode: RestoreMode) => Promise<void>;
  getStorageUsage: () => Promise<StorageUsageInfo>;
  factoryReset: (username: string, password: string) => Promise<void>;
  resetLockedWorkspace: () => Promise<void>;
}

const DEFAULT_SETTINGS: WorkspaceSettings = {
  currencySymbol: 'Rs.',
  storeName: 'Grocery Store',
  autoLockMinutes: 15,
  theme: 'light',
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  children,
  repository = defaultRepository,
}: {
  children: React.ReactNode;
  repository?: StorageRepository;
}) {
  const service = useMemo(() => new StoreService(repository), [repository]);

  const [gateState, setGateState] = useState<AppGateState>('initializing');
  const [initError, setInitError] = useState<string | null>(null);
  const [existingWorkspaceMeta, setExistingWorkspaceMeta] = useState<WorkspaceRecord | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceRecord | null>(null);

  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItemRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [receiptSettings, setReceiptSettings] = useState<ReceiptSettings>(DEFAULT_RECEIPT_SETTINGS);
  const [globalSearch, setGlobalSearch] = useState('');
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});

  const imageUrlCacheRef = useRef<Map<string, string>>(new Map());

  const clearImageCache = useCallback(() => {
    for (const url of imageUrlCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    imageUrlCacheRef.current.clear();
    setImageUrls({});
  }, []);

  useEffect(() => {
    return () => {
      for (const url of imageUrlCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      imageUrlCacheRef.current.clear();
    };
  }, []);

  // Apply theme to document root
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const loadSnapshotForWorkspace = useCallback(
    async (ws: WorkspaceRecord) => {
      const snapshot = await service.loadWorkspaceSnapshot(ws.id);
      setCategories(snapshot.categories);
      setProducts(snapshot.products);
      setSales(snapshot.sales);
      setSaleItems(snapshot.saleItems);
      setStockMovements(snapshot.stockMovements);
      setSettings(snapshot.settings);
      setReceiptSettings(snapshot.receiptSettings);

      // Preload product image object URLs for smooth table & POS rendering
      const activeImageIds = new Set(
        snapshot.products.map((p) => p.imageId).filter((id): id is string => Boolean(id))
      );

      // Revoke stale URLs
      for (const [imgId, url] of imageUrlCacheRef.current.entries()) {
        if (!activeImageIds.has(imgId)) {
          URL.revokeObjectURL(url);
          imageUrlCacheRef.current.delete(imgId);
        }
      }

      const nextUrls: Record<string, string> = {};
      await Promise.all(
        Array.from(activeImageIds).map(async (imgId) => {
          const cached = imageUrlCacheRef.current.get(imgId);
          if (cached) {
            nextUrls[imgId] = cached;
            return;
          }
          const imgRecord = await service.getProductImage(ws.id, imgId);
          if (imgRecord) {
            const url = URL.createObjectURL(imgRecord.blob);
            imageUrlCacheRef.current.set(imgId, url);
            nextUrls[imgId] = url;
          }
        })
      );
      setImageUrls(nextUrls);
    },
    [service]
  );

  // Initialize IndexedDB and check whether workspace exists
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await service.initialize();
        const existing = await service.getActiveWorkspace();
        if (!active) return;
        setExistingWorkspaceMeta(existing);
        setGateState(existing ? 'locked' : 'setup');
      } catch (err) {
        if (!active) return;
        setInitError(err instanceof Error ? err.message : 'Unable to initialize local database.');
        setGateState('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [service]);

  const lockWorkspace = useCallback(() => {
    setWorkspace(null);
    setCategories([]);
    setProducts([]);
    setSales([]);
    setSaleItems([]);
    setStockMovements([]);
    setGlobalSearch('');
    clearImageCache();
    setGateState(existingWorkspaceMeta ? 'locked' : 'setup');
  }, [clearImageCache, existingWorkspaceMeta]);

  // Inactivity auto-lock timer
  useEffect(() => {
    if (gateState !== 'unlocked' || !settings.autoLockMinutes || settings.autoLockMinutes <= 0) {
      return;
    }
    const timeoutMs = settings.autoLockMinutes * 60 * 1000;
    let timerId = window.setTimeout(lockWorkspace, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(lockWorkspace, timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(timerId);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [gateState, lockWorkspace, settings.autoLockMinutes]);

  const createWorkspace = useCallback(
    async (username: string, password: string) => {
      const ws = await service.createWorkspace(username, password);
      setExistingWorkspaceMeta(ws);
      setWorkspace(ws);
      await loadSnapshotForWorkspace(ws);
      setGateState('unlocked');
    },
    [loadSnapshotForWorkspace, service]
  );

  const unlockWorkspace = useCallback(
    async (username: string, password: string) => {
      const ws = await service.unlockWorkspace(username, password);
      setExistingWorkspaceMeta(ws);
      setWorkspace(ws);
      await loadSnapshotForWorkspace(ws);
      setGateState('unlocked');
    },
    [loadSnapshotForWorkspace, service]
  );

  const refreshData = useCallback(async () => {
    if (!workspace) return;
    await loadSnapshotForWorkspace(workspace);
  }, [loadSnapshotForWorkspace, workspace]);

  const loadProductImageUrl = useCallback(
    async (imageId?: string): Promise<string | null> => {
      if (!workspace || !imageId) return null;
      const cached = imageUrlCacheRef.current.get(imageId);
      if (cached) return cached;
      const record = await service.getProductImage(workspace.id, imageId);
      if (!record) return null;
      const url = URL.createObjectURL(record.blob);
      imageUrlCacheRef.current.set(imageId, url);
      setImageUrls((prev) => ({ ...prev, [imageId]: url }));
      return url;
    },
    [service, workspace]
  );

  const requireWorkspace = () => {
    if (!workspace) throw new Error('Workspace is locked.');
    return workspace;
  };

  const createCategory = async (name: string) => {
    const ws = requireWorkspace();
    const created = await service.createCategory(ws.id, name);
    await loadSnapshotForWorkspace(ws);
    return created;
  };

  const updateCategory = async (id: string, name: string) => {
    const ws = requireWorkspace();
    const updated = await service.updateCategory(ws.id, id, name);
    await loadSnapshotForWorkspace(ws);
    return updated;
  };

  const deleteCategory = async (id: string) => {
    const ws = requireWorkspace();
    await service.deleteCategory(ws.id, id);
    await loadSnapshotForWorkspace(ws);
  };

  const createProduct = async (
    input: Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>,
    imageFile?: Blob | null
  ) => {
    const ws = requireWorkspace();
    const created = await service.createProduct(ws.id, input, imageFile);
    await loadSnapshotForWorkspace(ws);
    return created;
  };

  const updateProduct = async (
    id: string,
    updates: Partial<Omit<ProductRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>,
    imageUpdate?: { mode: 'keep' } | { mode: 'remove' } | { mode: 'replace'; file: Blob }
  ) => {
    const ws = requireWorkspace();
    const updated = await service.updateProduct(ws.id, id, updates, imageUpdate);
    await loadSnapshotForWorkspace(ws);
    return updated;
  };

  const deleteProduct = async (id: string) => {
    const ws = requireWorkspace();
    await service.deleteProduct(ws.id, id);
    await loadSnapshotForWorkspace(ws);
  };

  const checkout = async (input: CheckoutInput) => {
    const ws = requireWorkspace();
    const result = await service.checkout(ws.id, input);
    await loadSnapshotForWorkspace(ws);
    return result;
  };

  const updateSetting = async (key: keyof WorkspaceSettings, value: string | number | boolean) => {
    const ws = requireWorkspace();
    await service.setSetting(ws.id, key, value);
    await loadSnapshotForWorkspace(ws);
  };

  const updateReceiptSettings = async (next: ReceiptSettings) => {
    const ws = requireWorkspace();
    const normalized = normalizeReceiptSettings(next);
    await service.setSetting(ws.id, 'receiptSettings', serializeReceiptSettings(normalized));
    if (normalized.storeName.trim() && normalized.storeName.trim() !== settings.storeName) {
      await service.setSetting(ws.id, 'storeName', normalized.storeName.trim());
    }
    await loadSnapshotForWorkspace(ws);
  };

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    if (!workspace) {
      setSettings((prev) => ({ ...prev, theme: nextTheme }));
      return;
    }
    await updateSetting('theme', nextTheme);
  };

  const exportBackup = async (passphrase?: string) => {
    const ws = requireWorkspace();
    return service.exportBackup(ws.id, passphrase);
  };

  const validateAndParseBackup = async (rawJson: string, passphrase?: string) => {
    return service.validateAndParseBackup(rawJson, passphrase);
  };

  const restoreBackup = async (data: BackupDataBundle, mode: RestoreMode) => {
    const ws = requireWorkspace();
    await service.restoreBackup(ws.id, data, mode);
    clearImageCache();
    await loadSnapshotForWorkspace(ws);
  };

  const getStorageUsage = async () => {
    const ws = requireWorkspace();
    return service.getStorageUsage(ws.id);
  };

  const resetLocalStateToSetup = useCallback(() => {
    clearImageCache();
    setWorkspace(null);
    setExistingWorkspaceMeta(null);
    setCategories([]);
    setProducts([]);
    setSales([]);
    setSaleItems([]);
    setStockMovements([]);
    setSettings(DEFAULT_SETTINGS);
    setReceiptSettings(DEFAULT_RECEIPT_SETTINGS);
    setGateState('setup');
  }, [clearImageCache]);

  const factoryReset = async (username: string, password: string) => {
    const ws = requireWorkspace();
    await service.factoryReset(ws.id, username, password);
    resetLocalStateToSetup();
  };

  const resetLockedWorkspace = async () => {
    const target = workspace ?? existingWorkspaceMeta;
    if (!target) {
      throw new Error('No local workspace found to reset.');
    }
    await service.resetLockedWorkspace(target.id);
    resetLocalStateToSetup();
  };

  return (
    <StoreContext.Provider
      value={{
        gateState,
        initError,
        existingWorkspaceMeta,
        workspace,
        categories,
        products,
        sales,
        saleItems,
        stockMovements,
        settings,
        receiptSettings,
        globalSearch,
        setGlobalSearch,
        imageUrls,
        loadProductImageUrl,
        createWorkspace,
        unlockWorkspace,
        lockWorkspace,
        refreshData,
        createCategory,
        updateCategory,
        deleteCategory,
        createProduct,
        updateProduct,
        deleteProduct,
        checkout,
        updateSetting,
        updateReceiptSettings,
        toggleTheme,
        exportBackup,
        validateAndParseBackup,
        restoreBackup,
        getStorageUsage,
        factoryReset,
        resetLockedWorkspace,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside a StoreProvider.');
  }
  return ctx;
}
