import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { seed, open, reload, openInvoice, openPanel, preview, download, PNG } from './helpers.js';

test.describe('Anlagen', () => {
  test('Bild hinzufügen: Bezeichnung, Vorschau, PDF-Seite und Speicherung über Neuladen', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-attachments');

    await page.locator('#btn-add-attachment').click();
    await expect(page.locator('#dlg-upload [data-step="1"]')).toBeVisible();
    await page.locator('#upload-input').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
    const label = page.locator('#upload-items input');
    await expect(label).toHaveValue('Arbeitsnachweis');
    await label.fill('Stundenzettel Oktober');
    await page.locator('#upload-ok').click();
    await expect(page.locator('#dlg-upload')).toBeHidden();

    const items = page.locator('#attachment-list .att-item');
    await expect(items).toHaveCount(1);
    await expect(items.first().locator('input')).toHaveValue('Stundenzettel Oktober');
    // Vorschau: Rechnung + Anlagenseite
    await expect(preview(page).locator('.rt-page')).toHaveCount(2);
    await expect(preview(page)).toContainText('Anlage 1: Stundenzettel Oktober');

    // PDF enthält die eingebettete Anlage als zweite Seite
    const { bytes } = await download(page, () => page.locator('#btn-pdf').click());
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);

    // Anlage ist in IndexedDB gespeichert und nach Neuladen wieder da
    await expect.poll(() => page.evaluate(() => localStorage.getItem('rechnungstool:attachmentIndex'))).toContain('Stundenzettel Oktober');
    await reload(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-attachments');
    await expect(page.locator('#attachment-list .att-item')).toHaveCount(1);
    await expect(page.locator('#attachment-list .att-item input')).toHaveValue('Stundenzettel Oktober');
  });

  test('Anlage entfernen', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-attachments');
    await page.locator('#btn-add-attachment').click();
    await page.locator('#upload-input').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
    await page.locator('#upload-ok').click();
    await expect(page.locator('#attachment-list .att-item')).toHaveCount(1);
    await page.locator('#attachment-list .att-item button[title="Entfernen"]').click();
    await expect(page.locator('#attachment-list .att-item')).toHaveCount(0);
    await expect(preview(page).locator('.rt-page')).toHaveCount(1);
  });
});
