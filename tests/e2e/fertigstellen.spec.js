import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import PizZip from 'pizzip';
import { seed, open, view, openInvoice, openPanel, download, sample, PNG } from './helpers.js';

test.describe('Rechnung fertigstellen und abrufen', () => {
  test('Abrechnung und Vorschau haben keine Download-Buttons mehr, dafür die neue Kachel', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    const inv = view(page, 'invoice');
    await expect(inv.locator('.js-pdf, .js-docx')).toHaveCount(0);
    await expect(page.locator('#preview-pane .js-pdf, #preview-pane .js-docx')).toHaveCount(0);
    const tile = inv.locator('.tile[data-open="invoice-finish"]');
    await expect(tile).toContainText('Rechnung fertigstellen und abrufen');
    await expect(tile).toContainText('Noch nicht geprüft');
  });

  test('Prüfung zeigt fehlende Angaben mit „?“ und führt zum passenden Formular', async ({ page }) => {
    await seed(page); // Beispiel: ohne Steuernummer, ohne Leistungszeitraum, ohne Anhang
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-finish');
    await expect(page.locator('#finish-result')).toBeHidden();
    await expect(view(page, 'invoice-finish')).toContainText('inhaltliche Prüfung');

    await page.locator('#btn-check-invoice').click();
    await expect(page.locator('#finish-result')).toBeVisible();
    const missing = page.locator('.check-group li.missing');
    await expect(missing).toHaveCount(3);
    await expect(missing.locator('.check-mark')).toHaveText(['?', '?', '?']);
    await expect(missing).toContainText(['Steuernummer oder USt-IdNr.', 'Leistungszeitraum bzw. Leistungsdatum', 'Anhang (z. B. Arbeitsnachweis)']);
    await expect(page.locator('#finish-summary')).toContainText('3 Angaben fehlen');
    await expect(page.locator('#btn-open-downloads')).toBeVisible();

    // „Ergänzen“ öffnet das passende Formular
    await missing.filter({ hasText: 'Steuernummer' }).locator('.check-fix').click();
    await expect(view(page, 'contractor')).toBeVisible();
    await page.locator('#form-contractor [name="steuernummer"]').fill('12/345/67890');
    await view(page, 'contractor').locator('[data-save-close="contractor"]').click();

    // Kachel zeigt den aktuellen Stand
    await openInvoice(page);
    await expect(view(page, 'invoice').locator('[data-summary="invoice-finish"]')).toContainText('2 Hinweise');
  });

  test('vollständige Rechnung: alles ausgefüllt', async ({ page }) => {
    await seed(page, {
      contractor: { ...sample.contractor, steuernummer: '12/345/67890' },
      invoices: [{ ...sample.invoice, von: '2026-11-01', bis: '2026-11-30' }],
    });
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-attachments');
    await page.locator('#btn-add-attachment').click();
    await page.locator('#upload-input').setInputFiles({ name: 'nachweis.png', mimeType: 'image/png', buffer: PNG });
    await page.locator('#upload-ok').click();
    await page.keyboard.press('Escape');
    await openPanel(page, 'invoice-finish');
    await page.locator('#btn-check-invoice').click();
    await expect(page.locator('.check-group li.missing')).toHaveCount(0);
    await expect(page.locator('#finish-summary')).toContainText('Alle notwendigen Angaben sind ausgefüllt');
  });

  test('„Rechnungsdateien laden“ öffnet den Dialog mit PDF und Word', async ({ page }) => {
    await seed(page);
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-finish');
    await page.locator('#btn-check-invoice').click();
    await page.locator('#btn-open-downloads').click();

    const dlg = page.locator('#dlg-downloads');
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('#dl-warn')).toContainText('3 Angaben fehlen');
    await expect(dlg.locator('[data-dl-name="pdf"]')).toHaveText('Rechnung_2026-001_Beispiel_GmbH.pdf');

    const pdf = await download(page, () => dlg.locator('[data-download="pdf"]').click());
    expect(pdf.name).toBe('Rechnung_2026-001_Beispiel_GmbH.pdf');
    expect((await PDFDocument.load(pdf.bytes)).getPageCount()).toBe(1);

    const docx = await download(page, () => dlg.locator('[data-download="docx"]').click());
    expect(docx.name).toBe('Rechnung_2026-001_Beispiel_GmbH.docx');
    expect(new PizZip(docx.bytes).file('word/document.xml').asText()).toContain('2026-001');

    await dlg.locator('#dl-close').click();
    await expect(dlg).toBeHidden();
  });
});
