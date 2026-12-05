import { test, expect } from '@playwright/test';
import { seed, open, reload, view, readStore, KEYS } from './helpers.js';

test.describe('Stammdaten', () => {
  test('Auftragnehmer ausfüllen, speichern und nach Neuladen erhalten', async ({ page }) => {
    await open(page);
    await page.locator('.tile[data-open="contractor"]').click();
    const form = page.locator('#form-contractor');
    await form.locator('[name="name"]').fill('Erika Beispiel');
    await form.locator('[name="strasse"]').fill('Lindenweg 3');
    await form.locator('[name="plz"]').fill('65189');
    await form.locator('[name="ort"]').fill('Wiesbaden');
    await form.locator('[name="iban"]').fill('DE12 3456');
    await expect(view(page, 'contractor').locator('[data-dirty="contractor"]')).toHaveClass(/on/);
    await view(page, 'contractor').locator('[data-save-close="contractor"]').click();

    await expect(view(page, 'hub')).toBeVisible();
    await expect(page.locator('[data-summary="contractor"]')).toContainText('Erika Beispiel');
    expect((await readStore(page, KEYS.contractor)).name).toBe('Erika Beispiel');

    await reload(page);
    await page.locator('.tile[data-open="contractor"]').click();
    await expect(page.locator('#form-contractor [name="ort"]')).toHaveValue('Wiesbaden');
  });

  test('Zurück ohne Speichern: Eingabe bleibt, Kachel zeigt ungespeicherte Änderung', async ({ page }) => {
    await open(page);
    await page.locator('.tile[data-open="contractor"]').click();
    await page.locator('#form-contractor [name="name"]').fill('Noch nicht gespeichert');
    await page.keyboard.press('Escape');
    await expect(view(page, 'hub')).toBeVisible();
    await expect(page.locator('.tile[data-open="contractor"] [data-dirty="contractor"]')).toHaveClass(/on/);
    await expect(page.locator('[data-summary="contractor"]')).toContainText('Noch nicht gespeichert');
    expect(await readStore(page, KEYS.contractor)).toBeNull();
  });

  test('Projekt anlegen und Auftraggeber erfassen', async ({ page }) => {
    await open(page);
    await page.locator('#btn-new-project').click();
    await expect(view(page, 'project')).toBeVisible();
    const form = page.locator('#form-project');
    await form.locator('[name="name"]').fill('Shop-Relaunch');
    await form.locator('[name="ag.name"]').fill('Kunde AG');
    await form.locator('[name="ag.ort"]').fill('Mainz');
    await view(page, 'project').locator('[data-save-close="project"]').click();

    await expect(page.locator('#project-list')).toContainText('Shop-Relaunch');
    await expect(page.locator('[data-summary="project"]')).toContainText('Kunde AG');
    const projects = await readStore(page, KEYS.projects);
    expect(projects).toHaveLength(1);
    expect(projects[0].ag.name).toBe('Kunde AG');
  });

  test('Projekt löschen fragt im Dialog nach und entfernt Projekt samt Abrechnungen', async ({ page }) => {
    await seed(page);
    await open(page);
    await page.locator('.tile[data-open="project"]').click();
    await page.locator('#btn-delete-project').click();
    const confirm = page.locator('#dlg-confirm');
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('Website-Relaunch');
    await page.locator('#confirm-ok').click();

    await expect(page.locator('#project-list')).toContainText('Noch keine Projekte');
    expect(await readStore(page, KEYS.projects)).toEqual([]);
    expect(await readStore(page, KEYS.invoices)).toEqual([]);
  });
});
