import { test, expect } from '@playwright/test';
import { seed, open, openInvoice, openPanel, editor, preview, invoiceField, sample } from './helpers.js';

const TABLE = '<table><tbody>'
  + '<tr><th><p>Datum</p></th><th><p>Tätigkeit</p></th></tr>'
  + '<tr><td><p>03.11.</p></td><td><p>Analyse</p></td></tr>'
  + '<tr><td><p>04.11.</p></td><td><p>Umsetzung</p></td></tr>'
  + '</tbody></table>';

/** Sichtbare Seite der Vorschau (jede Seite enthält eine Kopie des Fließtexts). */
const firstPage = (page) => preview(page).locator('.rt-page').first();

test.describe('Markierung geänderter Stellen in der Vorschau', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, { invoices: [{ ...sample.invoice, scopeHtml: `<p>Beratung und Konzeption</p>${TABLE}` }, { ...sample.invoice, id: 'i2', nummer: '2026-002' }] });
    await open(page);
    await expect(firstPage(page)).toContainText('Umsetzung');
    await openInvoice(page);
    await openPanel(page, 'invoice-scope');
  });

  test('nur die geänderten Wörter werden markiert, nicht der ganze Absatz', async ({ page }) => {
    await editor(page).locator('p', { hasText: 'Beratung und Konzeption' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' vor');
    await page.waitForTimeout(700); // Vorschau zwischendurch aktualisieren lassen
    await page.keyboard.type(' Ort');
    const marks = firstPage(page).locator('mark.rt-mark-chars');
    await expect(marks).toHaveCount(1);
    await expect(marks.first()).toHaveText('vor Ort'); // auch das zuerst Getippte bleibt markiert
    await expect(firstPage(page).locator('tr.rt-changed')).toHaveCount(0);
    // Markierung blendet über 10 Sekunden aus
    expect(await marks.first().evaluate((el) => getComputedStyle(el).animationDuration)).toBe('10s');
  });

  test('gelöschtes Wort erscheint als rote Einfügemarke', async ({ page }) => {
    const p = editor(page).locator('p', { hasText: 'Beratung und Konzeption' });
    await p.click();
    await page.keyboard.press('End');
    for (let i = 0; i < ' Konzeption'.length; i++) await page.keyboard.press('Backspace');
    await expect(firstPage(page)).not.toContainText('Konzeption');
    const caret = firstPage(page).locator('.rt-del-caret');
    await expect(caret).toHaveCount(1);
    await expect(caret).toHaveAttribute('title', 'Entfernt: Konzeption');
    await expect(firstPage(page).locator('mark.rt-mark-chars')).toHaveCount(0);
  });

  test('hinzugefügte Tabellenzeile wird grün markiert', async ({ page }) => {
    await editor(page).locator('td', { hasText: 'Umsetzung' }).click();
    await page.locator('#editor-toolbar button[title="Zeile darunter einfügen"]').click();
    await editor(page).locator('tr').last().locator('td').first().click(); // in die neue Zeile
    await page.keyboard.type('05.11.');
    await expect(firstPage(page).locator('tr.rt-changed')).toHaveCount(1);
    await expect(firstPage(page).locator('tr.rt-changed mark.rt-mark-chars')).toHaveText('05.11.');
  });

  test('neue Tabelle anlegen und ausfüllen: keine „entfernt“-Linie', async ({ page }) => {
    await editor(page).locator('p', { hasText: 'Beratung und Konzeption' }).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.locator('#editor-toolbar button[title^="Tabelle einfügen"]').click();
    await page.keyboard.type('AB');
    await page.waitForTimeout(700); // Vorschau zwischendurch aktualisieren lassen
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.type('AB');
    await expect(firstPage(page).locator('tr.rt-changed', { hasText: 'AB' })).toHaveCount(2);
    await page.waitForTimeout(700);
    await expect(preview(page).locator('.rt-removed-mark')).toHaveCount(0);
  });

  test('entfernte Tabellenzeile wird mit roter Linie angezeigt', async ({ page }) => {
    await editor(page).locator('td', { hasText: 'Analyse' }).click();
    await page.locator('#editor-toolbar button[title="Zeile löschen"]').click();
    await expect(firstPage(page)).not.toContainText('Analyse');
    const mark = firstPage(page).locator('.rt-removed-mark');
    await expect(mark).toHaveCount(1);
    await expect(mark).toHaveAttribute('title', /Entfernt: 03\.11\. \| Analyse/);
  });

  test('Felder außerhalb des Editors (z. B. Netto) werden ebenfalls markiert', async ({ page }) => {
    await invoiceField(page, 'netto').fill('500');
    await expect(firstPage(page).locator('mark.rt-mark-chars', { hasText: '500,00' }).first()).toBeVisible();
    await expect(firstPage(page).locator('mark.rt-mark-chars', { hasText: '€' })).toHaveCount(0); // nur die Zahl
  });

  test('beim Wechsel zu einer anderen Abrechnung gibt es keine Markierungen', async ({ page }) => {
    await page.locator('#invoice-list li', { hasText: '2026-002' }).click();
    await expect(firstPage(page)).toContainText('2026-002');
    await expect(preview(page).locator('.rt-changed, mark.rt-mark-chars, .rt-del-caret')).toHaveCount(0);
    await expect(preview(page).locator('.rt-removed-mark')).toHaveCount(0);
  });
});
