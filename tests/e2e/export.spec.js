import { test, expect } from '@playwright/test';
import PizZip from 'pizzip';
import { PDFDocument } from 'pdf-lib';
import { seed, open, download } from './helpers.js';

test.describe('Export', () => {
  test('PDF-Download: Dateiname aus Nummer und Auftraggeber, gültiges PDF mit einer Seite', async ({ page }) => {
    await seed(page);
    await open(page);
    await expect(page.locator('#preview .rt-page')).toHaveCount(1);
    const { name, bytes } = await download(page, () => page.locator('#btn-pdf').click());
    expect(name).toBe('Rechnung_2026-001_Beispiel_GmbH.pdf');
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    await expect(page.locator('#toast')).toContainText('PDF erstellt');
  });

  test('Word-Download: Inhalt, Textmarke für den Rückimport und Abrechnungsdaten', async ({ page }) => {
    await seed(page);
    await open(page);
    const { name, bytes } = await download(page, () => page.locator('#preview-pane .js-docx').click());
    expect(name).toBe('Rechnung_2026-001_Beispiel_GmbH.docx');
    const zip = new PizZip(bytes);
    const doc = zip.file('word/document.xml').asText();
    expect(doc).toContain('2026-001');
    expect(doc).toContain('Beratung und Konzeption');
    expect(doc).toContain('Max Mustermann');
    expect(doc).toContain('w:name="daftar_leistungen"');
    expect(doc).not.toContain('{{');
    const custom = zip.file('docProps/custom.xml').asText();
    expect(custom).toContain('name="Daftar.nummer"><vt:lpwstr>2026-001<');
    expect(custom).toContain('name="Daftar.netto"><vt:lpwstr>450<');
  });
});
