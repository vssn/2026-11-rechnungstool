// Dauerhafte Ablage der Anlagen (PDFs, Bilder) in IndexedDB – ausschließlich im Browser.
// Zwei Stores: „meta“ (klein, oft geändert: Bezeichnung, Reihenfolge) und „files“ (die Datei selbst).
const DB_NAME = 'rechnungstool'; // interner Name – nicht ändern, sonst sind gespeicherte Anlagen weg
const DB_VERSION = 1;

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB wird von diesem Browser nicht unterstützt.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'id' }).createIndex('invoiceId', 'invoiceId');
        }
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        // Andere Tabs (oder ein Löschen der Datenbank) nicht blockieren
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Die Datenbank ist in einem anderen Tab blockiert.'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

/** Führt `fn(stores)` in einer Transaktion aus und wartet auf deren Abschluss. */
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(['meta', 'files'], mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaktion abgebrochen'));
    result = fn({ meta: t.objectStore('meta'), files: t.objectStore('files') });
  });
}

const req2promise = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

/** Neue Anlagen speichern: [{ meta, blob }]. */
export function addAttachments(items) {
  return tx('readwrite', ({ meta, files }) => {
    for (const { meta: m, blob } of items) {
      files.put({ id: m.id, blob });
      meta.put(m);
    }
  });
}

/** Nur Metadaten aktualisieren (Bezeichnung, Reihenfolge, Seitenzahl). */
export function updateMeta(records) {
  return tx('readwrite', ({ meta }) => { records.forEach((m) => meta.put(m)); });
}

export function deleteAttachments(ids) {
  return tx('readwrite', ({ meta, files }) => {
    ids.forEach((id) => { meta.delete(id); files.delete(id); });
  });
}

/** Alle Anlagen der angegebenen Abrechnungen löschen. */
export async function deleteByInvoices(invoiceIds) {
  const all = await getAllMeta();
  const set = new Set(invoiceIds);
  const ids = all.filter((m) => set.has(m.invoiceId)).map((m) => m.id);
  if (ids.length) await deleteAttachments(ids);
  return ids.length;
}

export async function getAllMeta() {
  const db = await openDb();
  return req2promise(db.transaction('meta').objectStore('meta').getAll());
}

/** Alle Anlagen inkl. Datei: [{ ...meta, blob }] (Dateien ohne Eintrag werden weggelassen). */
export async function getAll() {
  const db = await openDb();
  const t = db.transaction(['meta', 'files']);
  const [metas, files] = await Promise.all([
    req2promise(t.objectStore('meta').getAll()),
    req2promise(t.objectStore('files').getAll()),
  ]);
  const byId = new Map(files.map((f) => [f.id, f.blob]));
  return metas.map((m) => ({ ...m, blob: byId.get(m.id) || null }));
}

export function clearAll() {
  return tx('readwrite', ({ meta, files }) => { meta.clear(); files.clear(); });
}

/** Browser bitten, die Daten nicht bei Speicherknappheit zu löschen. */
export async function requestPersist() {
  try {
    if (navigator.storage?.persisted && await navigator.storage.persisted()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function storageInfo() {
  const info = { persisted: false, usage: null, quota: null };
  try {
    info.persisted = (await navigator.storage?.persisted?.()) ?? false;
    const est = await navigator.storage?.estimate?.();
    if (est) { info.usage = est.usage; info.quota = est.quota; }
  } catch { /* nicht verfügbar */ }
  return info;
}

export const isQuotaError = (e) => e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''));
