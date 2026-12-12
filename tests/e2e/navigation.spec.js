import { test, expect } from '@playwright/test';
import { seed, open, view, openInvoice, openPanel, invoiceField, sample } from './helpers.js';

const visibleView = (page) => page.locator('.view:not([hidden])').getAttribute('data-view');

test.describe('Navigation mit Browser-Zurück/Vorwärts', () => {
  test('Zurück führt Ebene für Ebene zurück, ohne die Seite zu verlassen', async ({ page }) => {
    await seed(page);
    await open(page);
    const url = page.url();
    await openInvoice(page);
    await openPanel(page, 'invoice-meta');

    await page.goBack();
    await expect(view(page, 'invoice')).toBeVisible();
    await page.goBack();
    await expect(view(page, 'hub')).toBeVisible();
    expect(page.url()).toBe(url);

    await page.goForward();
    await expect(view(page, 'invoice')).toBeVisible();
    await page.goForward();
    await expect(view(page, 'invoice-meta')).toBeVisible();
  });

  test('App-Zurück und Browser-Vorwärts teilen sich dieselbe Spur', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');
    await view(page, 'invoice-scope').locator('[data-back]').click();
    await expect(view(page, 'invoice')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(view(page, 'hub')).toBeVisible();

    await page.goForward();
    await expect(view(page, 'invoice')).toBeVisible();
    await page.goForward();
    await expect(view(page, 'invoice-scope')).toBeVisible();
  });

  test('Wechsel der Abrechnung: Zurück kehrt zur vorherigen Abrechnung zurück', async ({ page }) => {
    await seed(page, { invoices: [sample.invoice, { ...sample.invoice, id: 'i2', nummer: '2026-002' }] });
    await open(page);
    await openInvoice(page, 'i1');
    await openPanel(page, 'invoice-meta');
    await page.locator('#invoice-list li', { hasText: '2026-002' }).click();
    await expect(invoiceField(page, 'nummer')).toHaveValue('2026-002');
    expect(await visibleView(page)).toBe('invoice-meta');

    await page.goBack();
    await expect(invoiceField(page, 'nummer')).toHaveValue('2026-001');
    expect(await visibleView(page)).toBe('invoice-meta');
  });

  test('ungespeicherte Änderungen: Abbrechen beim Zurück bleibt auf der Abrechnung', async ({ page }) => {
    await seed(page, { invoices: [sample.invoice, { ...sample.invoice, id: 'i2', nummer: '2026-002' }] });
    await open(page);
    await openInvoice(page, 'i1');
    await openPanel(page, 'invoice-meta');
    await page.locator('#invoice-list li', { hasText: '2026-002' }).click();
    await expect(invoiceField(page, 'nummer')).toHaveValue('2026-002');
    await invoiceField(page, 'nummer').fill('2026-002-geändert');

    page.removeAllListeners('dialog'); // Helper bestätigt sonst automatisch
    page.once('dialog', (d) => d.dismiss());
    await page.goBack();
    await expect(invoiceField(page, 'nummer')).toHaveValue('2026-002-geändert');
    expect(await visibleView(page)).toBe('invoice-meta');

    // danach funktioniert Zurück weiterhin (mit Bestätigung)
    page.once('dialog', (d) => d.accept());
    await page.goBack();
    await expect(invoiceField(page, 'nummer')).toHaveValue('2026-001');
  });

  test('Zurück schließt einen offenen Dialog und bleibt in der App', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-finish');
    await page.locator('#btn-check-invoice').click();
    await page.locator('#btn-open-downloads').click();
    await expect(page.locator('#dlg-downloads')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#dlg-downloads')).toBeHidden();
    await expect(view(page, 'invoice')).toBeVisible();
  });
});
