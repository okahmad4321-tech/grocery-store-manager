# Grocery Store Manager (Local-First)

A React + Vite + TypeScript grocery store management web application designed for online hosting (e.g., Vercel) with local-first **IndexedDB** persistence in the user's browser.

## Key Features

- **Local Workspace Gate**: First-run setup and returning unlock using Web Crypto `PBKDF2-SHA256` password hashing (no external auth server or cloud account required).
- **IndexedDB Persistence**: Uses Dexie with schema versioning/migrations, workspace scoping, integer minor-unit currency math, and binary `Blob` storage for product images.
- **Dashboard**: Real-time KPIs (`Total Products`, `Total Sales`, `Total Profit`, `Low Stock`), `Sales Overview` spline/area chart, and `Stock Overview` donut chart.
- **Inventory Management**: Category filters, search, stock status filtering, and product add/edit with photo upload or camera capture.
- **Sales Management (POS)**: Quantity controls with oversell prevention, optional discounts/notes, and atomic IndexedDB checkout transactions updating sales, sale items, stock counts, and stock movements.
- **Analytics & Reports**: Top-selling products, category valuation, stock movement log, sales receipt ledger, CSV export, and printable reports.
- **JSON Backup, Restore & Factory Reset**: Complete versioned JSON export/import (including product image Blobs, SHA-256 integrity verification, and optional `AES-GCM` backup encryption) plus password-verified Factory Reset.

## Local Development

```bash
npm install
npm run dev
```

## Tests & Production Build

```bash
npm test
npm run build
```

## Architecture Note

Business data and product images are stored locally in the browser's IndexedDB (`StorageRepository` / `IndexedDBRepository`). A `CloudSyncAdapter` interface is documented in `src/repositories/StorageRepository.ts` as an extension point only; no cloud database or remote sync is active in this release.
