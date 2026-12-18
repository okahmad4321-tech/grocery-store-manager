export const MINOR_UNITS_PER_MAJOR = 100;

/**
 * Parses a decimal string or number (in major currency units, e.g. "200" or "200.50")
 * into exact integer minor units without binary floating-point drift.
 */
export function parseMajorToMinor(input: string | number): number {
  const raw = typeof input === 'number' ? String(input) : input.trim();
  if (!raw) {
    throw new Error('Amount is required.');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('Amount must be a non-negative number with up to 2 decimal places.');
  }
  const [wholePart, fracPart = ''] = raw.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const minor = Number(wholePart) * MINOR_UNITS_PER_MAJOR + Number(paddedFrac);
  if (!Number.isSafeInteger(minor) || minor < 0) {
    throw new Error('Amount is outside safe numeric bounds.');
  }
  return minor;
}

/**
 * Converts integer minor units into a clean string for form inputs.
 */
export function minorToMajorInput(minorUnits: number): string {
  const safeMinor = Math.trunc(minorUnits);
  const sign = safeMinor < 0 ? '-' : '';
  const abs = Math.abs(safeMinor);
  const whole = Math.floor(abs / MINOR_UNITS_PER_MAJOR);
  const frac = abs % MINOR_UNITS_PER_MAJOR;
  if (frac === 0) {
    return `${sign}${whole}`;
  }
  return `${sign}${whole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Formats integer minor units with currency prefix and grouping separators.
 * Whole values render cleanly without trailing .00 (e.g. "Rs. 12,500") to match the reference UI.
 */
export function formatMoney(minorUnits: number, currencySymbol = 'Rs.'): string {
  const safeMinor = Number.isFinite(minorUnits) ? Math.trunc(minorUnits) : 0;
  const sign = safeMinor < 0 ? '-' : '';
  const abs = Math.abs(safeMinor);
  const whole = Math.floor(abs / MINOR_UNITS_PER_MAJOR);
  const frac = abs % MINOR_UNITS_PER_MAJOR;

  const formattedWhole = whole.toLocaleString('en-US');
  const numericText =
    frac === 0 ? formattedWhole : `${formattedWhole}.${String(frac).padStart(2, '0')}`;

  return `${sign}${currencySymbol} ${numericText}`;
}
