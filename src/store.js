// Persistenz ausschließlich im localStorage des Browsers – jede Gruppe unter eigenem Schlüssel.
const KEYS = {
  contractor: 'rechnungstool:contractor',
  projects: 'rechnungstool:projects',
  invoices: 'rechnungstool:invoices',
  ui: 'rechnungstool:ui',
  // Verzeichnis der in IndexedDB gespeicherten Anlagen (zum Erkennen fehlender Dateien)
  attachmentIndex: 'rechnungstool:attachmentIndex',
  // Zeitpunkt des letzten Backup-Exports
  lastBackup: 'rechnungstool:lastBackup',
};

export function load(group, fallback) {
  try {
    const raw = localStorage.getItem(KEYS[group]);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function save(group, value) {
  try {
    localStorage.setItem(KEYS[group], JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('localStorage write failed', e);
    return false;
  }
}

export function wipe() {
  Object.values(KEYS).forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  });
}

export function exportAll() {
  return {
    app: 'rechnungstool', // interne Kennung – bleibt für ältere Backups gleich
    version: 1,
    exportedAt: new Date().toISOString(),
    contractor: load('contractor', {}),
    projects: load('projects', []),
    invoices: load('invoices', []),
  };
}

export function importAll(data) {
  if (!data || data.app !== 'rechnungstool') throw new Error('Keine gültige Backup-Datei.');
  save('contractor', data.contractor || {});
  save('projects', Array.isArray(data.projects) ? data.projects : []);
  save('invoices', Array.isArray(data.invoices) ? data.invoices : []);
}

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
