import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { parseMajorToMinor, formatMoney } from '../domain/money';
import { IndexedDBRepository, StorageError } from '../repositories/IndexedDBRepository';

const createdRepos: IndexedDBRepository[] = [];

function createTestRepo(): IndexedDBRepository {
  const name = `test_grocery_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const repo = new IndexedDBRepository(name);
  createdRepos.push(repo);
  return repo;
}

afterEach(async () => {
  while (createdRepos.length > 0) {
    const repo = createdRepos.pop()!;
    const db = repo.getDatabaseInstance();
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  }
});

describe('Money arithmetic', () => {
  it('converts major amounts to exact integer minor units and formats cleanly', () => {
    expect(parseMajorToMinor('200')).toBe(20000);
    expect(parseMajorToMinor('19.99')).toBe(1999);
    expect(formatMoney(1250000, 'Rs.')).toBe('Rs. 12,500');
    expect(formatMoney(1999, 'Rs.')).toBe('Rs. 19.99');
  });
});

describe('IndexedDBRepository', () => {
  it('enforces strong workspace credentials, hashes passwords, and persists across reopen', async () => {
    const repo = createTestRepo();
    await repo.initialize();

    await expect(repo.createWorkspace('admin', 'StrongPass#1')).rejects.toThrow(StorageError);
    await expect(repo.createWorkspace('ahmad_store', 'password123')).rejects.toThrow(StorageError);

    const ws = await repo.createWorkspace('ahmad_store', 'FreshMart#2026');
    expect(ws.passwordHash).not.toBe('FreshMart#2026');
    expect(ws.salt.length).toBeGreaterThan(10);

    await expect(repo.unlockWorkspace('ahmad_store', 'WrongPass#1')).rejects.toThrow(StorageError);

    // Reopen database with a new repository instance (simulating page reload)
    const dbName = repo.getDatabaseInstance().name;
    repo.getDatabaseInstance().close();
    const reopenedRepo = new IndexedDBRepository(dbName);
    createdRepos.push(reopenedRepo);
    await reopenedRepo.initialize();
    const unlocked = await reopenedRepo.unlockWorkspace('ahmad_store', 'FreshMart#2026');
    expect(unlocked.id).toBe(ws.id);
  });

  it('performs atomic checkout and rolls back cleanly on overselling', async () => {
    const repo = createTestRepo();
    await repo.initialize();
    const ws = await repo.createWorkspace('mart_owner', 'GreenBasket#99');
    const cat = await repo.createCategory(ws.id, 'Food');

    const rice = await repo.createProduct(ws.id, {
      name: 'Basmati Rice',
      categoryId: cat.id,
      costPriceMinor: 15000,
      sellingPriceMinor: 20000,
      stockQuantity: 10,
      unit: 'KG',
      lowStockThreshold: 3,
      isActive: true,
    });

    const milk = await repo.createProduct(ws.id, {
      name: 'Fresh Milk',
      categoryId: cat.id,
      costPriceMinor: 11000,
      sellingPriceMinor: 15000,
      stockQuantity: 2,
      unit: 'Litre',
      lowStockThreshold: 2,
      isActive: true,
    });

    // Oversell milk (request 5 when stock is 2): entire transaction including rice must abort
    await expect(
      repo.checkoutAtomic(ws.id, {
        items: [
          { productId: rice.id, quantity: 3 },
          { productId: milk.id, quantity: 5 },
        ],
      })
    ).rejects.toThrow(/Insufficient stock/);

    const riceAfterFail = await repo.getProduct(ws.id, rice.id);
    expect(riceAfterFail?.stockQuantity).toBe(10);
    expect(await repo.listSales(ws.id)).toHaveLength(0);

    // Valid checkout
    const result = await repo.checkoutAtomic(ws.id, {
      items: [
        { productId: rice.id, quantity: 2 },
        { productId: milk.id, quantity: 1 },
      ],
      discountAmountMinor: 5000, // Rs. 50 discount
    });

    expect(result.sale.subtotalMinor).toBe(55000);
    expect(result.sale.totalAmountMinor).toBe(50000);
    expect(result.sale.totalCostMinor).toBe(41000);
    expect(result.sale.grossProfitMinor).toBe(9000);

    const riceAfterSale = await repo.getProduct(ws.id, rice.id);
    const milkAfterSale = await repo.getProduct(ws.id, milk.id);
    expect(riceAfterSale?.stockQuantity).toBe(8);
    expect(milkAfterSale?.stockQuantity).toBe(1);

    const movements = await repo.listStockMovements(ws.id);
    expect(movements.filter((m) => m.movementType === 'sale')).toHaveLength(2);
  });

  it('exports and restores full JSON backup with image Blobs and optional encryption', async () => {
    const repo = createTestRepo();
    await repo.initialize();
    const ws = await repo.createWorkspace('backup_tester', 'VaultKey#2026');
    const cat = await repo.createCategory(ws.id, 'Drinks');

    const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const imageFile = new Blob([imgBytes], { type: 'image/png' });

    const juice = await repo.createProduct(
      ws.id,
      {
        name: 'Orange Juice',
        categoryId: cat.id,
        costPriceMinor: 8000,
        sellingPriceMinor: 12000,
        stockQuantity: 15,
        unit: 'Litre',
        lowStockThreshold: 4,
        isActive: true,
      },
      imageFile
    );

    const encryptedBackup = await repo.exportBackup(ws.id, 'BackupSecret#42');
    const serialized = JSON.stringify(encryptedBackup);
    expect(serialized).not.toContain('passwordHash');
    expect(encryptedBackup.encrypted).toBe(true);

    // Wrong passphrase rejected before touching data
    await expect(repo.validateAndParseBackup(serialized, 'WrongSecret')).rejects.toThrow(
      StorageError
    );

    // Tampered checksum rejected
    const tampered = JSON.parse(serialized);
    tampered.integritySha256 = '0'.repeat(64);
    await expect(
      repo.validateAndParseBackup(JSON.stringify(tampered), 'BackupSecret#42')
    ).rejects.toThrow(/integrity/i);

    // Valid parse and restore into a fresh workspace
    const targetRepo = createTestRepo();
    await targetRepo.initialize();
    const targetWs = await targetRepo.createWorkspace('target_device', 'TargetPass#2026');

    const parsed = await targetRepo.validateAndParseBackup(serialized, 'BackupSecret#42');
    expect(parsed.summary.counts.products).toBe(1);
    expect(parsed.summary.counts.productImages).toBe(1);

    await targetRepo.restoreBackup(targetWs.id, parsed.data, 'replace');

    const restoredProducts = await targetRepo.listProducts(targetWs.id);
    expect(restoredProducts).toHaveLength(1);
    expect(restoredProducts[0].name).toBe('Orange Juice');
    expect(restoredProducts[0].imageId).toBe(juice.imageId);

    const restoredImage = await targetRepo.getProductImage(
      targetWs.id,
      restoredProducts[0].imageId!
    );
    expect(restoredImage?.mimeType).toBe('image/png');
    expect(restoredImage?.sizeBytes).toBe(imgBytes.length);
  });

  it('safely upgrades v1 schema records to v2 without losing data', async () => {
    const dbName = `test_migration_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // Seed v1 database directly
    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      workspaces: 'id, username',
      categories: 'id, workspaceId, [workspaceId+name]',
      products: 'id, workspaceId, categoryId, [workspaceId+categoryId], [workspaceId+name]',
      productImages: 'id, workspaceId',
      sales: 'id, workspaceId, receiptNumber, [workspaceId+createdAt]',
      saleItems: 'id, workspaceId, saleId, productId, [workspaceId+saleId]',
      stockMovements: 'id, workspaceId, productId, [workspaceId+productId], [workspaceId+createdAt]',
      appSettings: 'id, workspaceId, [workspaceId+key]',
    });
    await legacyDb.open();
    await legacyDb.table('products').add({
      id: 'legacy-p1',
      workspaceId: 'ws-1',
      name: 'Legacy Sugar',
      categoryId: 'cat-1',
      costPriceMinor: 14000,
      sellingPriceMinor: 18000,
      stockQuantity: 40,
      unit: 'KG',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    legacyDb.close();

    // Open with v2 GroceryStoreDB via IndexedDBRepository
    const repo = new IndexedDBRepository(dbName);
    createdRepos.push(repo);
    await repo.initialize();
    const migrated = await repo.getProduct('ws-1', 'legacy-p1');
    expect(migrated).not.toBeNull();
    expect(migrated?.name).toBe('Legacy Sugar');
    expect(migrated?.isActive).toBe(true);
    expect(migrated?.lowStockThreshold).toBe(5);
  });

  it('requires valid credentials for factory reset and wipes all workspace records', async () => {
    const repo = createTestRepo();
    await repo.initialize();
    const ws = await repo.createWorkspace('wipe_owner', 'WipePass#2026');
    const cat = await repo.createCategory(ws.id, 'Snacks');
    await repo.createProduct(ws.id, {
      name: 'Biscuit',
      categoryId: cat.id,
      costPriceMinor: 5000,
      sellingPriceMinor: 8000,
      stockQuantity: 60,
      unit: 'Packet',
      lowStockThreshold: 5,
      isActive: true,
    });

    await expect(repo.factoryReset(ws.id, 'wipe_owner', 'WrongPass#1')).rejects.toThrow(
      StorageError
    );

    await repo.factoryReset(ws.id, 'wipe_owner', 'WipePass#2026');
    expect(await repo.getActiveWorkspace()).toBeNull();
    expect(await repo.listProducts(ws.id)).toHaveLength(0);
    expect(await repo.listCategories(ws.id)).toHaveLength(0);
  });

  it('resets a locked workspace via resetLockedWorkspace, wiping products, sales, images, and records', async () => {
    const repo = createTestRepo();
    await repo.initialize();
    const ws = await repo.createWorkspace('forgot_owner', 'OldSecret#2026');
    const cat = await repo.createCategory(ws.id, 'Food');
    const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const prod = await repo.createProduct(
      ws.id,
      {
        name: 'Sugar',
        categoryId: cat.id,
        costPriceMinor: 14000,
        sellingPriceMinor: 18000,
        stockQuantity: 20,
        unit: 'KG',
        lowStockThreshold: 5,
        isActive: true,
      },
      new Blob([imgBytes], { type: 'image/png' })
    );

    await repo.checkoutAtomic(ws.id, { items: [{ productId: prod.id, quantity: 2 }] });

    await repo.resetLockedWorkspace(ws.id);

    expect(await repo.getActiveWorkspace()).toBeNull();
    expect(await repo.listCategories(ws.id)).toHaveLength(0);
    expect(await repo.listProducts(ws.id)).toHaveLength(0);
    expect(await repo.listSales(ws.id)).toHaveLength(0);
    expect(await repo.listSaleItems(ws.id)).toHaveLength(0);
    expect(await repo.listStockMovements(ws.id)).toHaveLength(0);
    expect(await repo.getProductImage(ws.id, prod.imageId!)).toBeNull();

    // Can create a completely new workspace with new credentials afterwards
    const newWs = await repo.createWorkspace('brand_new_owner', 'NewSecret#2026');
    expect(newWs.username).toBe('brand_new_owner');
  });
});
