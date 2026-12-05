import { test, expect } from '@playwright/test';
import { seed, open, view, preview, invoiceField, openInvoice, openPanel, sample } from './helpers.js';

test.describe('Vorschau', () => {
  test('zeigt eine A4-Seite mit den Daten aus Stammdaten und Abrechnung', async ({ page }) => {
    await seed(page);
    await open(page);
    const pages = preview(page).locator('.rt-page');
    await expect(pages).toHaveCount(1);
    const box = await pages.first().boundingBox();
    expect(box.height / box.width).toBeCloseTo(297 / 210, 1);
    await expect(preview(page)).toContainText('Max Mustermann');
    await expect(preview(page)).toContainText('Beispiel GmbH');
    await expect(preview(page)).toContainText('2026-001');
    await expect(preview(page)).toContainText('Beratung und Konzeption');
    await expect(preview(page)).toContainText('535,50 €'); // 450 € + 19 %
    await expect(page.locator('#preview-status')).toHaveText(/1 Seite/);
  });

  test('optionale Zeilen: Projektname nur mit Haken, Leistungszeitraum nur wenn eingetragen', async ({ page }) => {
    await seed(page);
    await open(page);
    await expect(preview(page)).toContainText('Rechnungsdatum');
    await expect(preview(page)).not.toContainText('Leistungszeitraum');
    await expect(preview(page)).not.toContainText('Website-Relaunch');

    await page.locator('.tile[data-open="project"]').click();
    await page.locator('#form-project [name="projektAufRechnung"]').check();
    await view(page, 'project').locator('[data-save-close="project"]').click();
    await openInvoice(page);
    await openPanel(page, 'invoice-meta');
    await invoiceField(page, 'von').fill('2026-11-01');
    await invoiceField(page, 'bis').fill('2026-11-30');

    await expect(preview(page)).toContainText('Leistungszeitraum');
    await expect(preview(page)).toContainText('01.11.2026 – 30.11.2026');
    await expect(preview(page)).toContainText('Website-Relaunch');
  });

  test('langer Leistungsumfang wird auf mehrere A4-Seiten verteilt', async ({ page }) => {
    const rows = Array.from({ length: 60 }, (_, i) => `<tr><td><p>${i + 1}</p></td><td><p>Tätigkeit ${i + 1}</p></td></tr>`).join('');
    await seed(page, { invoices: [{ ...sample.invoice, scopeHtml: `<table><tbody>${rows}</tbody></table>` }] });
    await open(page);
    await expect(preview(page).locator('.rt-page')).not.toHaveCount(1);
    expect(await preview(page).locator('.rt-page').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#preview-status')).toHaveText(/\d+ Seiten/);
    await expect(preview(page).locator('.rt-page-label').first()).toHaveText(/Seite 1 von \d+/);
  });

  test('Wechsel der Abrechnung: Vorschau blendet kurz aus und zeigt dann die neue Rechnung', async ({ page }) => {
    await seed(page, {
      invoices: [sample.invoice, { ...sample.invoice, id: 'i2', nummer: '2026-002', scopeHtml: '<p>Zweite Rechnung</p>' }],
    });
    await open(page);
    await expect(preview(page)).toContainText('Beratung und Konzeption');
    // Aufzeichnen, ob die Vorschau beim Wechsel ausgeblendet wird
    await page.evaluate(() => {
      window.__faded = false;
      new MutationObserver(() => {
        if (document.querySelector('#preview').classList.contains('switching')) window.__faded = true;
      }).observe(document.querySelector('#preview'), { attributes: true, attributeFilter: ['class'] });
    });
    await page.locator('#invoice-list li', { hasText: '2026-002' }).click();
    await expect(preview(page)).toContainText('Zweite Rechnung');
    await expect(preview(page)).not.toContainText('Beratung und Konzeption');
    expect(await page.evaluate(() => window.__faded)).toBe(true);
    await expect(preview(page)).not.toHaveClass(/switching/);

    // Tippen in derselben Abrechnung blendet nicht aus
    await page.evaluate(() => { window.__faded = false; });
    await page.keyboard.press('Escape'); // von der Abrechnung zurück zur Übersicht
    await page.locator('.tile[data-open="contractor"]').click();
    await page.locator('#form-contractor [name="name"]').fill('Neuer Name');
    await expect(preview(page)).toContainText('Neuer Name');
    expect(await page.evaluate(() => window.__faded)).toBe(false);
  });

  test('Vorschau lässt sich über das Auge-Icon aus- und einblenden', async ({ page }) => {
    await seed(page);
    await open(page);
    const pane = page.locator('#preview-pane');
    await expect(pane).not.toHaveClass(/collapsed/);
    await page.locator('#btn-toggle-preview').click();
    await expect(pane).toHaveClass(/collapsed/);
    await page.locator('#btn-toggle-preview').click();
    await expect(pane).not.toHaveClass(/collapsed/);
    await expect(preview(page).locator('.rt-page')).toHaveCount(1);
  });
});
