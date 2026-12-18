import { jsPDF } from 'jspdf';
import {
  buildBarcodeSegments,
  formatReceiptAmount,
  getReceiptFormatOption,
  type ReceiptFormat,
  type ReceiptModel,
} from '../domain/receipt';

type RGB = [number, number, number];

const NAVY: RGB = [15, 35, 87];
const BLUE: RGB = [28, 86, 168];
const LIGHT_BG: RGB = [214, 230, 251];
const WAVE_LIGHT: RGB = [63, 134, 232];
const WAVE_DARK: RGB = [22, 70, 157];
const ROW_LINE: RGB = [205, 218, 240];
const WHITE: RGB = [255, 255, 255];
const MUTED: RGB = [84, 98, 138];

const PT_TO_MM = 0.3528;

function fill(doc: jsPDF, color: RGB): void {
  doc.setFillColor(color[0], color[1], color[2]);
}

function draw(doc: jsPDF, color: RGB): void {
  doc.setDrawColor(color[0], color[1], color[2]);
}

function ink(doc: jsPDF, color: RGB): void {
  doc.setTextColor(color[0], color[1], color[2]);
}

function detectLogoFormat(dataUrl: string): string | null {
  const match = /^data:image\/([a-z0-9.+-]+);/i.exec(dataUrl);
  if (!match) return null;
  const subtype = match[1].toLowerCase();
  if (subtype === 'jpeg' || subtype === 'jpg') return 'JPEG';
  if (subtype === 'png') return 'PNG';
  if (subtype === 'webp') return 'WEBP';
  if (subtype === 'gif') return 'GIF';
  return null;
}

interface PdfLayout {
  pageWidth: number;
  margin: number;
  contentWidth: number;
  x0: number;
  innerX: number;
  innerW: number;
  u: number;
  fs: {
    small: number;
    regular: number;
    bold: number;
    title: number;
    grand: number;
    thanks: number;
  };
}

function makeLayout(format: ReceiptFormat, pageWidth: number, margin: number): PdfLayout {
  const available = pageWidth - margin * 2;
  const contentWidth = format === 'standard' ? Math.min(available, 150) : available;
  const x0 = (pageWidth - contentWidth) / 2;
  const u = contentWidth / 74;
  const sf = contentWidth < 58 ? 0.82 : contentWidth > 100 ? 1.3 : 1;
  const pad = 3.2 * u;
  return {
    pageWidth,
    margin,
    contentWidth,
    x0,
    innerX: x0 + pad,
    innerW: contentWidth - pad * 2,
    u,
    fs: {
      small: 6.2 * sf,
      regular: 7.5 * sf,
      bold: 8 * sf,
      title: 22 * sf,
      grand: 15 * sf,
      thanks: 14 * sf,
    },
  };
}

function lineMm(fs: number): number {
  return fs * PT_TO_MM * 1.18;
}

function drawCartGlyph(doc: jsPDF, x: number, y: number, size: number): void {
  const s = size / 96;
  draw(doc, BLUE);
  doc.setLineWidth(Math.max(0.35, 2.1 * s));
  doc.setLineCap('round');
  doc.setLineJoin('round');
  // Basket body
  doc.lines(
    [
      [10 * s, 0],
      [4.5 * s, 19 * s],
      [16 * s, 0],
      [3.8 * s, -12.5 * s],
    ],
    x + 26 * s,
    y + 24 * s,
    [1, 1],
    'S',
    false
  );
  // Speed lines
  doc.line(x + 6 * s, y + 30 * s, x + 17 * s, y + 30 * s);
  doc.line(x + 10 * s, y + 42 * s, x + 17 * s, y + 42 * s);
  doc.line(x + 6 * s, y + 54 * s, x + 17 * s, y + 54 * s);
  // Basket vertical slots
  fill(doc, BLUE);
  doc.rect(x + 46 * s, y + 30 * s, 1.6 * s, 9 * s, 'F');
  doc.rect(x + 57 * s, y + 30 * s, 1.6 * s, 9 * s, 'F');
  doc.rect(x + 68 * s, y + 30 * s, 1.6 * s, 9 * s, 'F');
  // Wheels
  doc.circle(x + 45 * s, y + 76 * s, 6.2 * s, 'F');
  doc.circle(x + 66 * s, y + 76 * s, 6.2 * s, 'F');
}

function buildInfoCells(model: ReceiptModel): Array<{ label: string; value: string }> {
  const cells: Array<{ label: string; value: string }> = [];
  if (model.address) cells.push({ label: 'Address', value: model.address });
  if (model.phone) cells.push({ label: 'Tel', value: model.phone });
  cells.push({
    label: 'Date',
    value: model.timeLabel ? `${model.dateLabel} ${model.timeLabel}` : model.dateLabel,
  });
  if (model.managerName) cells.push({ label: 'Manager', value: model.managerName });
  cells.push({ label: 'Receipt No', value: model.receiptNumber });
  cells.push({ label: 'Currency', value: model.currencySymbol });
  if (model.taxEnabled && model.taxNumber) {
    cells.push({ label: 'Tax No', value: model.taxNumber });
  }
  for (const field of model.additionalFields) {
    cells.push({ label: field.label, value: field.value });
  }
  return cells;
}

function drawReceiptContent(doc: jsPDF, model: ReceiptModel, layout: PdfLayout): number {
  const { innerX, innerW, u, fs, margin } = layout;
  const centerX = innerX + innerW / 2;
  let y = margin + 3.2 * u;

  const smallLh = lineMm(fs.small);
  const regularLh = lineMm(fs.regular);

  // ----------------------------------------------------------------- Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.title);
  const titleLh = lineMm(fs.title);
  const taglineLh = fs.regular * PT_TO_MM * 1.2;
  const headerHeight = titleLh + (model.headingTagline ? taglineLh + 1.2 * u : 0);
  const headerTop = y;

  // Logo / cart mark (left 22% of the inner width)
  const logoSize = Math.min(innerW * 0.22, 18 * u);
  const logoX = innerX;
  const logoY = headerTop + Math.max(0, (headerHeight - logoSize) / 2);
  let drewLogo = false;
  if (model.logoDataUrl) {
    const logoFormat = detectLogoFormat(model.logoDataUrl);
    if (logoFormat) {
      try {
        doc.addImage(model.logoDataUrl, logoFormat, logoX, logoY, logoSize, logoSize, undefined, 'FAST');
        drewLogo = true;
      } catch {
        drewLogo = false;
      }
    }
  }
  if (!drewLogo) {
    drawCartGlyph(doc, logoX, logoY, logoSize);
  }

  // Divider
  const dividerX = innerX + logoSize + 3.5 * u;
  draw(doc, NAVY);
  doc.setLineWidth(Math.max(0.25, 0.5 * u));
  doc.line(dividerX, headerTop, dividerX, headerTop + headerHeight);

  // Title + tagline centered in the right block
  const titleBlockX = dividerX + 2.5 * u;
  const titleBlockW = innerX + innerW - titleBlockX;
  const titleCx = titleBlockX + titleBlockW / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.title);
  ink(doc, NAVY);
  doc.text(model.headingTitle, titleCx, headerTop + titleLh * 0.8, { align: 'center' });

  if (model.headingTagline) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(fs.regular);
    const tagY = headerTop + titleLh + taglineLh * 0.8;
    doc.text(model.headingTagline, titleCx, tagY, { align: 'center' });
    const taglineW = doc.getTextWidth(model.headingTagline);
    const lineGap = 2 * u;
    const lineY = tagY - taglineLh * 0.3;
    draw(doc, NAVY);
    doc.setLineWidth(Math.max(0.2, 0.35 * u));
    const leftStart = titleBlockX + 0.5 * u;
    const leftEnd = titleCx - taglineW / 2 - lineGap;
    if (leftEnd > leftStart) doc.line(leftStart, lineY, leftEnd, lineY);
    const rightStart = titleCx + taglineW / 2 + lineGap;
    const rightEnd = titleBlockX + titleBlockW;
    if (rightEnd > rightStart) doc.line(rightStart, lineY, rightEnd, lineY);
  }

  y = headerTop + headerHeight + 2 * u;

  // Store name
  if (model.storeName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.bold);
    ink(doc, NAVY);
    doc.text(model.storeName, centerX, y + lineMm(fs.bold) * 0.8, { align: 'center' });
    y += lineMm(fs.bold) + 2 * u;
  }

  // -------------------------------------------------------------- Info box
  const infoCells = buildInfoCells(model);
  const cols = layout.contentWidth < 62 ? 1 : 2;
  const cellGap = 2 * u;
  const colW = (innerW - cellGap * (cols - 1)) / cols;
  const infoRows: Array<Array<{ label: string; value: string; lines: string[] }>> = [];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fs.regular);
  for (let i = 0; i < infoCells.length; i += cols) {
    const rowCells = infoCells.slice(i, i + cols).map((cell) => ({
      ...cell,
      lines: (doc.splitTextToSize(cell.value, colW - 1.5 * u) as string[]).slice(0, 3),
    }));
    infoRows.push(rowCells);
  }
  const rowHeights = infoRows.map((row) => {
    const maxLines = Math.max(1, ...row.map((cell) => cell.lines.length));
    return smallLh + regularLh * maxLines + 2.2 * u;
  });
  const infoHeight = rowHeights.reduce((sum, h) => sum + h, 0) + 2.2 * u;
  fill(doc, LIGHT_BG);
  doc.roundedRect(innerX, y, innerW, infoHeight, 1.6 * u, 1.6 * u, 'F');

  let cellY = y + 1.6 * u;
  infoRows.forEach((row, rowIdx) => {
    row.forEach((cell, colIdx) => {
      const cx = innerX + 1.5 * u + colIdx * (colW + cellGap);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fs.small);
      ink(doc, NAVY);
      doc.text(`${cell.label}:`, cx, cellY + smallLh * 0.85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fs.regular);
      ink(doc, NAVY);
      cell.lines.forEach((line, lineIdx) => {
        doc.text(line, cx, cellY + smallLh + regularLh * (lineIdx + 0.85));
      });
    });
    cellY += rowHeights[rowIdx];
  });
  y += infoHeight + 2.6 * u;

  // Dotted divider
  fill(doc, NAVY);
  const dotR = Math.max(0.18, 0.28 * u);
  for (let dx = innerX; dx <= innerX + innerW; dx += 1.5 * u) {
    doc.circle(dx, y, dotR, 'F');
  }
  y += 2.6 * u;

  // ---------------------------------------------------------------- Table
  const colIndexW = innerW * 0.1;
  const colPriceW = innerW * 0.27;
  const colDescW = innerW - colIndexW - colPriceW;
  const priceRightX = innerX + innerW - 1.5 * u;
  const descX = innerX + colIndexW + 1.5 * u;
  const headH = 7.2 * u;

  fill(doc, NAVY);
  doc.roundedRect(innerX, y, innerW, headH, 1.1 * u, 1.1 * u, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.bold);
  ink(doc, WHITE);
  const headTextY = y + headH / 2 + fs.bold * PT_TO_MM * 0.36;
  doc.text('#', innerX + colIndexW / 2, headTextY, { align: 'center' });
  doc.text('Item Description', descX, headTextY);
  doc.text('Price', priceRightX, headTextY, { align: 'right' });
  y += headH + 0.6 * u;

  model.lines.forEach((line) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.regular);
    const nameLines = (doc.splitTextToSize(line.productName, colDescW - 3 * u) as string[]).slice(0, 3);
    const rowH = regularLh * nameLines.length + smallLh + 2.3 * u;

    // index
    ink(doc, NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.regular);
    doc.text(`${line.index}.`, innerX + colIndexW / 2, y + regularLh * 0.9, { align: 'center' });

    // description
    nameLines.forEach((nameLine, idx) => {
      doc.text(nameLine, descX, y + regularLh * (idx + 0.9));
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.small);
    ink(doc, MUTED);
    doc.text(
      `Qty ${line.quantity} x ${formatReceiptAmount(line.unitPriceMinor)}`,
      descX,
      y + regularLh * nameLines.length + smallLh * 0.95
    );

    // price
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.regular);
    ink(doc, NAVY);
    doc.text(
      formatReceiptAmount(line.lineTotalMinor),
      priceRightX,
      y + regularLh * 0.9,
      { align: 'right' }
    );

    y += rowH;
    draw(doc, ROW_LINE);
    doc.setLineWidth(Math.max(0.12, 0.22 * u));
    doc.line(innerX, y, innerX + innerW, y);
  });

  // subtle vertical rule before price column
  draw(doc, ROW_LINE);
  doc.setLineWidth(Math.max(0.12, 0.18 * u));
  doc.line(innerX + colIndexW + colDescW, y - 1, innerX + colIndexW + colDescW, y);

  y += 2.4 * u;

  // --------------------------------------------------------------- Totals
  const totalRows: Array<{ label: string; value: string }> = [
    { label: 'Subtotal:', value: formatReceiptAmount(model.totals.subtotalMinor) },
    { label: `${model.discountLabel}:`, value: formatReceiptAmount(model.totals.discountMinor) },
  ];
  if (model.taxEnabled) {
    totalRows.push({
      label: `${model.taxLabelText}:`,
      value: formatReceiptAmount(model.totals.taxMinor),
    });
  }
  const notes: string[] = [];
  if (model.discountDetails) notes.push(`Discount: ${model.discountDetails}`);
  if (model.taxEnabled && model.taxRatePercent > 0) {
    notes.push(`${model.taxLabel} is included in the displayed prices.`);
  }
  if (model.note) notes.push(`Note: ${model.note}`);

  const boxPad = 2.4 * u;
  const totalRowH = lineMm(fs.bold) + 1.3 * u;
  const noteRowH = lineMm(fs.small) + 0.5 * u;
  const grandRowH = lineMm(fs.grand) + 2.6 * u;
  const totalsBoxH =
    boxPad * 2 + totalRows.length * totalRowH + notes.length * noteRowH + 2 * u + grandRowH;
  fill(doc, LIGHT_BG);
  doc.roundedRect(innerX, y, innerW, totalsBoxH, 1.6 * u, 1.6 * u, 'F');

  let ty = y + boxPad;
  totalRows.forEach((row) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.bold);
    ink(doc, NAVY);
    doc.text(row.label, innerX + 2 * u, ty + lineMm(fs.bold) * 0.85);
    doc.text(row.value, innerX + innerW - 2 * u, ty + lineMm(fs.bold) * 0.85, {
      align: 'right',
    });
    ty += totalRowH;
  });

  notes.forEach((note) => {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(fs.small);
    ink(doc, MUTED);
    doc.text(note, innerX + 2 * u, ty + lineMm(fs.small) * 0.85, {
      maxWidth: innerW - 4 * u,
    });
    ty += noteRowH;
  });

  ty += 1 * u;
  draw(doc, NAVY);
  doc.setLineWidth(Math.max(0.2, 0.4 * u));
  doc.line(innerX + 2 * u, ty, innerX + innerW - 2 * u, ty);
  ty += 2 * u;

  // Grand total row
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.grand);
  ink(doc, NAVY);
  doc.text('Total:', innerX + 2 * u, ty + lineMm(fs.grand) * 0.72);
  const pillW = (innerW - 4 * u) * 0.42;
  const pillH = lineMm(fs.grand) + 1.4 * u;
  fill(doc, NAVY);
  doc.roundedRect(innerX + innerW - 2 * u - pillW, ty, pillW, pillH, 1.2 * u, 1.2 * u, 'F');
  ink(doc, WHITE);
  doc.text(formatReceiptAmount(model.totals.totalMinor), innerX + innerW - 2 * u - pillW / 2, ty + pillH * 0.69, {
    align: 'center',
  });

  y += totalsBoxH + 2.6 * u;

  // --------------------------------------------------------------- Footer
  if (model.footerMessage) {
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(fs.thanks);
    ink(doc, NAVY);
    const thanksLh = lineMm(fs.thanks);
    doc.text(model.footerMessage, centerX, y + thanksLh * 0.72, { align: 'center' });
    const thanksW = doc.getTextWidth(model.footerMessage);
    const lineY = y + thanksLh * 0.42;
    draw(doc, NAVY);
    doc.setLineWidth(Math.max(0.2, 0.32 * u));
    if (centerX - thanksW / 2 - 2.5 * u > innerX + 1 * u) {
      doc.line(innerX + 1 * u, lineY, centerX - thanksW / 2 - 2.5 * u, lineY);
    }
    if (innerX + innerW - 1 * u > centerX + thanksW / 2 + 2.5 * u) {
      doc.line(centerX + thanksW / 2 + 2.5 * u, lineY, innerX + innerW - 1 * u, lineY);
    }
    y += thanksLh + 0.8 * u;
  }
  if (model.footerSubmessage) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(fs.regular);
    ink(doc, NAVY);
    doc.text(model.footerSubmessage, centerX, y + regularLh * 0.72, { align: 'center' });
    y += regularLh + 1.2 * u;
  }

  // Barcode
  const segments = buildBarcodeSegments(model.receiptNumber);
  const totalUnits = segments.reduce((sum, seg) => sum + seg.width, 0);
  const barcodeW = Math.min(innerW * 0.72, 48 * u);
  const barcodeH = 9.5 * u;
  const unitW = barcodeW / totalUnits;
  let bx = centerX - barcodeW / 2;
  const barcodeY = y;
  fill(doc, NAVY);
  segments.forEach((seg) => {
    if (seg.bar) {
      doc.rect(bx, barcodeY, Math.max(0.12, seg.width * unitW * 0.74), barcodeH, 'F');
    }
    bx += seg.width * unitW;
  });
  y += barcodeH + 1.5 * u;

  // Reserved space for the bottom wave decoration + padding
  return y + 6.5 * u + 3.2 * u + margin;
}

function drawReceiptFrame(
  doc: jsPDF,
  format: ReceiptFormat,
  pageWidth: number,
  margin: number,
  pageHeight: number
): void {
  const layout = makeLayout(format, pageWidth, margin);
  const { x0, contentWidth, u } = layout;
  const y0 = margin;
  const h = pageHeight - margin * 2;
  const radius = Math.min(4 * u, 5);
  const inset = 0.35 * u;

  // Bottom decorative waves (inside border)
  fill(doc, WAVE_LIGHT);
  doc.roundedRect(
    x0 + inset + 1.1 * u,
    y0 + h - 5.2 * u,
    contentWidth - inset * 2 - 2.2 * u,
    1.5 * u,
    0.75 * u,
    0.75 * u,
    'F'
  );
  fill(doc, WAVE_DARK);
  doc.roundedRect(
    x0 + inset + 0.5 * u,
    y0 + h - 3.4 * u,
    contentWidth - inset * 2 - 1 * u,
    2.1 * u,
    0.9 * u,
    0.9 * u,
    'F'
  );

  draw(doc, NAVY);
  doc.setLineWidth(Math.max(0.3, 0.5 * u));
  doc.roundedRect(x0, y0, contentWidth, h, radius, radius, 'S');
}

export function getPdfPageDimensions(format: ReceiptFormat): { width: number; margin: number } {
  if (format === '58mm') return { width: 58, margin: 2 };
  if (format === '80mm') return { width: 80, margin: 3 };
  return { width: 210, margin: 12 };
}

export function buildReceiptPdf(model: ReceiptModel, format: ReceiptFormat = '80mm'): jsPDF {
  const { width: pageWidth, margin } = getPdfPageDimensions(format);
  const layout = makeLayout(format, pageWidth, margin);

  // Probe pass on a tall page to measure the exact content height
  const probe = new jsPDF({ unit: 'mm', format: [pageWidth, 600], orientation: 'portrait' });
  const measuredHeight = drawReceiptContent(probe, model, layout);
  const finalHeight = format === 'standard' ? Math.max(297, measuredHeight) : measuredHeight;

  const doc = new jsPDF({
    unit: 'mm',
    format: [pageWidth, finalHeight],
    orientation: 'portrait',
  });
  drawReceiptContent(doc, model, layout);
  drawReceiptFrame(doc, format, pageWidth, margin, finalHeight);
  doc.setProperties({
    title: `Receipt ${model.receiptNumber}`,
    subject: `Customer receipt - ${model.storeName}`,
    creator: 'Grocery Store Manager',
  });
  return doc;
}

export function receiptPdfFilename(receiptNumber: string): string {
  const safe = (receiptNumber || 'receipt').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '');
  return `receipt-${safe || 'receipt'}.pdf`;
}

export function downloadReceiptPdf(model: ReceiptModel, format: ReceiptFormat = '80mm'): void {
  const doc = buildReceiptPdf(model, format);
  doc.save(receiptPdfFilename(model.receiptNumber));
}

export function receiptFormatPrintsA4(format: ReceiptFormat): boolean {
  return getReceiptFormatOption(format).id === 'standard';
}
