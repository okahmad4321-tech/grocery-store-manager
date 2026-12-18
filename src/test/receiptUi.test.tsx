import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppContent } from '../App';
import { StoreProvider } from '../context/StoreContext';
import { IndexedDBRepository } from '../repositories/IndexedDBRepository';

function renderAppWithFreshRepo() {
  const dbName = `receipt_ui_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const repo = new IndexedDBRepository(dbName);
  return render(
    <MemoryRouter initialEntries={['/']}>
      <StoreProvider repository={repo}>
        <AppContent />
      </StoreProvider>
    </MemoryRouter>
  );
}

async function createWorkspace() {
  await screen.findByRole('heading', { name: /First-Run Workspace Setup/i });
  fireEvent.change(screen.getByLabelText(/Workspace Username/i), {
    target: { value: 'receipt_owner' },
  });
  fireEvent.change(screen.getByLabelText(/^Password$/i), {
    target: { value: 'StorePass#2026' },
  });
  fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
    target: { value: 'StorePass#2026' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Create Local Workspace/i }));
  await screen.findByRole('heading', { name: /Welcome to Grocery Store!/i });
}

async function openInventory() {
  fireEvent.click(screen.getByRole('link', { name: /^Inventory$/i }));
  await screen.findByRole('heading', { name: /Inventory Management/i });
}

async function addProduct(input: {
  name: string;
  cost: number;
  selling: number;
  stock: number;
}) {
  const openButtons = screen.getAllByRole('button', { name: /^Add Product$/i });
  fireEvent.click(openButtons[0]);
  await screen.findByRole('heading', { name: 'Add New Product' });

  let select = screen.getByLabelText(/^Category/i) as HTMLSelectElement;
  let option = Array.from(select.options).find((o) => o.textContent?.trim() === 'Food');
  if (!option) {
    fireEvent.click(screen.getByRole('button', { name: /New Category/i }));
    fireEvent.change(screen.getByPlaceholderText('Category name'), { target: { value: 'Food' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));
    await waitFor(() => {
      const sel = screen.getByLabelText(/^Category/i) as HTMLSelectElement;
      expect(Array.from(sel.options).some((o) => o.textContent?.trim() === 'Food')).toBe(true);
    });
    select = screen.getByLabelText(/^Category/i) as HTMLSelectElement;
    option = Array.from(select.options).find((o) => o.textContent?.trim() === 'Food');
  }
  if (option && select.value !== option.value) {
    fireEvent.change(select, { target: { value: option.value } });
  }

  fireEvent.change(screen.getByLabelText(/^Product Name/i), { target: { value: input.name } });
  fireEvent.change(screen.getByLabelText(/^Cost Price/i), {
    target: { value: String(input.cost) },
  });
  fireEvent.change(screen.getByLabelText(/^Selling Price/i), {
    target: { value: String(input.selling) },
  });
  fireEvent.change(screen.getByLabelText(/^Stock Quantity/i), {
    target: { value: String(input.stock) },
  });

  const submitButtons = screen.getAllByRole('button', { name: /^Add Product$/i });
  fireEvent.click(submitButtons[submitButtons.length - 1]);
  await waitFor(() => {
    expect(screen.queryByRole('heading', { name: 'Add New Product' })).not.toBeInTheDocument();
  });
  await screen.findByText(input.name);
}

async function openSalesAndSell(productName: string, quantity = 1) {
  fireEvent.click(screen.getByRole('link', { name: /^Sales$/i }));
  await screen.findByRole('heading', { name: /Sales Management/i });
  for (let i = 0; i < quantity; i += 1) {
    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`Increase quantity of ${productName}`, 'i') })
    );
  }
  const completeButton = screen.getByRole('button', { name: /^Complete Sale$/i });
  await waitFor(() => expect(completeButton).not.toBeDisabled());
  fireEvent.click(completeButton);
  return screen.findByRole('dialog', { name: 'Customer Receipt' });
}

function setFileInput(input: HTMLElement, file: File) {
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  });
  fireEvent.change(input);
}

function captureDownload(run: () => void): { filename: string; text: () => Promise<string> } {
  const blobs: Blob[] = [];
  let filename = '';
  const createSpy = vi
    .spyOn(URL, 'createObjectURL')
    .mockImplementation((obj: Blob | MediaSource) => {
      blobs.push(obj as Blob);
      return 'blob:captured-download';
    });
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function capture(this: HTMLAnchorElement) {
      filename = this.download;
    });
  try {
    run();
  } finally {
    createSpy.mockRestore();
    clickSpy.mockRestore();
  }
  return {
    filename,
    text: async () => (blobs[0] ? blobs[0].text() : ''),
  };
}

describe('Customer receipt and Receipt Settings UI', () => {
  it(
    'auto-opens an accurate customer receipt after checkout with paper formats, print portal and close controls',
    async () => {
      renderAppWithFreshRepo();
      await createWorkspace();
      await openInventory();
      await addProduct({ name: 'Rice', cost: 150, selling: 200, stock: 10 });

      const dialog = await openSalesAndSell('Rice');
      await waitFor(() =>
        expect(screen.getByText(/Sale Completed!/i)).toBeInTheDocument()
      );

      // Receipt content: store header, items, quantities, prices, inclusive tax and grand total
      expect(within(dialog).getByRole('heading', { name: 'RECEIPT' })).toBeInTheDocument();
      expect(within(dialog).getByText('Your Trusted Store')).toBeInTheDocument();
      expect(within(dialog).getAllByText('Grocery Store').length).toBeGreaterThan(0);
      expect(within(dialog).getByText('Rice')).toBeInTheDocument();
      expect(within(dialog).getByText('Qty 1 × 200.00')).toBeInTheDocument();

      const taxRow = within(dialog).getByTestId('receipt-tax-row');
      expect(taxRow.textContent).toContain('VAT (16%):');
      expect(taxRow.textContent).toContain('27.59');
      expect(within(dialog).getByText('VAT is included in the displayed prices.')).toBeInTheDocument();
      expect(within(dialog).getByText('Subtotal:')).toBeInTheDocument();
      expect(within(dialog).getByText('Sale Discount:')).toBeInTheDocument();
      expect(within(dialog).getByText('Thank You!')).toBeInTheDocument();
      expect(within(dialog).getByText('Visit Again Soon')).toBeInTheDocument();
      expect(within(dialog).getByRole('img', { name: /Receipt barcode RCP-/ })).toBeInTheDocument();
      expect(dialog.querySelector('.receipt-grand-pill')?.textContent).toBe('200.00');

      // Line total, subtotal and grand total are all accurately displayed
      expect(within(dialog).getAllByText('200.00').length).toBeGreaterThanOrEqual(3);

      // Empty optional fields are hidden, required info cells are shown
      expect(within(dialog).getByTestId('receipt-info-date')).toBeInTheDocument();
      expect(within(dialog).getByTestId('receipt-info-receipt')).toBeInTheDocument();
      expect(within(dialog).getByTestId('receipt-info-currency')).toBeInTheDocument();
      expect(within(dialog).queryByTestId('receipt-info-address')).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId('receipt-info-phone')).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId('receipt-info-manager')).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId('receipt-info-tax-number')).not.toBeInTheDocument();

      // Print portal lives under <body>, only the receipt is rendered there, and @page uses 80mm paper
      expect(document.body.classList.contains('receipt-open')).toBe(true);
      const portal = document.querySelector('.receipt-print-portal');
      expect(portal).toBeTruthy();
      expect(portal?.querySelector('.receipt-view')).toBeTruthy();
      expect(document.querySelector('#root .receipt-print-portal')).toBeNull();
      expect(portal?.querySelector('style')?.textContent).toContain('@page { size: 80mm');
      expect(portal?.querySelector('style')?.textContent).toContain('margin: 3mm;');

      // 58mm and Standard paper formats reconfigure both preview and print portal
      fireEvent.click(within(dialog).getByRole('button', { name: '58mm' }));
      await waitFor(() => {
        expect(dialog.querySelector('.receipt-preview-stage .receipt-view')).toHaveClass(
          'receipt-format-58mm'
        );
        expect(document.querySelector('.receipt-print-portal .receipt-view')).toHaveClass(
          'receipt-format-58mm'
        );
        expect(document.querySelector('.receipt-print-portal style')?.textContent).toContain(
          '@page { size: 58mm'
        );
      });

      fireEvent.click(within(dialog).getByRole('button', { name: 'Standard' }));
      await waitFor(() => {
        expect(dialog.querySelector('.receipt-preview-stage .receipt-view')).toHaveClass(
          'receipt-format-standard'
        );
        expect(document.querySelector('.receipt-print-portal style')?.textContent).toBe(
          '@page { size: A4; margin: 10mm; }'
        );
      });

      // Print action delegates to the browser print dialog
      const printSpy = vi.fn();
      const originalPrint = window.print;
      window.print = printSpy;
      try {
        fireEvent.click(within(dialog).getByRole('button', { name: /Print Receipt/i }));
        expect(printSpy).toHaveBeenCalledTimes(1);
      } finally {
        window.print = originalPrint;
      }

      // Close button closes the modal and cleans up body/print state
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );
      expect(document.body.classList.contains('receipt-open')).toBe(false);
      expect(document.querySelector('.receipt-print-portal')).toBeNull();
      expect(screen.getByText(/Sale Completed!/i)).toBeInTheDocument();

      // Reopen from the completion card and close with Escape
      fireEvent.click(screen.getByRole('button', { name: /View \/ Print Receipt/i }));
      const reopened = await screen.findByRole('dialog', { name: 'Customer Receipt' });
      expect(reopened).toBeInTheDocument();
      expect(document.body.classList.contains('receipt-open')).toBe(true);
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );
      expect(document.body.classList.contains('receipt-open')).toBe(false);
    },
    20000
  );

  it(
    'animates KPI rings from the top, animates chart updates and navigates through dashboard shortcut cards',
    async () => {
      renderAppWithFreshRepo();
      await createWorkspace();
      await openInventory();
      await addProduct({ name: 'Tea', cost: 100, selling: 200, stock: 10 });
      await addProduct({ name: 'Sugar', cost: 50, selling: 100, stock: 2 });

      // One sale of Tea (qty 1): Total Sales 200, Total Profit 100
      const saleDialog = await openSalesAndSell('Tea');
      fireEvent.click(within(saleDialog).getByRole('button', { name: 'Close' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );

      fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
      await screen.findByRole('heading', { name: /Quick Shortcuts/i });

      // Six large shortcut cards target the correct pages
      const expectedShortcuts: Array<[string, RegExp]> = [
        ['/inventory', /Inventory Management/i],
        ['/sales', /Sales & Billing \(POS\)/i],
        ['/analytics', /Analytics & Insights/i],
        ['/reports', /Reports & Receipts/i],
        ['/receipt-settings', /Receipt Settings/i],
        ['/settings', /Settings & Backup/i],
      ];
      expectedShortcuts.forEach(([target, name]) => {
        const card = document.querySelector<HTMLButtonElement>(
          `button.dash-shortcut[data-target="${target}"]`
        );
        expect(card).toBeTruthy();
        expect(card).toHaveAccessibleName(name);
      });

      // Four animated circular KPI indicators, each rotated to start at 12 o'clock (clockwise)
      const rings = screen.getAllByRole('progressbar');
      expect(rings).toHaveLength(4);
      const ringByLabel = (label: string) =>
        screen.getByRole('progressbar', { name: `${label} circular indicator` });

      const circumference = 2 * Math.PI * 22;
      await waitFor(() => {
        expect(ringByLabel('Total Products')).toHaveAttribute('aria-valuenow', '100');
        expect(ringByLabel('Total Sales')).toHaveAttribute('aria-valuenow', '100');
        expect(ringByLabel('Total Profit')).toHaveAttribute('aria-valuenow', '50');
        expect(ringByLabel('Low Stock')).toHaveAttribute('aria-valuenow', '50');
      });

      await waitFor(() => {
        const offsetOf = (label: string) =>
          Number(
            ringByLabel(label)
              .querySelector('.kpi-ring-progress')
              ?.getAttribute('stroke-dashoffset')
          );
        expect(offsetOf('Total Products')).toBeCloseTo(0, 3);
        expect(offsetOf('Total Sales')).toBeCloseTo(0, 3);
        expect(offsetOf('Total Profit')).toBeCloseTo(circumference * 0.5, 3);
        expect(offsetOf('Low Stock')).toBeCloseTo(circumference * 0.5, 3);
      });

      rings.forEach((ring) => {
        expect(ring.querySelector('svg')).toHaveClass('-rotate-90');
        expect(ring.querySelector('.kpi-ring-progress')).toHaveAttribute(
          'stroke-dasharray',
          String(circumference)
        );
        expect(ring.textContent).toMatch(/\d+%/);
      });

      // KPI cards keep their real values alongside the rings
      expect(screen.getAllByText('Rs. 200').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Rs. 100').length).toBeGreaterThan(0);

      // Sales overview chart is present with animated line, area and points
      const weekChart = screen.getByRole('img', { name: 'Sales overview chart for week' });
      expect(weekChart.querySelector('.chart-line-anim')).toHaveAttribute('pathLength', '1');
      expect(weekChart.querySelector('.chart-area-anim')).toBeTruthy();
      expect(weekChart.querySelectorAll('.chart-point-anim').length).toBeGreaterThan(0);

      // Switching timeframe remounts the chart so its draw animation replays
      fireEvent.change(screen.getByLabelText(/Sales overview timeframe/i), {
        target: { value: 'month' },
      });
      const monthChart = await screen.findByRole('img', {
        name: 'Sales overview chart for month',
      });
      expect(monthChart).not.toBe(weekChart);
      expect(monthChart.querySelector('.chart-line-anim')).toBeTruthy();
      expect(screen.queryByRole('img', { name: 'Sales overview chart for week' })).toBeNull();

      // Stock overview donut keeps its three colors and animates its arcs in
      const donut = screen.getByTestId('stock-donut');
      const donutCircles = Array.from(donut.querySelectorAll('circle'));
      expect(donutCircles.some((c) => c.getAttribute('stroke') === '#00C878')).toBe(true);
      expect(donutCircles.some((c) => c.getAttribute('stroke') === '#2563EB')).toBe(true);
      expect(donutCircles.some((c) => c.getAttribute('stroke') === '#FF9F1A')).toBe(true);

      // Shortcut cards navigate to their pages
      const reportsShortcut = document.querySelector<HTMLButtonElement>(
        'button.dash-shortcut[data-target="/reports"]'
      );
      fireEvent.click(reportsShortcut!);
      await screen.findByRole('heading', { name: /Reports & Receipts/i });
      expect(screen.getByRole('button', { name: /^View receipt RCP-/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
      await screen.findByRole('heading', { name: /Quick Shortcuts/i });
      const receiptSettingsShortcut = document.querySelector<HTMLButtonElement>(
        'button.dash-shortcut[data-target="/receipt-settings"]'
      );
      fireEvent.click(receiptSettingsShortcut!);
      await screen.findByRole('heading', { name: /^Receipt Settings$/i });
      expect(screen.getByText('Live Receipt Preview')).toBeInTheDocument();
    },
    20000
  );

  it(
    'saves, previews, resets, exports and imports receipt settings and hides empty optional fields',
    async () => {
      renderAppWithFreshRepo();
      await createWorkspace();
      await openInventory();
      await addProduct({ name: 'Green Tea', cost: 100, selling: 150, stock: 10 });

      // First sale with defaults: 2 x 150.00 = 300.00, VAT (16%) inclusive = 41.38
      const firstDialog = await openSalesAndSell('Green Tea', 2);
      const grandPill = firstDialog.querySelector('.receipt-grand-pill');
      expect(grandPill?.textContent).toBe('300.00');
      expect(within(firstDialog).getByTestId('receipt-tax-row').textContent).toContain('41.38');
      fireEvent.click(within(firstDialog).getByRole('button', { name: 'Close' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );

      // Reach Receipt Settings from a dashboard shortcut
      fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
      await screen.findByRole('heading', { name: /Quick Shortcuts/i });
      fireEvent.click(
        document.querySelector<HTMLButtonElement>(
          'button.dash-shortcut[data-target="/receipt-settings"]'
        )!
      );
      await screen.findByRole('heading', { name: /^Receipt Settings$/i });

      const previewLabels = () =>
        Array.from(document.querySelectorAll('.receipt-view .receipt-info-label')).map(
          (el) => el.textContent
        );
      const previewEl = () => document.querySelector<HTMLElement>('.receipt-view')!;

      // Default preview: latest sale appears, empty optional fields are hidden
      expect(within(previewEl()).getByText('Green Tea')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Qty 2 × 150.00')).toBeInTheDocument();
      expect(within(previewEl()).getByRole('heading', { name: 'RECEIPT' })).toBeInTheDocument();
      expect(previewLabels()).toEqual(['Date:', 'Receipt No:', 'Currency:']);
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain(
        'VAT (16%):'
      );
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain('41.38');

      // Fill the receipt settings form (live preview updates before saving)
      fireEvent.change(screen.getByLabelText(/^Store Name$/i), { target: { value: 'Ali Mart' } });
      fireEvent.change(screen.getByLabelText(/^Manager Name$/i), {
        target: { value: 'Ali Khan' },
      });
      fireEvent.change(screen.getByLabelText(/^Phone Number$/i), {
        target: { value: '555-0100' },
      });
      fireEvent.change(screen.getByLabelText(/^Store Address$/i), {
        target: { value: '12 Market Road, Springfield' },
      });
      fireEvent.change(screen.getByLabelText(/^Receipt Heading$/i), {
        target: { value: 'INVOICE' },
      });
      fireEvent.change(screen.getByLabelText(/^Heading Tagline$/i), {
        target: { value: 'Fresh Daily' },
      });
      fireEvent.change(screen.getByLabelText(/^Footer Message$/i), {
        target: { value: 'Thanks for shopping!' },
      });
      fireEvent.change(screen.getByLabelText(/^Footer Submessage$/i), {
        target: { value: 'Come Back Soon' },
      });
      fireEvent.change(screen.getByLabelText(/^Discount Details$/i), {
        target: { value: 'Loyalty member 5%' },
      });
      fireEvent.change(screen.getByLabelText(/^Tax Label$/i), { target: { value: 'GST' } });
      fireEvent.change(screen.getByLabelText(/^Tax Rate \(%\)$/i), { target: { value: '5' } });
      fireEvent.change(screen.getByLabelText(/^Tax Registration Number$/i), {
        target: { value: 'TAX-7788' },
      });

      // Add one complete additional field, one with an empty value and one fully empty
      const addFieldButton = screen.getByRole('button', { name: /Add Additional Field/i });
      fireEvent.click(addFieldButton);
      fireEvent.change(screen.getByLabelText(/Field 1 Label/i), { target: { value: 'Branch' } });
      fireEvent.change(screen.getByLabelText(/Field 1 Value/i), { target: { value: 'Downtown' } });
      fireEvent.click(addFieldButton);
      fireEvent.change(screen.getByLabelText(/Field 2 Label/i), { target: { value: 'Cashier' } });
      fireEvent.click(addFieldButton);

      // Preview reflects unsaved edits and hides incomplete additional fields
      await waitFor(() => {
        expect(within(previewEl()).getByRole('heading', { name: 'INVOICE' })).toBeInTheDocument();
      });
      expect(within(previewEl()).getByText('Fresh Daily')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Ali Mart')).toBeInTheDocument();
      expect(within(previewEl()).getByText('12 Market Road, Springfield')).toBeInTheDocument();
      expect(within(previewEl()).getByText('555-0100')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Ali Khan')).toBeInTheDocument();
      expect(within(previewEl()).getByText('TAX-7788')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Downtown')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Thanks for shopping!')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Come Back Soon')).toBeInTheDocument();
      expect(within(previewEl()).getByText('Loyalty member 5%', { exact: false })).toBeInTheDocument();
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain('GST (5%):');
      // 300.00 * 5 / 105 = 14.2857 -> 14.29
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain('14.29');
      expect(within(previewEl()).getByText('GST is included in the displayed prices.')).toBeInTheDocument();
      expect(previewLabels()).toEqual([
        'Address:',
        'Tel:',
        'Date:',
        'Manager:',
        'Receipt No:',
        'Currency:',
        'Tax No:',
        'Branch:',
      ]);
      expect(within(previewEl()).queryByText('Cashier')).not.toBeInTheDocument();

      // Save settings
      fireEvent.click(screen.getByRole('button', { name: /Save Receipt Settings/i }));
      await screen.findByText(/Receipt settings saved/i);

      // Store name is kept in sync with workspace store preferences
      fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
      await screen.findByRole('heading', { name: /Welcome to Ali Mart!/i });
      fireEvent.click(screen.getByRole('link', { name: /^Settings$/i }));
      await screen.findByRole('heading', { name: /Settings & Backup/i });
      expect(screen.getByLabelText(/Store Display Name/i)).toHaveValue('Ali Mart');

      // Next sale receipt automatically uses the saved settings and hides empty fields
      const secondDialog = await openSalesAndSell('Green Tea');
      expect(within(secondDialog).getByRole('heading', { name: 'INVOICE' })).toBeInTheDocument();
      expect(within(secondDialog).getByText('Fresh Daily')).toBeInTheDocument();
      expect(within(secondDialog).getByText('Ali Mart')).toBeInTheDocument();
      expect(within(secondDialog).getByText('12 Market Road, Springfield')).toBeInTheDocument();
      expect(within(secondDialog).getByText('555-0100')).toBeInTheDocument();
      expect(within(secondDialog).getByText('Ali Khan')).toBeInTheDocument();
      expect(within(secondDialog).getByText('TAX-7788')).toBeInTheDocument();
      expect(within(secondDialog).getByText('Downtown')).toBeInTheDocument();
      expect(within(secondDialog).getByText('Thanks for shopping!')).toBeInTheDocument();
      expect(within(secondDialog).getByText('Come Back Soon')).toBeInTheDocument();
      // 150.00 * 5 / 105 = 7.1428 -> 7.14
      expect(within(secondDialog).getByTestId('receipt-tax-row').textContent).toContain('GST (5%):');
      expect(within(secondDialog).getByTestId('receipt-tax-row').textContent).toContain('7.14');
      expect(secondDialog.querySelector('.receipt-grand-pill')?.textContent).toBe('150.00');
      expect(within(secondDialog).queryByText('Cashier')).not.toBeInTheDocument();
      expect(within(secondDialog).queryByTestId('receipt-info-address')).toBeInTheDocument();

      // Sales page also exposes a direct link to Receipt Settings
      fireEvent.click(within(secondDialog).getByRole('button', { name: 'Close' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );
      fireEvent.click(screen.getByRole('link', { name: /Configure Receipt/i }));
      await screen.findByRole('heading', { name: /^Receipt Settings$/i });

      // Receipt settings form is populated with the persisted saved values
      expect(screen.getByLabelText(/^Store Name$/i)).toHaveValue('Ali Mart');
      expect(screen.getByLabelText(/^Manager Name$/i)).toHaveValue('Ali Khan');
      expect(screen.getByLabelText(/^Store Address$/i)).toHaveValue('12 Market Road, Springfield');
      expect(screen.getByLabelText(/^Tax Registration Number$/i)).toHaveValue('TAX-7788');
      expect(screen.getByLabelText(/Field 1 Value/i)).toHaveValue('Downtown');

      // Export JSON and CSV
      const jsonDownload = captureDownload(() => {
        fireEvent.click(screen.getByRole('button', { name: /Export JSON/i }));
      });
      expect(jsonDownload.filename).toBe('receipt-settings.json');
      const jsonText = await jsonDownload.text();
      const exportedJson = JSON.parse(jsonText) as Record<string, unknown>;
      expect(exportedJson.storeName).toBe('Ali Mart');
      expect(exportedJson.address).toBe('12 Market Road, Springfield');
      expect(exportedJson.taxLabel).toBe('GST');
      expect(exportedJson.taxRatePercent).toBe(5);
      expect(exportedJson.additionalFields).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ label: 'Branch', value: 'Downtown' }),
        ])
      );
      // Only fields with values are exported in the CSV
      expect(jsonText).toContain('Thanks for shopping!');
      await screen.findByText(/exported as JSON/i);

      const csvDownload = captureDownload(() => {
        fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
      });
      expect(csvDownload.filename).toBe('receipt-settings.csv');
      const csvText = await csvDownload.text();
      expect(csvText.split(/\r?\n/)[0]).toBe('field,value');
      expect(csvText).toContain('storeName,Ali Mart');
      expect(csvText).toContain('taxLabel,GST');
      expect(csvText).toContain('additionalField.Branch,Downtown');
      // A named field with an empty value is kept for round-tripping, while blank rows are dropped
      expect(csvText).toContain('additionalField.Cashier,');
      expect(csvText.split(/\r?\n/).filter((line) => line.startsWith('additionalField.'))).toHaveLength(2);
      await screen.findByText(/exported as CSV/i);

      // Reset to defaults keeps the current workspace store name and clears custom content
      fireEvent.click(screen.getByRole('button', { name: /Reset Receipt Settings/i }));
      await screen.findByText(/reset to defaults/i);
      await waitFor(() => {
        expect(within(previewEl()).getByRole('heading', { name: 'RECEIPT' })).toBeInTheDocument();
      });
      expect(screen.getByLabelText(/^Manager Name$/i)).toHaveValue('');
      expect(screen.getByLabelText(/^Phone Number$/i)).toHaveValue('');
      expect(within(previewEl()).getByText('Ali Mart')).toBeInTheDocument();
      expect(previewLabels()).toEqual(['Date:', 'Receipt No:', 'Currency:']);
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain(
        'VAT (16%):'
      );
      expect(within(previewEl()).queryByText('Downtown')).not.toBeInTheDocument();

      // Import the previously exported JSON settings
      const importInput = screen.getByLabelText(/Import receipt settings file/i);
      setFileInput(
        importInput,
        new File([jsonText], 'receipt-settings.json', { type: 'application/json' })
      );
      await screen.findByText(/JSON receipt settings imported and saved/i);
      await waitFor(() => {
        expect(screen.getByLabelText(/^Manager Name$/i)).toHaveValue('Ali Khan');
      });
      expect(screen.getByLabelText(/^Store Address$/i)).toHaveValue('12 Market Road, Springfield');
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain('GST (5%):');
      expect(within(previewEl()).getByText('Downtown')).toBeInTheDocument();

      // Import CSV rows (and hide optional fields that are absent from the CSV)
      const csvImport = [
        'field,value',
        'storeName,Corner Mart',
        'phone,555-0199',
        'taxEnabled,true',
        'taxLabel,Sales Tax',
        'taxRatePercent,10',
        'additionalField.Branch,Old Town',
      ].join('\n');
      setFileInput(
        importInput,
        new File([csvImport], 'receipt-settings.csv', { type: 'text/csv' })
      );
      await screen.findByText(/CSV receipt settings imported and saved/i);
      await waitFor(() => {
        expect(screen.getByLabelText(/^Phone Number$/i)).toHaveValue('555-0199');
      });
      expect(screen.getByLabelText(/^Store Name$/i)).toHaveValue('Corner Mart');
      expect(screen.getByLabelText(/^Manager Name$/i)).toHaveValue('');
      expect(screen.getByLabelText(/^Store Address$/i)).toHaveValue('');
      await waitFor(() => {
        expect(within(previewEl()).getByText('Corner Mart')).toBeInTheDocument();
      });
      expect(previewLabels()).toEqual(['Tel:', 'Date:', 'Receipt No:', 'Currency:', 'Branch:']);
      expect(within(previewEl()).getByText('Old Town')).toBeInTheDocument();
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain(
        'Sales Tax (10%):'
      );
      // 150.00 * 10 / 110 = 13.636 -> 13.64
      expect(within(previewEl()).getByTestId('receipt-tax-row').textContent).toContain('13.64');

      // Invalid import shows an error and leaves the current settings intact
      setFileInput(
        importInput,
        new File(['{"foo":"bar"}'], 'bad.json', { type: 'application/json' })
      );
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(/Unrecognized receipt settings JSON file/i);
      expect(screen.getByLabelText(/^Store Name$/i)).toHaveValue('Corner Mart');
    },
    30000
  );

  it(
    'uploads, validates, persists and removes a custom store logo on receipts',
    async () => {
      renderAppWithFreshRepo();
      await createWorkspace();
      await openInventory();
      await addProduct({ name: 'Milk', cost: 40, selling: 60, stock: 10 });

      const dialog = await openSalesAndSell('Milk');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Customer Receipt' })).not.toBeInTheDocument()
      );

      fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
      await screen.findByRole('heading', { name: /Quick Shortcuts/i });
      fireEvent.click(
        document.querySelector<HTMLButtonElement>(
          'button.dash-shortcut[data-target="/receipt-settings"]'
        )!
      );
      await screen.findByRole('heading', { name: /^Receipt Settings$/i });

      const preview = () => document.querySelector<HTMLElement>('.receipt-view')!;
      expect(preview().querySelector('.receipt-cart')).toBeTruthy();
      expect(preview().querySelector('.receipt-logo')).toBeNull();

      const logoInput = screen.getByLabelText(/Upload store logo file/i);

      // Non-image files are rejected without changing the logo
      setFileInput(logoInput, new File(['not an image'], 'notes.txt', { type: 'text/plain' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Choose an image file/i);
      expect(preview().querySelector('.receipt-logo')).toBeNull();

      // Upload a PNG logo: live preview swaps the cart mark for the uploaded image
      const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      setFileInput(logoInput, new File([pngBytes], 'logo.png', { type: 'image/png' }));
      await screen.findByText(/Logo loaded/i);
      const logoImg = preview().querySelector<HTMLImageElement>('.receipt-logo');
      expect(logoImg).toBeTruthy();
      expect(logoImg?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
      expect(logoImg?.getAttribute('alt')).toBe('Grocery Store logo');
      expect(preview().querySelector('.receipt-cart')).toBeNull();

      // Save, then verify the logo appears on the receipt opened from Reports
      fireEvent.click(screen.getByRole('button', { name: /Save Receipt Settings/i }));
      await screen.findByText(/Receipt settings saved/i);

      fireEvent.click(screen.getByRole('link', { name: /^Reports$/i }));
      await screen.findByRole('heading', { name: /Reports & Receipts/i });
      fireEvent.click(screen.getByRole('button', { name: /^View receipt RCP-/i }));
      const receiptDialog = await screen.findByRole('dialog', { name: 'Customer Receipt' });
      expect(
        receiptDialog.querySelector('.receipt-preview-stage .receipt-logo')
      ).toBeTruthy();
      expect(receiptDialog.querySelector('.receipt-preview-stage .receipt-cart')).toBeNull();
      expect(
        document.querySelector('.receipt-print-portal .receipt-logo')
      ).toBeTruthy();

      // Remove the logo from the form, save, and confirm the cart mark returns on receipts
      fireEvent.click(screen.getByRole('link', { name: /^Receipt Settings$/i }));
      await screen.findByRole('heading', { name: /^Receipt Settings$/i });
      fireEvent.click(screen.getByRole('button', { name: /Remove Logo/i }));
      await screen.findByText(/Logo removed/i);
      expect(preview().querySelector('.receipt-logo')).toBeNull();
      expect(preview().querySelector('.receipt-cart')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Save Receipt Settings/i }));
      await screen.findByText(/Receipt settings saved/i);

      fireEvent.click(screen.getByRole('link', { name: /^Reports$/i }));
      await screen.findByRole('heading', { name: /Reports & Receipts/i });
      fireEvent.click(screen.getByRole('button', { name: /^View receipt RCP-/i }));
      const secondDialog = await screen.findByRole('dialog', { name: 'Customer Receipt' });
      expect(secondDialog.querySelector('.receipt-preview-stage .receipt-logo')).toBeNull();
      expect(secondDialog.querySelector('.receipt-preview-stage .receipt-cart')).toBeTruthy();
    },
    20000
  );
});
