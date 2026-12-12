// Gemeinsame Hilfen für die Browsertests.
import fs from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';

export const KEYS = {
  contractor: 'rechnungstool:contractor',
  projects: 'rechnungstool:projects',
  invoices: 'rechnungstool:invoices',
  ui: 'rechnungstool:ui',
};

export const sample = {
  contractor: {
    name: 'Max Mustermann', strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt',
    email: 'max@example.com', telefon: '0123 456789', bank: 'Musterbank', iban: 'DE00 1234 5678', bic: 'MUSTDEXXX',
  },
  project: {
    id: 'p1', name: 'Website-Relaunch', projektAufRechnung: false,
    ag: { name: 'Beispiel GmbH', zusatz: '', strasse: 'Hauptstr. 5', plz: '54321', ort: 'Beispielhausen', land: '' },
    anrede: 'Sehr geehrte Damen und Herren,', stundensatz: 90, ustSatz: 19, zahlungsziel: 14, scopeTemplate: '',
  },
  invoice: {
    id: 'i1', projectId: 'p1', nummer: '2026-001', datum: '2026-11-28', von: '', bis: '',
    stunden: 5, stundensatz: 90, netto: 450, ustSatz: 19, zahlungsziel: 14, hinweis: '',
    scopeHtml: '<p>Beratung und Konzeption</p>',
  },
};

/**
 * Legt Testdaten in den localStorage, bevor die App startet.
 * Nur beim ersten Laden – nach einem Neuladen bleiben die in der App gespeicherten Daten erhalten.
 */
export async function seed(page, { contractor = sample.contractor, projects = [sample.project], invoices = [sample.invoice], ui } = {}) {
  const data = {
    [KEYS.contractor]: contractor,
    [KEYS.projects]: projects,
    [KEYS.invoices]: invoices,
    [KEYS.ui]: ui || { projectId: projects[0]?.id ?? null, invoiceId: invoices[0]?.id ?? null, showPreview: true },
  };
  await page.addInitScript((d) => {
    if (localStorage.getItem('__e2e_seeded')) return;
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('__e2e_seeded', '1');
  }, data);
}

/** App öffnen und die Titelseite schließen. Browser-Rückfragen (confirm) werden bestätigt. */
export async function open(page) {
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  await closeSplash(page);
}

/**
 * Titelseite schließen. Sobald sie ausblendet (Klasse „hide“), lässt sie Klicks durch –
 * auf das Ende der Animation muss nicht gewartet werden (unter Last kann der Browser sie stark verlangsamen).
 */
export async function closeSplash(page) {
  await page.locator('#btn-start').click();
  await expect(page.locator('#splash')).toHaveClass(/\bhide\b/);
}

/** Nach einem Neuladen erneut die Titelseite schließen. */
export async function reload(page) {
  await page.reload();
  await closeSplash(page);
}

export const view = (page, name) => page.locator(`.view[data-view="${name}"]`);
export const invoiceField = (page, name) => page.locator(`[form="form-invoice"][name="${name}"]`);
export const editor = (page) => page.locator('#editor .tiptap');
export const preview = (page) => page.locator('#preview');

export async function openInvoice(page, id = 'i1') {
  await page.locator(`.tile[data-invoice-id="${id}"]`).click();
  await expect(view(page, 'invoice')).toBeVisible();
}

export async function openPanel(page, name) {
  await view(page, 'invoice').locator(`[data-open="${name}"]`).click();
  await expect(view(page, name)).toBeVisible();
}

export const readStore = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

/** Download auslösen und Dateiname + Inhalt (Buffer) zurückgeben. */
export async function download(page, trigger) {
  const [dl] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const file = await dl.path();
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(file) };
}

/**
 * Rechnungsdatei über den regulären Weg laden: zurück zur Abrechnung →
 * „Rechnung fertigstellen und abrufen“ → „Rechnungsdateien laden“ → PDF/Word.
 */
export async function downloadInvoice(page, kind = 'pdf', id = 'i1') {
  const finish = view(page, 'invoice-finish');
  if (!(await finish.isVisible())) {
    for (let n = 0; n < 3 && !(await view(page, 'invoice').isVisible()) && !(await view(page, 'hub').isVisible()); n++) {
      await page.locator('.view:not([hidden]) [data-back]').first().click();
    }
    if (await view(page, 'hub').isVisible()) await openInvoice(page, id);
    await openPanel(page, 'invoice-finish');
  }
  await page.locator('#btn-check-invoice').click();
  await page.locator('#btn-open-downloads').click();
  const dlg = page.locator('#dlg-downloads');
  await expect(dlg).toBeVisible();
  const file = await download(page, () => dlg.locator(`[data-download="${kind}"]`).click());
  await dlg.locator('#dl-close').click();
  return file;
}

/** Kleines PNG (8×8 Pixel, flieder) als Testbild. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4Me0ZVsQwtCQAoJCRAc+EF/sAAAAASUVORK5CYII=',
  'base64',
);

export const TEMPLATE = path.resolve('public/vorlage.docx');
