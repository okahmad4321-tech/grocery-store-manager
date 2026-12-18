import { useMemo } from 'react';
import {
  BadgePercent,
  CalendarDays,
  Calculator,
  Coins,
  FileText,
  MapPin,
  Percent,
  Phone,
  ReceiptText,
  Tag,
  User,
  Wallet,
} from 'lucide-react';
import {
  buildBarcodeSegments,
  formatReceiptAmount,
  type ReceiptFormat,
  type ReceiptModel,
} from '../domain/receipt';

function ReceiptCartGlyph() {
  return (
    <svg viewBox="0 0 96 96" className="receipt-cart" aria-hidden="true">
      <path
        d="M22 24h10l9 38h34l8-26H38"
        fill="none"
        stroke="#1c56a8"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="5" y1="30" x2="17" y2="30" stroke="#1c56a8" strokeWidth="6" strokeLinecap="round" />
      <line x1="9" y1="42" x2="17" y2="42" stroke="#1c56a8" strokeWidth="6" strokeLinecap="round" />
      <line x1="5" y1="54" x2="17" y2="54" stroke="#1c56a8" strokeWidth="6" strokeLinecap="round" />
      <line x1="47" y1="44" x2="47" y2="61" stroke="#1c56a8" strokeWidth="3.5" />
      <line x1="58" y1="44" x2="58" y2="61" stroke="#1c56a8" strokeWidth="3.5" />
      <line x1="69" y1="44" x2="69" y2="61" stroke="#1c56a8" strokeWidth="3.5" />
      <circle cx="46" cy="76" r="7" fill="#1c56a8" />
      <circle cx="68" cy="76" r="7" fill="#1c56a8" />
    </svg>
  );
}

function ReceiptBarcode({ value }: { value: string }) {
  const segments = useMemo(() => buildBarcodeSegments(value), [value]);
  const totalWidth = segments.reduce((sum, seg) => sum + seg.width, 0);
  let cursor = 0;
  const bars = segments.map((seg, idx) => {
    const x = cursor;
    cursor += seg.width;
    if (!seg.bar) return null;
    const tall = idx % 6 === 0;
    return (
      <rect
        key={idx}
        x={x}
        y={tall ? 0 : 3}
        width={Math.max(0.8, seg.width * 0.72)}
        height={tall ? 36 : 33}
        fill="#0f2357"
      />
    );
  });

  return (
    <svg
      className="receipt-barcode"
      viewBox={`0 0 ${Math.max(1, totalWidth)} 36`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Receipt barcode ${value}`}
    >
      {bars}
    </svg>
  );
}

export function ReceiptView({
  model,
  format = '80mm',
  className = '',
}: {
  model: ReceiptModel;
  format?: ReceiptFormat;
  className?: string;
}) {
  const infoCells = useMemo(() => {
    const cells: Array<{
      id: string;
      Icon: typeof MapPin;
      label: string;
      value: string;
    }> = [];

    if (model.address) {
      cells.push({ id: 'address', Icon: MapPin, label: 'Address', value: model.address });
    }
    if (model.phone) {
      cells.push({ id: 'phone', Icon: Phone, label: 'Tel', value: model.phone });
    }
    cells.push({
      id: 'date',
      Icon: CalendarDays,
      label: 'Date',
      value: model.timeLabel ? `${model.dateLabel} · ${model.timeLabel}` : model.dateLabel,
    });
    if (model.managerName) {
      cells.push({ id: 'manager', Icon: User, label: 'Manager', value: model.managerName });
    }
    cells.push({ id: 'receipt', Icon: ReceiptText, label: 'Receipt No', value: model.receiptNumber });
    cells.push({ id: 'currency', Icon: Coins, label: 'Currency', value: model.currencySymbol });
    if (model.taxEnabled && model.taxNumber) {
      cells.push({ id: 'tax-number', Icon: FileText, label: 'Tax No', value: model.taxNumber });
    }
    for (const field of model.additionalFields) {
      cells.push({ id: field.id, Icon: Tag, label: field.label, value: field.value });
    }
    return cells;
  }, [model]);

  const hasDiscountRow = model.totals.discountMinor > 0 || model.discountLabel.trim() !== '';
  const singleColumnInfo = format === '58mm' || infoCells.length === 1;

  return (
    <article
      className={`receipt-view receipt-format-${format} ${className}`.trim()}
      data-receipt-format={format}
      aria-label={`Customer receipt ${model.receiptNumber}`}
    >
      <div className="receipt-inner">
        {/* Header */}
        <header className="receipt-header">
          <div className="receipt-brand-mark">
            {model.logoDataUrl ? (
              <img
                src={model.logoDataUrl}
                alt={`${model.storeName} logo`}
                className="receipt-logo"
              />
            ) : (
              <ReceiptCartGlyph />
            )}
          </div>
          <div className="receipt-title-block">
            <h2 className="receipt-title">{model.headingTitle}</h2>
            {model.headingTagline && (
              <div className="receipt-tagline-row">
                <span className="receipt-tagline-line" />
                <span className="receipt-tagline">{model.headingTagline}</span>
                <span className="receipt-tagline-line" />
              </div>
            )}
          </div>
        </header>

        {model.storeName && <div className="receipt-storename">{model.storeName}</div>}

        {/* Store / sale info box */}
        <section
          className={`receipt-info-box ${singleColumnInfo ? 'receipt-info-single' : ''}`}
          aria-label="Store and receipt details"
        >
          {infoCells.map(({ id, Icon, label, value }) => (
            <div key={id} className="receipt-info-cell" data-testid={`receipt-info-${id}`}>
              <Icon className="receipt-info-icon" aria-hidden="true" />
              <div className="receipt-info-text">
                <div className="receipt-info-label">{label}:</div>
                <div className="receipt-info-value">{value}</div>
              </div>
            </div>
          ))}
        </section>

        <div className="receipt-dotted-divider" role="presentation" />

        {/* Product table */}
        <table className="receipt-table">
          <thead>
            <tr className="receipt-table-head">
              <th scope="col" className="receipt-col-index">
                #
              </th>
              <th scope="col" className="receipt-col-desc">
                Item Description
              </th>
              <th scope="col" className="receipt-col-price">
                Price
              </th>
            </tr>
          </thead>
          <tbody>
            {model.lines.map((line) => (
              <tr key={`${line.index}-${line.productName}`} className="receipt-row">
                <td className="receipt-col-index">{line.index}.</td>
                <td className="receipt-col-desc">
                  <div className="receipt-item-name">{line.productName}</div>
                  <div className="receipt-item-meta">
                    Qty {line.quantity} × {formatReceiptAmount(line.unitPriceMinor)}
                  </div>
                </td>
                <td className="receipt-col-price">{formatReceiptAmount(line.lineTotalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <section className="receipt-totals" aria-label="Receipt totals">
          <div className="receipt-total-row">
            <span className="receipt-total-label">
              <Calculator className="receipt-total-icon" aria-hidden="true" />
              Subtotal:
            </span>
            <span className="receipt-total-value">
              {formatReceiptAmount(model.totals.subtotalMinor)}
            </span>
          </div>

          {hasDiscountRow && (
            <div className="receipt-total-row">
              <span className="receipt-total-label">
                <BadgePercent className="receipt-total-icon" aria-hidden="true" />
                {model.discountLabel}:
              </span>
              <span className="receipt-total-value">
                {formatReceiptAmount(model.totals.discountMinor)}
              </span>
            </div>
          )}

          {model.taxEnabled && (
            <div className="receipt-total-row" data-testid="receipt-tax-row">
              <span className="receipt-total-label">
                <Percent className="receipt-total-icon" aria-hidden="true" />
                {model.taxLabelText}:
              </span>
              <span className="receipt-total-value">
                {formatReceiptAmount(model.totals.taxMinor)}
              </span>
            </div>
          )}

          {model.discountDetails && (
            <div className="receipt-total-note">Discount: {model.discountDetails}</div>
          )}
          {model.taxEnabled && model.taxRatePercent > 0 && (
            <div className="receipt-total-note">
              {model.taxLabel} is included in the displayed prices.
            </div>
          )}
          {model.note && <div className="receipt-total-note">Note: {model.note}</div>}

          <div className="receipt-total-divider" role="presentation" />

          <div className="receipt-grand-total">
            <span className="receipt-grand-label">
              <Wallet className="receipt-total-icon" aria-hidden="true" />
              Total:
            </span>
            <span className="receipt-grand-pill" aria-label={`Total ${model.currencySymbol} ${formatReceiptAmount(model.totals.totalMinor)}`}>
              {formatReceiptAmount(model.totals.totalMinor)}
            </span>
          </div>
        </section>

        {/* Thank you + barcode */}
        <footer className="receipt-footer">
          {model.footerMessage && (
            <div className="receipt-thanks-row">
              <span className="receipt-thanks-line" />
              <span className="receipt-thanks">{model.footerMessage}</span>
              <span className="receipt-thanks-line" />
            </div>
          )}
          {model.footerSubmessage && (
            <div className="receipt-thanks-sub">{model.footerSubmessage}</div>
          )}
          <div className="receipt-barcode-wrap">
            <ReceiptBarcode value={model.receiptNumber} />
          </div>
        </footer>
      </div>

      {/* Decorative bottom wave matching the reference artwork */}
      <svg
        className="receipt-wave"
        viewBox="0 0 400 42"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 20 C 70 36 140 8 230 20 C 310 31 355 26 400 12 L400 42 L0 42 Z"
          fill="#3f86e8"
        />
        <path
          d="M0 30 C 90 42 175 17 268 27 C 330 34 368 31 400 22 L400 42 L0 42 Z"
          fill="#16469d"
        />
      </svg>
    </article>
  );
}
