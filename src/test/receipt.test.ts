import { describe, expect, it } from 'vitest';
import {
  buildBarcodeSegments,
  buildReceiptModel,
  computeReceiptTotals,
  DEFAULT_RECEIPT_SETTINGS,
  formatReceiptAmount,
  normalizeReceiptSettings,
  parseReceiptSettings,
  receiptSettingsFromCsv,
  receiptSettingsFromJson,
  receiptSettingsToCsv,
  receiptSettingsToJson,
  type ReceiptSettings,
} from '../domain/receipt';
import {
  buildReceiptPdf,
  getPdfPageDimensions,
  receiptPdfFilename,
} from '../services/receiptPdf';
import type { AppSettingRecord, SaleItemRecord, SaleRecord } from '../domain/types';

const sale: SaleRecord = {
  id: 'sale-1',
  workspaceId: 'ws-1',
  receiptNumber: 'INV-20260101-0001',
  subtotalMinor: 40000,
  discountAmountMinor: 2500,
  totalAmountMinor: 37500,
  totalCostMinor: 24000,
  grossProfitMinor: 13500,
  note: 'Paid by card',
  createdAt: '2026-01-15T10:30:00.000Z',
};

const items: SaleItemRecord[] = [
  {
    id: 'item-1',
    workspaceId: 'ws-1',
    saleId: 'sale-1',
    productId: 'p-1',
    productNameSnapshot: 'Basmati Rice',
    quantity: 2,
    unitPriceMinor: 20000,
    unitCostSnapshotMinor: 12000,
    lineTotalMinor: 40000,
    lineCostMinor: 24000,
    lineProfitMinor: 16000,
  },
];

function setting(key: string, value: string | number | boolean): AppSettingRecord {
  return { id: `set-${key}`, workspaceId: 'ws-1', key, value, updatedAt: '2026-01-01T00:00:00.000Z' };
}

const fullSettings: ReceiptSettings = {
  ...DEFAULT_RECEIPT_SETTINGS,
  storeName: 'Ali Mart',
  logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  address: '12 Market Road, Springfield',
  phone: '555-0100',
  managerName: 'Ali',
  headingTitle: 'INVOICE',
  headingTagline: 'Fresh & Fast',
  footerMessage: 'Thanks!',
  footerSubmessage: 'Come back soon',
  discountLabel: 'Member Discount',
  discountDetails: 'Loyalty 5%',
  taxEnabled: true,
  taxLabel: 'GST',
  taxRatePercent: 10,
  taxNumber: 'TAX-9988',
  additionalFields: [
    { id: 'f-1', label: 'Branch', value: 'Downtown' },
    { id: 'f-2', label: 'Cashier', value: 'Sara, "Evening"' },
  ],
};

describe('Receipt settings persistence and normalization', () => {
  it('returns defaults when no receipt settings are stored and uses workspace store name', () => {
    const parsed = parseReceiptSettings([setting('storeName', 'Corner Shop')]);
    expect(parsed.storeName).toBe('Corner Shop');
    expect(parsed.headingTitle).toBe(DEFAULT_RECEIPT_SETTINGS.headingTitle);
    expect(parsed.taxEnabled).toBe(true);
    expect(parsed.taxRatePercent).toBe(16);
    expect(parsed.address).toBe('');
  });

  it('round-trips through the stored appSettings JSON with workspace storeName authoritative', () => {
    const records = [
      setting('storeName', 'Corner Shop'),
      setting('receiptSettings', JSON.stringify(fullSettings)),
    ];
    const parsed = parseReceiptSettings(records);
    expect(parsed.storeName).toBe('Corner Shop');
    expect(parsed.address).toBe(fullSettings.address);
    expect(parsed.phone).toBe('555-0100');
    expect(parsed.managerName).toBe('Ali');
    expect(parsed.taxLabel).toBe('GST');
    expect(parsed.taxRatePercent).toBe(10);
    expect(parsed.additionalFields).toHaveLength(2);
  });

  it('sanitizes untrusted fields: clamps tax, validates logo, drops malformed additional fields', () => {
    const normalized = normalizeReceiptSettings({
      taxRatePercent: 500,
      logoDataUrl: 'javascript:alert(1)',
      headingTitle: '   ',
      additionalFields: [
        { label: '  Branch ', value: ' Main ' },
        { label: '', value: '' },
        'not-an-object',
        { label: 'EmptyValue', value: '' },
      ],
      unknown: 'ignored',
    });
    expect(normalized.taxRatePercent).toBe(100);
    expect(normalized.logoDataUrl).toBe('');
    expect(normalized.headingTitle).toBe('RECEIPT');
    expect(normalized.additionalFields.map((f) => [f.label, f.value])).toEqual([
      ['Branch', 'Main'],
      ['EmptyValue', ''],
    ]);
  });

  it('handles corrupted stored JSON safely by falling back to defaults', () => {
    const parsed = parseReceiptSettings([
      setting('storeName', 'Shop'),
      setting('receiptSettings', '{broken json'),
    ]);
    expect(parsed.storeName).toBe('Shop');
    expect(parsed.footerMessage).toBe('Thank You!');
  });
});

describe('Receipt settings JSON import/export', () => {
  it('exports and imports a complete JSON configuration', () => {
    const json = receiptSettingsToJson(fullSettings);
    expect(JSON.parse(json).format).toBe('grocery-store-receipt-settings');
    const imported = receiptSettingsFromJson(json);
    expect(imported).toEqual(normalizeReceiptSettings(fullSettings));
  });

  it('imports wrapped JSON, preserves fallback store name, and rejects invalid files', () => {
    const wrapped = JSON.stringify({ receiptSettings: { address: '1 Main St', taxRatePercent: 5 } });
    const imported = receiptSettingsFromJson(wrapped, 'Fallback Store');
    expect(imported.address).toBe('1 Main St');
    expect(imported.taxRatePercent).toBe(5);
    expect(imported.storeName).toBe('Fallback Store');

    expect(() => receiptSettingsFromJson('not json')).toThrow(/valid JSON/i);
    expect(() => receiptSettingsFromJson('[]')).toThrow(/must be an object/i);
    expect(() => receiptSettingsFromJson('{"foo":"bar"}')).toThrow(/Unrecognized/i);
  });
});

describe('Receipt settings CSV import/export', () => {
  it('round-trips all fields including quotes, commas and additional fields', () => {
    const csv = receiptSettingsToCsv(fullSettings);
    expect(csv.split(/\r?\n/)[0]).toBe('field,value');
    const imported = receiptSettingsFromCsv(csv);
    const expected = normalizeReceiptSettings(fullSettings);
    const stripIds = (settings: ReceiptSettings) => ({
      ...settings,
      additionalFields: settings.additionalFields.map(({ label, value }) => ({ label, value })),
    });
    expect(stripIds(imported)).toEqual(stripIds(expected));
  });

  it('imports hand-edited CSV rows with mixed casing and extra whitespace', () => {
    const csv = [
      'key,value',
      'storeName,My Shop',
      'TAXENABLED,false',
      'TaxRatePercent,7.5',
      'address,"123 Main St, Suite 4"',
      'additionalField.Branch,Downtown',
      'additionalField.Note,"Line one\nLine two"',
    ].join('\n');
    const imported = receiptSettingsFromCsv(csv, 'Existing Store');
    expect(imported.storeName).toBe('My Shop');
    expect(imported.taxEnabled).toBe(false);
    expect(imported.taxRatePercent).toBe(7.5);
    expect(imported.address).toBe('123 Main St, Suite 4');
    expect(imported.additionalFields.map((f) => [f.label, f.value])).toEqual([
      ['Branch', 'Downtown'],
      ['Note', 'Line one\nLine two'],
    ]);
  });

  it('keeps fallback store name when CSV omits it, and rejects unrecognized CSV', () => {
    const imported = receiptSettingsFromCsv('phone,555-0199\nmanagerName,Zara', 'Keep Me');
    expect(imported.phone).toBe('555-0199');
    expect(imported.managerName).toBe('Zara');
    expect(imported.storeName).toBe('Keep Me');
    expect(() => receiptSettingsFromCsv('')).toThrow(/empty/i);
    expect(() => receiptSettingsFromCsv('foo,bar\nbaz,qux')).toThrow(/No receipt settings fields/i);
  });
});

describe('Receipt totals, model and barcode', () => {
  it('computes the included tax portion without altering stored totals', () => {
    const totals = computeReceiptTotals(sale, DEFAULT_RECEIPT_SETTINGS);
    expect(totals.subtotalMinor).toBe(40000);
    expect(totals.discountMinor).toBe(2500);
    expect(totals.totalMinor).toBe(37500);
    // 16% inclusive on 375.00 => 375 * 16 / 116 = 51.724... => 51.72
    expect(totals.taxMinor).toBe(5172);

    const disabled = computeReceiptTotals(sale, { taxEnabled: false, taxRatePercent: 16, taxLabel: 'VAT' });
    expect(disabled.taxMinor).toBe(0);
    expect(disabled.totalMinor).toBe(37500);
  });

  it('formats receipt amounts with two decimals and grouping', () => {
    expect(formatReceiptAmount(37500)).toBe('375.00');
    expect(formatReceiptAmount(123456789)).toBe('1,234,567.89');
    expect(formatReceiptAmount(5)).toBe('0.05');
  });

  it('builds the receipt model with lines, configured labels, filters empty optional fields', () => {
    const model = buildReceiptModel({
      sale,
      items,
      receiptSettings: {
        ...fullSettings,
        address: '',
        phone: '',
        managerName: '',
        taxNumber: '',
        discountDetails: '',
        additionalFields: [
          { id: 'a', label: 'Branch', value: 'Downtown' },
          { id: 'b', label: 'Blank', value: '   ' },
        ],
      },
      currencySymbol: 'Rs.',
    });

    expect(model.receiptNumber).toBe('INV-20260101-0001');
    expect(model.dateLabel).toBe('01/15/2026');
    expect(model.lines).toEqual([
      {
        index: 1,
        productName: 'Basmati Rice',
        quantity: 2,
        unitPriceMinor: 20000,
        lineTotalMinor: 40000,
      },
    ]);
    expect(model.taxLabelText).toBe('GST (10%)');
    expect(model.totals.taxMinor).toBe(3409);
    expect(model.additionalFields).toEqual([{ id: 'a', label: 'Branch', value: 'Downtown' }]);
    expect(model.note).toBe('Paid by card');
  });

  it('produces deterministic barcode bars that differ per receipt number', () => {
    const a = buildBarcodeSegments('INV-20260101-0001');
    const b = buildBarcodeSegments('INV-20260101-0001');
    const c = buildBarcodeSegments('INV-20260101-0002');
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.filter((seg) => seg.bar).length).toBeGreaterThan(20);
    expect(a[0].bar).toBe(true);
    expect(a[a.length - 1].bar).toBe(true);
  });
});

describe('Receipt PDF generation', () => {
  const baseModel = buildReceiptModel({
    sale,
    items,
    receiptSettings: fullSettings,
    currencySymbol: 'Rs.',
  });

  it('generates valid PDFs for 58mm, 80mm and standard formats', () => {
    expect(getPdfPageDimensions('58mm')).toEqual({ width: 58, margin: 2 });
    expect(getPdfPageDimensions('80mm')).toEqual({ width: 80, margin: 3 });
    expect(getPdfPageDimensions('standard')).toEqual({ width: 210, margin: 12 });

    (['58mm', '80mm', 'standard'] as const).forEach((format) => {
      const doc = buildReceiptPdf(baseModel, format);
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      const header = new TextDecoder().decode(bytes.slice(0, 5));
      expect(header).toBe('%PDF-');
      expect(bytes.length).toBeGreaterThan(1000);
      expect(Math.round(doc.internal.pageSize.getWidth())).toBe(
        getPdfPageDimensions(format).width
      );
      if (format === 'standard') {
        expect(doc.internal.pageSize.getHeight()).toBeGreaterThanOrEqual(297);
      } else {
        expect(doc.internal.pageSize.getHeight()).toBeLessThan(594);
      }
      const text = doc.output();
      expect(text).toContain('INVOICE');
      expect(text).toContain('Basmati Rice');
      expect(text).toContain('Ali Mart');
      expect(text).toContain('Branch');
    });
  });

  it('omits empty optional fields from the PDF', () => {
    const minimal = buildReceiptModel({
      sale,
      items,
      receiptSettings: {
        ...DEFAULT_RECEIPT_SETTINGS,
        address: '',
        phone: '',
        managerName: '',
        taxNumber: '',
      },
      currencySymbol: 'Rs.',
    });
    const doc = buildReceiptPdf(minimal, '80mm');
    const text = doc.output();
    expect(text).toContain('RECEIPT');
    expect(text).not.toContain('Address:');
    expect(text).not.toContain('Manager:');
    expect(text).not.toContain('Tax No:');
  });

  it('embeds a real PNG logo and safely falls back for unsupported logo formats', () => {
    const pngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const withLogo = buildReceiptModel({
      sale,
      items,
      receiptSettings: { ...fullSettings, logoDataUrl: pngDataUrl },
      currencySymbol: 'Rs.',
    });
    const logoDoc = buildReceiptPdf(withLogo, '80mm');
    expect(new TextDecoder().decode(new Uint8Array(logoDoc.output('arraybuffer')).slice(0, 5))).toBe(
      '%PDF-'
    );
    expect(logoDoc.output()).toContain('Basmati Rice');

    // jsPDF cannot embed SVG/GIF directly; the vector cart mark is used instead and export still succeeds
    const withSvg = buildReceiptModel({
      sale,
      items,
      receiptSettings: {
        ...fullSettings,
        logoDataUrl: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=',
      },
      currencySymbol: 'Rs.',
    });
    const svgDoc = buildReceiptPdf(withSvg, '58mm');
    expect(new TextDecoder().decode(new Uint8Array(svgDoc.output('arraybuffer')).slice(0, 5))).toBe(
      '%PDF-'
    );
  });

  it('builds a safe PDF filename from the receipt number', () => {
    expect(receiptPdfFilename('INV-2026/01 0001')).toBe('receipt-INV-2026-01-0001.pdf');
    expect(receiptPdfFilename('')).toBe('receipt-receipt.pdf');
  });
});
