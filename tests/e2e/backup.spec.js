import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { seed, open, closeSplash, download, readStore, KEYS } from './helpers.js';

test.describe('Backup', () => {
  test('exportieren und in einem leeren Browser wieder importieren', async ({ page, browser }, testInfo) => {
    await seed(page);
    await open(page);
    await page.locator('#btn-settings').click();
    const { name, bytes } = await download(page, () => page.locator('#btn-export').click());
    expect(name).toMatch(/^daftar-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(bytes.toString());
    expect(data.app).toBe('rechnungstool');
    expect(data.invoices[0].nummer).toBe('2026-001');
    const file = testInfo.outputPath(name);
    fs.writeFileSync(file, bytes);

    // Frisches Profil ohne Daten
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, acceptDownloads: true });
    const fresh = await context.newPage();
    await open(fresh);
    await expect(fresh.locator('#welcome')).toBeVisible();
    await fresh.locator('#file-import-welcome').setInputFiles(file); // Rückfrage wird bestätigt, danach Neuladen
    await fresh.waitForLoadState('load');
    await expect(fresh.locator('#btn-start')).toHaveText('Jetzt weitermachen');
    await closeSplash(fresh);
    await expect(fresh.locator('#project-list')).toContainText('Website-Relaunch');
    await expect(fresh.locator('.tile[data-invoice-id="i1"]')).toContainText('2026-001');
    expect((await readStore(fresh, KEYS.contractor)).name).toBe('Max Mustermann');
    await context.close();
  });

  test('„Alle Daten löschen“ entfernt nach Bestätigung alles', async ({ page }) => {
    await seed(page);
    await open(page);
    await page.locator('#btn-settings').click();
    await page.locator('#btn-wipe').click();
    await expect(page.locator('#dlg-confirm')).toBeVisible();
    await page.locator('#confirm-ok').click();
    await page.waitForLoadState('load');
    await expect(page.locator('#btn-start')).toHaveText('Jetzt starten');
    expect(await readStore(page, KEYS.projects)).toBeNull();
  });
});
