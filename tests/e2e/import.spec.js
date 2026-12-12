import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import PizZip from 'pizzip';
import { seed, open, openInvoice, openPanel, editor, invoiceField, download, view, TEMPLATE, sample, downloadInvoice } from './helpers.js';

/** Fremde Rechnung: Inhalt in einer Layout-Tabelle, darin eine 3×3-Leistungstabelle. */
function foreignDocx(file) {
  const p = (t, bold = false) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const tc = (t, bold) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${p(t, bold)}</w:tc>`;
  const table = '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol/><w:gridCol/><w:gridCol/></w:tblGrid>'
    + `<w:tr><w:trPr><w:tblHeader/></w:trPr>${tc('Pos.', true)}${tc('Leistung', true)}${tc('Betrag', true)}</w:tr>`
    + `<w:tr>${tc('1')}${tc('Beratung')}${tc('300,00 €')}</w:tr><w:tr>${tc('2')}${tc('Umsetzung')}${tc('285,00 €')}</w:tr></w:tbl>`;
  const layout = `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/></w:tblGrid><w:tr><w:tc>${p('Rechnung Nr. 7')}${p('Leistungen')}${table}${p('Nettobetrag: 585,00 €')}</w:tc></w:tr></w:tbl>`;
  const zip = new PizZip(fs.readFileSync(TEMPLATE));
  let xml = zip.file('word/document.xml').asText();
  xml = xml.slice(0, xml.indexOf('<w:body>') + 8) + layout + xml.slice(xml.lastIndexOf('<w:sectPr'));
  zip.file('word/document.xml', xml);
  fs.writeFileSync(file, zip.generate({ type: 'nodebuffer' }));
  return file;
}

test.describe('Word-Import', () => {
  test('fremde Rechnung: Tabelle in einer Layout-Tabelle wird erkannt und übernommen', async ({ page }, testInfo) => {
    const file = foreignDocx(testInfo.outputPath('fremde-rechnung.docx'));
    await seed(page, { invoices: [{ ...sample.invoice, scopeHtml: '<p>Alter Inhalt</p>' }] });
    await open(page);
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');

    await page.locator('#btn-scope-import').click();
    await page.locator('#import-input').setInputFiles(file);
    const selected = page.locator('#import-blocks li.sel');
    await expect(selected).toHaveCount(1);
    await expect(selected.locator('.badge')).toHaveText('Tabelle 3×3');
    await expect(page.locator('#import-hint')).toContainText('Vorschlag');
    await expect(page.locator('#import-preview table tr')).toHaveCount(3);

    await page.locator('#import-ok').click();
    await expect(page.locator('#dlg-import')).toBeHidden();
    await expect(editor(page)).not.toContainText('Alter Inhalt');
    await expect(editor(page).locator('table tr')).toHaveCount(3);
    await expect(editor(page).locator('th')).toHaveCount(3);
    await expect(editor(page).locator('tr').nth(1)).toContainText('Beratung');
    await expect(view(page, 'invoice-scope').locator('[data-dirty="invoice"]')).toHaveClass(/on/);
  });

  test('Daftar-Word-Datei: exakter Rückimport inklusive Rechnungsdaten', async ({ page }, testInfo) => {
    await seed(page);
    await open(page);
    const { bytes } = await downloadInvoice(page, 'docx');
    const file = testInfo.outputPath('daftar.docx');
    fs.writeFileSync(file, bytes);

    // nach dem Download steht man im Fertigstellen-Panel → eine Ebene zurück zur Abrechnung
    await view(page, 'invoice-finish').locator('[data-back]').click();
    await openPanel(page, 'invoice-scope');
    await invoiceField(page, 'netto').fill('1');
    await page.locator('#btn-scope-import').click();
    await page.locator('#import-input').setInputFiles(file);
    await expect(page.locator('#import-hint')).toContainText('Mit Daftar erstellte Datei erkannt');
    await expect(page.locator('#import-data-wrap')).toBeVisible();
    await page.locator('#import-ok').click();

    await expect(editor(page)).toContainText('Beratung und Konzeption');
    await expect(invoiceField(page, 'netto')).toHaveValue('450');
  });
});
