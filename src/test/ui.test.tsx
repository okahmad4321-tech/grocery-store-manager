import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppContent } from '../App';
import { StoreProvider } from '../context/StoreContext';
import { IndexedDBRepository } from '../repositories/IndexedDBRepository';

function renderAppWithFreshRepo() {
  const dbName = `ui_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const repo = new IndexedDBRepository(dbName);
  return render(
    <MemoryRouter initialEntries={['/']}>
      <StoreProvider repository={repo}>
        <AppContent />
      </StoreProvider>
    </MemoryRouter>
  );
}

describe('Grocery Store Manager UI flows', () => {
  it('shows first-run local workspace setup with empty inputs and no demo data or preview labels', async () => {
    renderAppWithFreshRepo();

    await screen.findByRole('heading', { name: /First-Run Workspace Setup/i });
    const usernameInput = screen.getByLabelText(/Workspace Username/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement;

    expect(usernameInput.value).toBe('');
    expect(passwordInput.value).toBe('');
    expect(screen.queryByText(/Local Preview Mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Demo Mode/i)).not.toBeInTheDocument();

    fireEvent.change(usernameInput, { target: { value: 'fresh_grocer' } });
    fireEvent.change(passwordInput, { target: { value: 'StorePass#2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'StorePass#2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Local Workspace/i }));

    await screen.findByRole('heading', { name: /Welcome to Grocery Store!/i });
    expect(screen.getByText(/Your local store workspace is ready/i)).toBeInTheDocument();

    // Navigate to Inventory and add a category + product
    fireEvent.click(screen.getByRole('link', { name: /Inventory/i }));
    await screen.findByRole('heading', { name: /Inventory Management/i });

    fireEvent.click(screen.getByRole('button', { name: /Add Product/i }));
    fireEvent.click(screen.getByRole('button', { name: /New Category/i }));
    fireEvent.change(screen.getByPlaceholderText('Category name'), { target: { value: 'Food' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Category/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Product Name/i), { target: { value: 'Rice' } });
    fireEvent.change(screen.getByLabelText(/Cost Price/i), { target: { value: '150' } });
    fireEvent.change(screen.getByLabelText(/Selling Price/i), { target: { value: '200' } });
    fireEvent.change(screen.getByLabelText(/Stock Quantity/i), { target: { value: '10' } });

    const submitButtons = screen.getAllByRole('button', { name: /Add Product/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await screen.findByText('Rice');
    expect(screen.getByText('Rs. 200')).toBeInTheDocument();

    // Navigate to Sales and complete a sale
    fireEvent.click(screen.getByRole('link', { name: /Sales/i }));
    await screen.findByRole('heading', { name: /Sales Management/i });
    fireEvent.click(screen.getByRole('button', { name: /Increase quantity of Rice/i }));
    fireEvent.click(screen.getByRole('button', { name: /Complete Sale/i }));

    await screen.findByText(/Sale Completed!/i);

    // Return to Dashboard and verify real KPI values
    fireEvent.click(screen.getByRole('link', { name: /Dashboard/i }));
    await screen.findByRole('heading', { name: /Welcome to Grocery Store!/i });
    expect(screen.getByText('Rs. 200')).toBeInTheDocument();
    expect(screen.getByText('Rs. 50')).toBeInTheDocument();
  });
});
