import { test, expect } from '@playwright/test';
import { seed, open, reload, view, invoiceField, editor, openInvoice, openPanel, readStore, KEYS, sample } from './helpers.js';

test.describe('Abrechnung', () => {
  test('neue Abrechnung: Rechnungsnummer und Datum werden vorgeschlagen', async ({ page }) => {
    await seed(page, { invoices: [] });
    await open(page);
    await page.locator('#btn-hub-new-invoice').click();
    await expect(view(page, 'invoice-meta')).toBeVisible();
    await expect(invoiceField(page, 'nummer')).toHaveValue(/^\d{4}-\d{3}$/);
    await expect(invoiceField(page, 'datum')).not.toHaveValue('');

    await view(page, 'invoice-meta').locator('.back').click();
    await expect(view(page, 'invoice')).toBeVisible();
    await expect(page.locator('#pt-invoice')).toContainText(await invoiceField(page, 'nummer').inputValue());
    expect(await readStore(page, KEYS.invoices)).toHaveLength(1);
  });

  test('Navigation: Übersicht → Abrechnung → Panel und mit Esc wieder zurück', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-meta');
    await page.keyboard.press('Escape');
    await expect(view(page, 'invoice')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(view(page, 'hub')).toBeVisible();
  });

  test('Beträge: Stunden × Stundensatz ergibt Netto, USt. und Brutto werden berechnet', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');
    await invoiceField(page, 'stunden').fill('10');
    await invoiceField(page, 'stundensatz').fill('85');
    await expect(invoiceField(page, 'netto')).toHaveValue('850.00');
    const totals = page.locator('#totals');
    await expect(totals).toContainText('850,00 €');
    await expect(totals).toContainText('161,50 €');
    await expect(totals).toContainText('1.011,50 €');
  });

  test('Leistungsumfang mit Text und Tabelle wird gespeichert und nach Neuladen geladen', async ({ page }) => {
    await seed(page, { invoices: [{ ...sample.invoice, scopeHtml: '' }] });
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');
    await editor(page).click();
    await page.keyboard.type('Workshop mit dem Team');
    await page.locator('#editor-toolbar button[title^="Tabelle einfügen"]').click();
    await page.keyboard.type('Datum');
    await expect(editor(page).locator('table')).toHaveCount(1);
    await view(page, 'invoice-scope').locator('[data-save-close="invoice"]').click();
    await expect(view(page, 'invoice')).toBeVisible();

    const stored = (await readStore(page, KEYS.invoices))[0].scopeHtml;
    expect(stored).toContain('Workshop mit dem Team');
    expect(stored).toContain('<table');

    await reload(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');
    await expect(editor(page)).toContainText('Workshop mit dem Team');
    await expect(editor(page).locator('th').first()).toContainText('Datum');
  });

  test('Duplizieren über das ⋯-Menü legt eine Kopie mit neuer Nummer an', async ({ page }) => {
    await seed(page);
    await open(page);
    await page.locator('#invoice-list .li-more').first().click();
    await page.locator('.menu .menu-item', { hasText: 'Duplizieren' }).click();
    await expect(view(page, 'invoice')).toBeVisible();
    const invoices = await readStore(page, KEYS.invoices);
    expect(invoices).toHaveLength(2);
    expect(new Set(invoices.map((i) => i.nummer)).size).toBe(2);
    expect(invoices[1].scopeHtml).toBe(sample.invoice.scopeHtml);
  });

  test('Abrechnung löschen fragt im Dialog nach', async ({ page }) => {
    await seed(page, { invoices: [sample.invoice, { ...sample.invoice, id: 'i2', nummer: '2026-002' }] });
    await open(page);
    await openInvoice(page, 'i2');
    await page.locator('#btn-delete-invoice').click();
    await expect(page.locator('#dlg-confirm')).toContainText('2026-002');
    await page.locator('#confirm-cancel').click();
    expect(await readStore(page, KEYS.invoices)).toHaveLength(2);

    await page.locator('#btn-delete-invoice').click();
    await page.locator('#confirm-ok').click();
    await expect(view(page, 'hub')).toBeVisible();
    const invoices = await readStore(page, KEYS.invoices);
    expect(invoices.map((i) => i.nummer)).toEqual(['2026-001']);
  });
});
