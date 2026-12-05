import { test, expect } from '@playwright/test';
import { seed, open } from './helpers.js';

test.describe('Start', () => {
  test('leerer Browser: Titelseite mit „Jetzt starten“, danach Startauswahl', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#splash-title')).toHaveText('Daftar');
    await expect(page.locator('#btn-start')).toHaveText('Jetzt starten');
    await page.locator('#btn-start').click();
    await expect(page.locator('#splash')).toBeHidden({ timeout: 15_000 });
    await expect(page.locator('#welcome')).toBeVisible();
    await expect(page.locator('[data-summary="contractor"]')).toContainText('Noch nicht ausgefüllt');
    await expect(page.locator('#project-list')).toContainText('Noch keine Projekte');
  });

  test('mit vorhandenen Daten: „Jetzt weitermachen“ und keine Startauswahl', async ({ page }) => {
    await seed(page);
    await page.goto('/');
    await expect(page.locator('#btn-start')).toHaveText('Jetzt weitermachen');
    await page.locator('#btn-start').click();
    await expect(page.locator('#welcome')).toBeHidden();
    await expect(page.locator('.tile[data-invoice-id="i1"]')).toContainText('2026-001');
  });

  test('Titelseite: Info-Icon zeigt die Bedeutung von „Daftar“, „Mehr erfahren“ öffnet den Datenspeicherort', async ({ page }) => {
    await page.goto('/');
    const tooltip = page.locator('#splash-name');
    await expect(tooltip).toBeHidden();
    await page.locator('#splash-info').click();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Rechnungsbuch');
    await expect(page.locator('#splash-info')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#splash-info').press('Escape');
    await expect(tooltip).toBeHidden();

    await page.locator('#splash-privacy-more').click();
    await expect(page.locator('#dlg-privacy')).toBeVisible();
    await page.locator('#privacy-close').click();
    await expect(page.locator('#dlg-privacy')).toBeHidden();
    await expect(page.locator('#splash')).toBeVisible();
  });

  test('Einführung: zwei Schritte, am Ende wird das erste Projekt angelegt', async ({ page }) => {
    await open(page);
    await page.locator('#btn-intro').click();
    const dlg = page.locator('#dlg-intro');
    await expect(dlg.locator('[data-step="1"]')).toBeVisible();
    await page.locator('#intro-next').click();
    await expect(dlg.locator('[data-step="2"]')).toBeVisible();
    await expect(page.locator('#intro-next')).toHaveText('Erstes Projekt anlegen');
    await page.locator('#intro-next').click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('.view[data-view="project"]')).toBeVisible();
    await expect(page.locator('#project-list')).toContainText('Neues Projekt');
  });

  test('Datenspeicherort-Dialog: vier Seiten durchblättern', async ({ page }) => {
    await open(page);
    await page.locator('#btn-privacy').click();
    const dlg = page.locator('#dlg-privacy');
    await expect(dlg).toBeVisible();
    for (const n of [1, 2, 3]) {
      await expect(dlg.locator(`.privacy-page[data-page="${n}"]`)).toBeVisible();
      await page.locator('#privacy-next').click();
    }
    await expect(dlg.locator('.privacy-page[data-page="4"]')).toBeVisible();
    await expect(page.locator('#privacy-status')).toContainText('noch kein Backup');
    await expect(page.locator('#privacy-next')).toHaveText('Fertig');
    await page.locator('#privacy-next').click();
    await expect(dlg).toBeHidden();
  });
});
