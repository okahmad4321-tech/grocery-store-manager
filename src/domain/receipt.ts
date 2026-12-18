import type { AppSettingRecord, SaleItemRecord, SaleRecord } from './types';

export const RECEIPT_SETTINGS_KEY = 'receiptSettings';
export const MAX_LOGO_DATA_URL_LENGTH = 2_000_000;

export interface ReceiptAdditionalField {
  id: string;
  label: string;
  value: string;
}

export interface ReceiptSettings {
  storeName: string;
  logoDataUrl: string;
  address: string;
  phone: string;
  managerName: string;
  headingTitle: string;
  headingTagline: string;
  footerMessage: string;
  footerSubmessage: string;
  discountLabel: string;
  discountDetails: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  taxNumber: string;
  additionalFields: ReceiptAdditionalField[];
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  storeName: 'Grocery Store',
  logoDataUrl: '',
  address: '',
  phone: '',
  managerName: '',
  headingTitle: 'RECEIPT',
  headingTagline: 'Your Trusted Store',
  footerMessage: 'Thank You!',
  footerSubmessage: 'Visit Again Soon',
  discountLabel: 'Sale Discount',
  discountDetails: '',
  taxEnabled: true,
  taxLabel: 'VAT',
  taxRatePercent: 16,
  taxNumber: '',
  additionalFields: [],
};

const RECEIPT_SCALAR_KEYS: Array<Exclude<keyof ReceiptSettings, 'additionalFields'>> = [
  'storeName',
  'logoDataUrl',
  'address',
  'phone',
  'managerName',
  'headingTitle',
  'headingTagline',
  'footerMessage',
  'footerSubmessage',
  'discountLabel',
  'discountDetails',
  'taxEnabled',
  'taxLabel',
  'taxRatePercent',
  'taxNumber',
];

const BOOLEAN_KEYS = new Set<string>(['taxEnabled']);
const NUMBER_KEYS = new Set<string>(['taxRatePercent']);
const CSV_HEADER_KEYS = new Set(['field', 'key', 'setting', 'name', 'property']);

function fieldId(index: number, label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `field-${index + 1}${slug ? `-${slug}` : ''}`;
}

function trimmedString(value: unknown, fallback: string, maxLength = 240): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : fallback;
}

/**
 * Normalizes any untrusted input (JSON import, stored setting, partial form data)
 * into a complete, safe ReceiptSettings object.
 */
export function normalizeReceiptSettings(input: unknown): ReceiptSettings {
  const obj =
    input && typeof input === 'object' && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const d = DEFAULT_RECEIPT_SETTINGS;

  const rawTaxRate =
    typeof obj.taxRatePercent === 'number'
      ? obj.taxRatePercent
      : typeof obj.taxRatePercent === 'string' && obj.taxRatePercent.trim() !== ''
        ? Number(obj.taxRatePercent)
        : d.taxRatePercent;
  const taxRatePercent = Number.isFinite(rawTaxRate)
    ? Math.min(100, Math.max(0, Math.round(rawTaxRate * 100) / 100))
    : d.taxRatePercent;

  const rawLogo = typeof obj.logoDataUrl === 'string' ? obj.logoDataUrl.trim() : '';
  const logoDataUrl =
    /^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(rawLogo) &&
    rawLogo.length <= MAX_LOGO_DATA_URL_LENGTH
      ? rawLogo
      : '';

  const additionalFields: ReceiptAdditionalField[] = Array.isArray(obj.additionalFields)
    ? obj.additionalFields
        .slice(0, 20)
        .map((raw, idx) => {
          const rec =
            raw && typeof raw === 'object' && !Array.isArray(raw)
              ? (raw as Record<string, unknown>)
              : {};
          const label = trimmedString(rec.label, '', 80);
          const value = trimmedString(rec.value, '', 240);
          const id = trimmedString(rec.id, '', 80) || fieldId(idx, label);
          return { id, label, value };
        })
        .filter((field) => field.label !== '' || field.value !== '')
    : d.additionalFields;

  return {
    storeName: trimmedString(obj.storeName, d.storeName, 120) || d.storeName,
    logoDataUrl,
    address: trimmedString(obj.address, d.address, 240),
    phone: trimmedString(obj.phone, d.phone, 60),
    managerName: trimmedString(obj.managerName, d.managerName, 120),
    headingTitle: trimmedString(obj.headingTitle, d.headingTitle, 60) || d.headingTitle,
    headingTagline: trimmedString(obj.headingTagline, d.headingTagline, 120),
    footerMessage: trimmedString(obj.footerMessage, d.footerMessage, 120),
    footerSubmessage: trimmedString(obj.footerSubmessage, d.footerSubmessage, 120),
    discountLabel: trimmedString(obj.discountLabel, d.discountLabel, 60) || d.discountLabel,
    discountDetails: trimmedString(obj.discountDetails, d.discountDetails, 200),
    taxEnabled: typeof obj.taxEnabled === 'boolean' ? obj.taxEnabled : d.taxEnabled,
    taxLabel: trimmedString(obj.taxLabel, d.taxLabel, 40) || d.taxLabel,
    taxRatePercent,
    taxNumber: trimmedString(obj.taxNumber, d.taxNumber, 80),
    additionalFields,
  };
}

/**
 * Reads persisted receipt settings from workspace appSettings records.
 * The workspace-level storeName setting stays authoritative so Store Preferences
 * and Receipt Settings always agree on the store name.
 */
export function parseReceiptSettings(
  records: AppSettingRecord[],
  fallbackStoreName = 'Grocery Store'
): ReceiptSettings {
  const map = new Map(records.map((record) => [record.key, record.value]));
  let stored: unknown = null;
  const raw = map.get(RECEIPT_SETTINGS_KEY);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      stored = JSON.parse(raw);
    } catch {
      stored = null;
    }
  }
  const settings = normalizeReceiptSettings(stored);
  const workspaceStoreName = map.get('storeName');
  if (typeof workspaceStoreName === 'string' && workspaceStoreName.trim()) {
    settings.storeName = workspaceStoreName.trim().slice(0, 120);
  } else if (!settings.storeName) {
    settings.storeName = fallbackStoreName;
  }
  return settings;
}

export function serializeReceiptSettings(settings: ReceiptSettings): string {
  return JSON.stringify(normalizeReceiptSettings(settings));
}

function toExportObject(settings: ReceiptSettings) {
  return normalizeReceiptSettings(settings);
}

export function receiptSettingsToJson(settings: ReceiptSettings): string {
  return JSON.stringify(
    {
      format: 'grocery-store-receipt-settings',
      version: 1,
      ...toExportObject(settings),
    },
    null,
    2
  );
}

function hasKnownReceiptKeys(obj: Record<string, unknown>): boolean {
  if ('additionalFields' in obj) return true;
  return RECEIPT_SCALAR_KEYS.some((key) => key in obj);
}

export function receiptSettingsFromJson(
  text: string,
  fallbackStoreName?: string
): ReceiptSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Receipt settings JSON must be an object.');
  }
  const root = parsed as Record<string, unknown>;
  const source =
    root.receiptSettings && typeof root.receiptSettings === 'object'
      ? (root.receiptSettings as Record<string, unknown>)
      : root;
  if (!hasKnownReceiptKeys(source)) {
    throw new Error('Unrecognized receipt settings JSON file.');
  }
  const settings = normalizeReceiptSettings(source);
  if (
    (typeof source.storeName !== 'string' || source.storeName.trim() === '') &&
    fallbackStoreName &&
    fallbackStoreName.trim()
  ) {
    settings.storeName = fallbackStoreName.trim();
  }
  return settings;
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value) || /^\s|\s$/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function receiptSettingsToCsv(settings: ReceiptSettings): string {
  const normalized = normalizeReceiptSettings(settings);
  const rows: Array<[string, string]> = [['field', 'value']];
  for (const key of RECEIPT_SCALAR_KEYS) {
    const value = normalized[key];
    rows.push([key, typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value)]);
  }
  for (const field of normalized.additionalFields) {
    if (!field.label.trim()) continue;
    rows.push([`additionalField.${field.label}`, field.value]);
  }
  return rows.map(([key, value]) => `${csvCell(key)},${csvCell(value)}`).join('\r\n');
}

/** Minimal RFC-4180 compatible CSV parser (quotes, escaped quotes, embedded newlines). */
export function parseCsvRows(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let hasContent = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      hasContent = true;
      continue;
    }

    if (ch === '"' && field === '') {
      inQuotes = true;
      hasContent = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (hasContent || row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      hasContent = false;
    } else {
      field += ch;
      if (ch.trim() !== '') hasContent = true;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    if (hasContent || row.some((cell) => cell.trim() !== '')) {
      rows.push(row);
    }
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function receiptSettingsFromCsv(
  text: string,
  fallbackStoreName?: string
): ReceiptSettings {
  const rows = parseCsvRows(text);
  if (rows.length === 0) {
    throw new Error('CSV file is empty.');
  }

  const partial: Record<string, unknown> = {};
  const additionalFields: ReceiptAdditionalField[] = [];
  let recognizedCount = 0;
  let sawAdditional = false;

  rows.forEach((cells, rowIndex) => {
    const key = (cells[0] ?? '').trim();
    if (!key) return;
    const value = cells
      .slice(1)
      .join(',')
      .trim();
    const lowerKey = key.toLowerCase();

    if (
      rowIndex === 0 &&
      CSV_HEADER_KEYS.has(lowerKey) &&
      value.toLowerCase() === 'value'
    ) {
      return;
    }

    if (lowerKey.startsWith('additionalfield.')) {
      const label = key.slice('additionalField.'.length).trim().slice(0, 80);
      if (label) {
        additionalFields.push({
          id: fieldId(additionalFields.length, label),
          label,
          value: value.slice(0, 240),
        });
        sawAdditional = true;
        recognizedCount += 1;
      }
      return;
    }

    const canonical = RECEIPT_SCALAR_KEYS.find((candidate) => candidate.toLowerCase() === lowerKey);
    if (!canonical) return;

    if (BOOLEAN_KEYS.has(canonical)) {
      partial[canonical] = ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
    } else if (NUMBER_KEYS.has(canonical)) {
      partial[canonical] = value === '' ? 0 : Number(value);
    } else {
      partial[canonical] = value;
    }
    recognizedCount += 1;
  });

  if (recognizedCount === 0) {
    throw new Error('No receipt settings fields were recognized in the CSV file.');
  }
  if (sawAdditional) {
    partial.additionalFields = additionalFields;
  }
  const settings = normalizeReceiptSettings(partial);
  if (
    partial.storeName === undefined &&
    fallbackStoreName &&
    fallbackStoreName.trim()
  ) {
    settings.storeName = fallbackStoreName.trim();
  }
  return settings;
}

// ---------------------------------------------------------------------------
// Receipt calculation & view model
// ---------------------------------------------------------------------------

export interface ReceiptTotals {
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  taxRatePercent: number;
  taxLabel: string;
}

/**
 * Tax is the included (inclusive) portion of the final charged total, so enabling
 * or changing the tax rate never alters stored sale totals or profit figures.
 */
export function computeReceiptTotals(
  sale: Pick<SaleRecord, 'subtotalMinor' | 'discountAmountMinor' | 'totalAmountMinor'>,
  settings: Pick<ReceiptSettings, 'taxEnabled' | 'taxRatePercent' | 'taxLabel'>
): ReceiptTotals {
  const totalMinor = Math.max(0, sale.totalAmountMinor);
  const discountMinor = Math.max(0, sale.discountAmountMinor);
  const subtotalMinor = Math.max(0, sale.subtotalMinor);
  let taxMinor = 0;
  if (settings.taxEnabled && settings.taxRatePercent > 0 && totalMinor > 0) {
    taxMinor = Math.round((totalMinor * settings.taxRatePercent) / (100 + settings.taxRatePercent));
  }
  return {
    subtotalMinor,
    discountMinor,
    taxMinor,
    totalMinor,
    taxRatePercent: settings.taxRatePercent,
    taxLabel: settings.taxLabel,
  };
}

/** Plain two-decimal minor-unit formatter used inside the receipt numeric columns. */
export function formatReceiptAmount(minorUnits: number): string {
  const safe = Number.isFinite(minorUnits) ? Math.trunc(minorUnits) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatTaxRate(rate: number): string {
  return String(Math.round(rate * 100) / 100);
}

export type ReceiptFormat = '58mm' | '80mm' | 'standard';

export interface ReceiptFormatOption {
  id: ReceiptFormat;
  label: string;
  description: string;
  /** CSS length used as the horizontal page size (A4 for standard paper). */
  pageSize: string;
  pageMargin: string;
  pageMarginMm: number;
  /** Used to build a dynamic `@page` height for continuous thermal rolls. */
  fallbackPageHeightMm: number;
}

export const RECEIPT_FORMAT_OPTIONS: ReceiptFormatOption[] = [
  {
    id: '58mm',
    label: '58mm',
    description: 'Thermal roll',
    pageSize: '58mm',
    pageMargin: '2mm',
    pageMarginMm: 2,
    fallbackPageHeightMm: 160,
  },
  {
    id: '80mm',
    label: '80mm',
    description: 'Thermal roll',
    pageSize: '80mm',
    pageMargin: '3mm',
    pageMarginMm: 3,
    fallbackPageHeightMm: 200,
  },
  {
    id: 'standard',
    label: 'Standard',
    description: 'A4 paper',
    pageSize: 'A4',
    pageMargin: '10mm',
    pageMarginMm: 10,
    fallbackPageHeightMm: 297,
  },
];

export function getReceiptFormatOption(format: ReceiptFormat): ReceiptFormatOption {
  return RECEIPT_FORMAT_OPTIONS.find((option) => option.id === format) ?? RECEIPT_FORMAT_OPTIONS[1];
}

export function receiptTaxLabelText(
  settings: Pick<ReceiptSettings, 'taxLabel' | 'taxRatePercent'>
): string {
  return `${settings.taxLabel} (${formatTaxRate(settings.taxRatePercent)}%)`;
}

export interface ReceiptLineModel {
  index: number;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface ReceiptModel {
  receiptNumber: string;
  dateLabel: string;
  timeLabel: string;
  storeName: string;
  logoDataUrl: string;
  address: string;
  phone: string;
  managerName: string;
  headingTitle: string;
  headingTagline: string;
  footerMessage: string;
  footerSubmessage: string;
  discountLabel: string;
  discountDetails: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  taxLabelText: string;
  taxNumber: string;
  additionalFields: ReceiptAdditionalField[];
  currencySymbol: string;
  lines: ReceiptLineModel[];
  totals: ReceiptTotals;
  note: string;
}

export function buildReceiptModel(params: {
  sale: SaleRecord;
  items: SaleItemRecord[];
  receiptSettings: ReceiptSettings;
  currencySymbol: string;
}): ReceiptModel {
  const { sale, receiptSettings, currencySymbol } = params;
  const settings = normalizeReceiptSettings(receiptSettings);
  const date = new Date(sale.createdAt);
  const validDate = !Number.isNaN(date.getTime());
  const dateLabel = validDate
    ? date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
    : '—';
  const timeLabel = validDate
    ? date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    : '';

  const lines: ReceiptLineModel[] = params.items.map((item, idx) => ({
    index: idx + 1,
    productName: item.productNameSnapshot,
    quantity: item.quantity,
    unitPriceMinor: item.unitPriceMinor,
    lineTotalMinor: item.lineTotalMinor,
  }));

  return {
    receiptNumber: sale.receiptNumber,
    dateLabel,
    timeLabel,
    storeName: settings.storeName,
    logoDataUrl: settings.logoDataUrl,
    address: settings.address,
    phone: settings.phone,
    managerName: settings.managerName,
    headingTitle: settings.headingTitle,
    headingTagline: settings.headingTagline,
    footerMessage: settings.footerMessage,
    footerSubmessage: settings.footerSubmessage,
    discountLabel: settings.discountLabel,
    discountDetails: settings.discountDetails,
    taxEnabled: settings.taxEnabled && settings.taxRatePercent > 0,
    taxLabel: settings.taxLabel,
    taxRatePercent: settings.taxRatePercent,
    taxLabelText: receiptTaxLabelText(settings),
    taxNumber: settings.taxNumber,
    additionalFields: settings.additionalFields.filter(
      (field) => field.label.trim() !== '' && field.value.trim() !== ''
    ),
    currencySymbol,
    lines,
    totals: computeReceiptTotals(sale, settings),
    note: (sale.note ?? '').trim(),
  };
}

export interface BarcodeSegment {
  bar: boolean;
  width: number;
}

/**
 * Deterministic Code39-style barcode pattern derived from the receipt number.
 * Used for both the on-screen SVG receipt and the PDF receipt.
 */
export function buildBarcodeSegments(value: string): BarcodeSegment[] {
  const text = (value || 'RECEIPT').toUpperCase();
  const segments: BarcodeSegment[] = [];
  const push = (bar: boolean, width: number) => segments.push({ bar, width });

  // Start guard
  push(true, 2);
  push(false, 1);
  push(true, 1);
  push(false, 1);

  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  for (let i = 0; i < text.length; i += 1) {
    let code = (text.charCodeAt(i) * 131 + seed + i * 977) >>> 0;
    for (let bit = 0; bit < 7; bit += 1) {
      code = (Math.imul(code, 1103515245) + 12345) >>> 0;
      const width = 1 + (code % 2) + (bit % 3 === 0 ? 1 : 0);
      push(bit % 2 === 0, width);
    }
  }

  // End guard
  push(false, 1);
  push(true, 2);
  push(false, 1);
  push(true, 1);
  return segments;
}
