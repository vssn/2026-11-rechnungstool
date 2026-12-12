import './style.css';
import * as store from './store.js';
import * as files from './files.js';
import { createEditor } from './editor.js';
import { getDefaultTemplate, renderPages, renderAttachmentPreviews, buildPdf } from './render.js';
import { heroIllustration, introStep1, introStep2, privacyArt } from './illustration.js';
import { createPreviewMarker } from './preview-marks.js';

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const pct = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const toNum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
};
const addDays = (iso, days) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + (Number(days) || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setPath = (obj, path, val) => {
  const keys = path.split('.');
  let o = obj;
  keys.slice(0, -1).forEach((k) => { o = o[k] ??= {}; });
  o[keys.at(-1)] = val;
};

function fillForm(form, data) {
  for (const el of form.elements) {
    if (!el.name) continue;
    const v = getPath(data, el.name);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  }
}
function readForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    let v = el.value;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.type === 'number') v = v === '' ? '' : Number(v);
    else v = v.trim();
    setPath(out, el.name, v);
  }
  return out;
}

let toastTimer;
function toast(msg, type = 'ok') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${type}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, type === 'error' ? 6000 : 2500);
}

/**
 * Bestätigungsdialog im App-Stil (statt window.confirm, das manche Browser unterdrücken).
 * Liefert ein Promise<boolean>.
 */
function confirmDialog({ title, text, ok = 'Löschen', danger = true }) {
  const dlg = $('#dlg-confirm');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  const okBtn = $('#confirm-ok');
  okBtn.textContent = ok;
  okBtn.classList.toggle('danger-solid', danger);
  okBtn.classList.toggle('primary', !danger);
  dlg.classList.toggle('is-danger', danger);
  dlg.returnValue = '';
  dlg.showModal();
  $('#confirm-cancel').focus(); // sichere Voreinstellung: Enter bricht ab
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
  });
}

const debounce = (fn, ms) => {
  let h;
  return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); };
};

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------
const state = {
  contractor: store.load('contractor', {}),
  projects: store.load('projects', []),
  invoices: store.load('invoices', []),
  projectId: null,
  invoiceId: null,
  dirty: { contractor: false, project: false, invoice: false },
  attachments: new Map(), // invoiceId -> [{ id, file, label, url }] (nur Sitzung)
  templateOverride: null, // { name, buf } (nur Sitzung)
  showPreview: true,
  view: 'hub', // 'hub' | 'contractor' | 'project' | 'invoice' | 'invoice-meta' | 'invoice-scope' | 'invoice-attachments'
};
const ui = store.load('ui', {});
state.showPreview = ui.showPreview !== false;
state.projectId = state.projects.some((p) => p.id === ui.projectId) ? ui.projectId : state.projects[0]?.id ?? null;
state.invoiceId = state.invoices.some((i) => i.id === ui.invoiceId && i.projectId === state.projectId) ? ui.invoiceId : null;

const forms = {
  contractor: $('#form-contractor'),
  project: $('#form-project'),
  invoice: $('#form-invoice'),
};

const currentProject = () => state.projects.find((p) => p.id === state.projectId) || null;
const currentInvoice = () => state.invoices.find((i) => i.id === state.invoiceId) || null;
const projectInvoices = (pid) => state.invoices
  .filter((i) => i.projectId === pid)
  .sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || (b.nummer || '').localeCompare(a.nummer || ''));

function persistUi() {
  store.save('ui', { projectId: state.projectId, invoiceId: state.invoiceId, showPreview: state.showPreview });
}

function setDirty(group, val) {
  state.dirty[group] = val;
  $$(`[data-dirty="${group}"]`).forEach((el) => el.classList.toggle('on', val));
  $$(`[data-save="${group}"], [data-save-close="${group}"]`).forEach((b) => b.classList.toggle('pulse', val));
}

function confirmDiscard(groups) {
  const open = groups.filter((g) => state.dirty[g]);
  if (!open.length) return true;
  const names = { contractor: 'Auftragnehmer', project: 'Projekt', invoice: 'Abrechnung' };
  return confirm(`Ungespeicherte Änderungen (${open.map((g) => names[g]).join(', ')}) verwerfen?`);
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------
const editor = createEditor({
  element: $('#editor'),
  toolbar: $('#editor-toolbar'),
  onChange: () => { setDirty('invoice', true); schedulePreview(); updateSummaries(); },
});

// ---------------------------------------------------------------------------
// Rechnungsnummer-Vorschlag
// ---------------------------------------------------------------------------
function suggestInvoiceNumber(dateIso = todayIso()) {
  const year = dateIso.slice(0, 4);
  let max = 0;
  for (const inv of state.invoices) {
    const m = new RegExp(`^${year}-(\\d+)$`).exec(inv.nummer || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${year}-${String(max + 1).padStart(3, '0')}`;
}

// ---------------------------------------------------------------------------
// Seitenleiste
// ---------------------------------------------------------------------------
function renderSidebar() {
  const pl = $('#project-list');
  pl.replaceChildren();
  for (const p of [...state.projects].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'))) {
    const li = document.createElement('li');
    li.className = p.id === state.projectId ? 'active' : '';
    const count = state.invoices.filter((i) => i.projectId === p.id).length;
    li.innerHTML = `<span class="t"></span><span class="s"></span>`;
    li.querySelector('.t').textContent = p.name || '(ohne Namen)';
    li.querySelector('.s').textContent = `${p.ag?.name || '–'} · ${count} Abr.`;
    li.addEventListener('click', () => selectProject(p.id));
    pl.append(li);
  }
  if (!state.projects.length) pl.innerHTML = '<li class="muted">Noch keine Projekte</li>';

  const il = $('#invoice-list');
  il.replaceChildren();
  $('#invoice-block').hidden = !state.projectId;
  for (const inv of projectInvoices(state.projectId)) {
    const li = document.createElement('li');
    li.className = inv.id === state.invoiceId ? 'active' : '';
    li.innerHTML = `<span class="t"></span><span class="s"></span>`;
    li.querySelector('.t').textContent = inv.nummer || '(ohne Nummer)';
    const brutto = round2(toNum(inv.netto) * (1 + toNum(inv.ustSatz) / 100));
    li.querySelector('.s').textContent = `${fmtDate(inv.datum) || '–'} · ${eur.format(brutto)}`;
    li.addEventListener('click', () => openInvoice(inv.id));
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'li-more';
    more.title = 'Weitere Aktionen';
    more.setAttribute('aria-label', `Weitere Aktionen für ${inv.nummer || 'Abrechnung'}`);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      openInvoiceMenu(more, inv.id);
    });
    li.append(more);
    il.append(li);
  }
  if (state.projectId && !projectInvoices(state.projectId).length) il.innerHTML = '<li class="muted">Noch keine Abrechnungen</li>';
}

// ---------------------------------------------------------------------------
// Auswahl & Formulare befüllen
// ---------------------------------------------------------------------------
const INVOICE_PANELS = ['invoice-meta', 'invoice-scope', 'invoice-attachments', 'invoice-finish'];
const INVOICE_VIEWS = ['invoice', ...INVOICE_PANELS];
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadForms({ animate = false, view, history: mode = 'replace' } = {}) {
  fillForm(forms.contractor, state.contractor);
  setDirty('contractor', false);

  const p = currentProject();
  if (p) fillForm(forms.project, p);
  setDirty('project', false);

  const inv = currentInvoice();
  if (inv) {
    fillForm(forms.invoice, inv);
    editor.setHTML(inv.scopeHtml || '');
  }
  setDirty('invoice', false);

  // Übersicht: nur zeigen, was es gibt
  $('#tile-project').hidden = !p;
  $('#hub-invoices').hidden = !p;

  if (view) state.view = view;
  if (INVOICE_VIEWS.includes(state.view) && !inv) state.view = 'hub';
  if (state.view === 'project' && !p) state.view = 'hub';

  updateWelcome();
  renderAttachments();
  updateTotals();
  renderSidebar();
  updateSummaries();
  updatePreviewVisibility();
  showView(state.view, { animate, history: mode });
}

/** Startauswahl anzeigen, solange es noch keine Abrechnung gibt. */
function updateWelcome() {
  const noInvoices = state.invoices.length === 0;
  const p = currentProject();
  $('#welcome').hidden = !noInvoices;
  if (noInvoices) {
    $('#welcome-title').textContent = p ? 'Fast geschafft – jetzt die erste Rechnung!' : 'Willkommen! Wie möchtest du beginnen?';
    $('#welcome-sub').textContent = p
      ? `Das Projekt „${p.name}“ ist angelegt. Klicke links unter „Abrechnungen“ auf „+ Neu“.`
      : 'Es gibt noch keine Rechnung in diesem Browser.';
    $('#btn-welcome-direct').textContent = p ? 'Erste Abrechnung jetzt anlegen' : 'Ohne Einführung direkt ein Projekt anlegen';
  }
  // Dezente Hinweise auf den nächsten Schritt
  $('#btn-new-project').classList.toggle('hint', state.projects.length === 0);
  $('#btn-new-invoice').classList.toggle('hint', !!p && projectInvoices(p.id).length === 0);
}

/** Inhalte einer Ansicht nacheinander mit leichtem Versatz einblenden. */
function revealView(view = $(`.view[data-view="${state.view}"]`)) {
  if (!view || reducedMotion()) return;
  const els = view.dataset.view === 'hub'
    ? [...view.querySelectorAll(':scope > section:not([hidden])')]
      .flatMap((sec) => [sec, ...sec.querySelectorAll('.tile, .choice')])
    : [view.querySelector('.panel-head'), ...view.querySelectorAll('.panel-body > *:not(.tile-grid), .panel-body > .tile-grid > .tile')].filter(Boolean);
  els.forEach((el, i) => {
    el.classList.toggle('reveal', false);
    el.style.setProperty('--i', Math.min(i, 18));
  });
  void document.body.offsetWidth; // Animation neu starten
  els.forEach((el) => {
    el.classList.add('reveal');
    el.addEventListener('animationend', () => el.classList.toggle('reveal', false), { once: true });
  });
}

// ---------------------------------------------------------------------------
// Ansichten: Übersicht (Kacheln) und Unteransichten (Panels)
// ---------------------------------------------------------------------------
// Zuletzt geöffnete Unteransicht je Elternansicht – für den Fokus beim Zurückgehen
const lastOpened = {};
const parentOf = (name) => $(`.view[data-view="${name}"]`)?.dataset.parent || 'hub';

// ---------------------------------------------------------------------------
// Browser-History: jede Ansicht (mit Projekt + Abrechnung) ist ein Eintrag,
// damit „Zurück“ im Browser bzw. die Zurück-Geste in der App bleibt.
// ---------------------------------------------------------------------------
const nav = { idx: 0, entries: [] };
const navEntry = () => ({ daftar: 1, view: state.view, projectId: state.projectId, invoiceId: state.invoiceId, idx: nav.idx });
const sameEntry = (a, b) => !!a && !!b && a.view === b.view && a.projectId === b.projectId && a.invoiceId === b.invoiceId;

/** Aktuellen Zustand in die History schreiben: 'push' = neuer Eintrag, 'replace' = aktuellen aktualisieren. */
function recordHistory(mode) {
  if (mode === 'none') return;
  if (mode === 'push' && !sameEntry(nav.entries[nav.idx], navEntry()) && nav.entries.length) {
    nav.idx += 1;
    nav.entries.length = nav.idx; // „Vorwärts“-Einträge verfallen
    const e = navEntry();
    nav.entries[nav.idx] = e;
    history.pushState(e, '');
  } else {
    const e = navEntry();
    nav.entries[nav.idx] = e;
    history.replaceState(e, '');
  }
}

function showView(name, { dir = 'forward', animate = true, history: mode = 'replace' } = {}) {
  const target = $(`.view[data-view="${name}"]`) || $('.view[data-view="hub"]');
  state.view = target.dataset.view;
  recordHistory(mode);
  $$('.view').forEach((v) => { v.hidden = v !== target; });
  $('.forms').scrollTop = 0;
  if (state.view === 'hub') updateSummaries();
  if (state.view === 'invoice-finish') prepareFinishPanel();
  if (animate && !reducedMotion()) {
    target.classList.remove('enter-forward', 'enter-back');
    void target.offsetWidth;
    target.classList.add(dir === 'back' ? 'enter-back' : 'enter-forward');
    revealView(target);
  }
}

function openView(name) {
  lastOpened[parentOf(name)] = name;
  showView(name, { history: 'push' });
  const heading = $(`.view[data-view="${name}"] .panel-titles h2`);
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

/** Eine Ebene zurück: Panel → Abrechnung → Übersicht. */
function goBack() {
  const parent = parentOf(state.view);
  // Ist der vorige History-Eintrag genau die Elternansicht, gehen wir dorthin zurück,
  // damit App-Zurück und Browser-Zurück dieselbe Spur verwenden.
  const prev = nav.entries[nav.idx - 1];
  if (prev && sameEntry(prev, { ...navEntry(), view: parent })) {
    history.back();
    return;
  }
  backTo(parent, state.view, 'replace');
}

/** Elternansicht zeigen und die Kachel fokussieren, aus der man kam. */
function backTo(parent, from, mode) {
  showView(parent, { dir: 'back', history: mode });
  const tile = parent === 'hub' && from === 'invoice'
    ? $(`.tile[data-invoice-id="${state.invoiceId}"]`)
    : $(`.view[data-view="${parent}"] .tile[data-open="${lastOpened[parent] || from}"]`);
  tile?.focus({ preventScroll: true });
}

/** Abrechnung auswählen und öffnen. Aus einem Abrechnungs-Panel heraus bleibt man im gleichen Panel. */
function openInvoice(id) {
  const stayInPanel = INVOICE_PANELS.includes(state.view);
  // Aus der Übersicht heraus wird nur die Abrechnungsansicht ein neuer Eintrag
  if (!selectInvoice(id, state.view === 'hub' ? 'replace' : 'push')) return;
  if (!stayInPanel && state.view !== 'invoice') openView('invoice');
}

document.addEventListener('click', (e) => {
  const inv = e.target.closest('[data-invoice-id]');
  if (inv) { openInvoice(inv.dataset.invoiceId); return; }
  const open = e.target.closest('[data-open]');
  if (open) { openView(open.dataset.open); return; }
  if (e.target.closest('[data-back]')) { goBack(); return; }
  const sc = e.target.closest('[data-save-close]');
  if (sc && saveGroup(sc.dataset.saveClose)) goBack();
});

document.addEventListener('animationend', (e) => {
  if (e.target.classList?.contains('view')) e.target.classList.remove('enter-forward', 'enter-back');
});

let ignorePop = false;
window.addEventListener('popstate', (e) => {
  const to = e.state;
  if (ignorePop) { ignorePop = false; return; }
  if (!to?.daftar) return;
  const delta = nav.idx - to.idx; // > 0: zurück
  const from = state.view;
  // Offene Dialoge und Menüs schließen
  $$('dialog[open]').forEach((d) => d.close());
  if (!invoiceMenu.hidden) closeInvoiceMenu();

  const switchProject = to.projectId !== state.projectId && state.projects.some((p) => p.id === to.projectId);
  const switchInvoice = to.invoiceId !== state.invoiceId && state.invoices.some((i) => i.id === to.invoiceId);
  if ((switchProject || switchInvoice) && !confirmDiscard(switchProject ? ['project', 'invoice'] : ['invoice'])) {
    ignorePop = true;
    history.go(delta); // Schritt rückgängig machen, wir bleiben, wo wir waren
    return;
  }
  nav.idx = to.idx;
  if (switchProject || switchInvoice) {
    if (switchProject) state.projectId = to.projectId;
    if (switchInvoice) state.invoiceId = to.invoiceId;
    persistUi();
    loadForms({ animate: true, view: to.view, history: 'replace' });
  } else if (delta > 0 && to.view === parentOf(from)) {
    backTo(to.view, from, 'replace');
  } else {
    showView(to.view, { dir: delta > 0 ? 'back' : 'forward', history: 'replace' });
  }
});

// Esc in einer Unteransicht führt zurück zur Übersicht
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || state.view === 'hub') return;
  if (document.querySelector('dialog[open]') || !invoiceMenu.hidden) return;
  if (e.target.closest?.('.tiptap')) return;
  goBack();
});

/** Kurzinfos auf den Kacheln der Übersicht – aus den aktuellen (auch ungespeicherten) Eingaben. */
function setSummary(key, lines, warn = false) {
  const el = $(`[data-summary="${key}"]`);
  if (!el) return;
  el.replaceChildren(...lines.filter(Boolean).map((t) => {
    const span = document.createElement('span');
    span.textContent = t;
    return span;
  }));
  el.classList.toggle('warn', warn);
}

/** Eine Kachel pro Abrechnung des Projekts (die geöffnete mit den aktuellen Eingaben) + „Neue Abrechnung“. */
function renderInvoiceTiles() {
  const box = $('#invoice-tiles');
  if (!box) return;
  const p = currentProject();
  if (!p) { box.replaceChildren(); return; }
  const tiles = projectInvoices(p.id).map((stored) => {
    const i = stored.id === state.invoiceId ? { ...stored, ...readForm(forms.invoice) } : stored;
    const a = amounts(i);
    const atts = usableAttachments(stored.id).length;
    const zr = zeitraumText(i);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tile tile-invoice${stored.id === state.invoiceId ? ' current' : ''}`;
    b.dataset.invoiceId = stored.id;
    b.innerHTML = `<span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/></svg></span>
      <span class="tile-main"><span class="tile-title"><span class="t"></span></span><span class="tile-summary"></span></span>
      <span class="tile-chev" aria-hidden="true">›</span>`;
    b.querySelector('.t').textContent = i.nummer || '(ohne Nummer)';
    if (stored.id === state.invoiceId) {
      const dot = document.createElement('span');
      dot.className = `dirty-dot${state.dirty.invoice ? ' on' : ''}`;
      dot.dataset.dirty = 'invoice';
      dot.title = 'Ungespeicherte Änderungen';
      b.querySelector('.tile-title').append(dot);
    }
    const lines = [`${eur.format(a.brutto)} brutto`, `Datum ${fmtDate(i.datum) || '–'}`,
      zr ? `Zeitraum ${zr}` : (atts ? `${atts} ${atts === 1 ? 'Anlage' : 'Anlagen'}` : '')];
    b.querySelector('.tile-summary').replaceChildren(...lines.filter(Boolean).map((t) => {
      const span = document.createElement('span');
      span.textContent = t;
      return span;
    }));
    return b;
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'tile tile-new';
  add.id = 'btn-hub-new-invoice';
  add.innerHTML = `<span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
    <span class="tile-main"><span class="tile-title">Neue Abrechnung</span><span class="tile-summary"><span></span></span></span>`;
  add.querySelector('.tile-summary span').textContent = tiles.length ? 'Weitere Abrechnung für dieses Projekt anlegen' : 'Für dieses Projekt gibt es noch keine Abrechnung.';
  add.addEventListener('click', () => newInvoice());
  box.replaceChildren(...tiles, add);
}

const zeitraumText = (i) => (i.von && i.bis && i.von !== i.bis
  ? `${fmtDate(i.von)} – ${fmtDate(i.bis)}`
  : fmtDate(i.von || i.bis));

function updateSummaries() {
  const c = readForm(forms.contractor);
  const cityLine = (o) => [o?.strasse, [o?.plz, o?.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  setSummary('contractor', c.name
    ? [c.name, cityLine(c), c.iban ? `IBAN ${c.iban}` : 'Bankverbindung fehlt noch']
    : ['Noch nicht ausgefüllt', 'Deine Adresse und Bankverbindung für alle Rechnungen'], !c.name || !c.iban);

  const p = currentProject();
  if (p) {
    const f = readForm(forms.project);
    setSummary('project', [f.name || '(ohne Namen)', f.ag?.name || 'Auftraggeber fehlt noch', cityLine(f.ag)], !f.ag?.name);
  }

  renderInvoiceTiles();
  const inv = currentInvoice();
  if (!inv) return;
  const i = readForm(forms.invoice);
  const a = amounts(i);
  $$('[data-inv-no]').forEach((el) => { el.textContent = i.nummer || '(ohne Nummer)'; });
  $$('[data-inv-project]').forEach((el) => {
    el.textContent = [p?.name, p ? readForm(forms.project).ag?.name : ''].filter(Boolean).join(' · ');
  });
  $$('[data-inv-sub]').forEach((el) => {
    el.textContent = `Abrechnung ${i.nummer || '(ohne Nummer)'}${p?.name ? ` · ${p.name}` : ''}`;
  });
  const zr = zeitraumText(i);
  setSummary('invoice-meta', [`Nr. ${i.nummer || '–'}`, `Datum ${fmtDate(i.datum) || '–'}`, zr ? `Zeitraum ${zr}` : 'Ohne Leistungszeitraum']);
  const scopeEmpty = !editor.getHTML();
  setSummary('invoice-scope', [
    `${eur.format(a.brutto)} brutto`,
    i.stunden ? `${num.format(i.stunden)} Std. × ${eur.format(toNum(i.stundensatz))}` : `${eur.format(a.netto)} netto`,
    scopeEmpty ? 'Leistungsumfang noch leer' : 'Leistungsumfang erfasst',
  ], scopeEmpty || a.netto === 0);
  const atts = usableAttachments();
  const missingCount = currentAttachments().filter((a) => a.missing).length;
  setSummary('invoice-attachments', atts.length || missingCount
    ? [atts.length ? `${atts.length} ${atts.length === 1 ? 'Anlage' : 'Anlagen'}` : 'Keine Anlage verfügbar', ...atts.slice(0, 2).map((x) => x.label || x.file.name),
      missingCount ? `${missingCount} ${missingCount === 1 ? 'Anlage fehlt' : 'Anlagen fehlen'} – bitte erneut hinzufügen` : '']
    : ['Keine Anlagen', 'z. B. Arbeitsnachweis hinzufügen'], missingCount > 0);
  updateFinishSummary();
}

// ---------------------------------------------------------------------------
// Vorschau ein-/ausblenden
// ---------------------------------------------------------------------------
const toggleBtn = $('#btn-toggle-preview');
const isPreviewVisible = () => !$('#preview-pane').classList.contains('collapsed');
// Nach dem Aufklappen den Zoom an die endgültige Breite anpassen
$('#preview-pane').addEventListener('transitionend', (e) => {
  if (e.target === e.currentTarget && isPreviewVisible()) fitPreview();
});
function updatePreviewVisibility() {
  const hasInvoice = !!currentInvoice();
  const visible = hasInvoice && state.showPreview;
  toggleBtn.hidden = !hasInvoice;
  toggleBtn.setAttribute('aria-pressed', String(visible));
  toggleBtn.title = visible ? 'Vorschau ausblenden' : 'Vorschau einblenden';
  toggleBtn.classList.toggle('off', !visible);
  const pane = $('#preview-pane');
  pane.classList.toggle('collapsed', !visible);
  pane.inert = !visible; // eingeklappt: nicht fokussierbar, nicht vorgelesen
  $('#layout').classList.toggle('no-preview', !visible);
  if (visible) schedulePreview(0);
}
toggleBtn.addEventListener('click', () => {
  state.showPreview = !state.showPreview;
  persistUi();
  updatePreviewVisibility();
});

function selectProject(id) {
  if (id === state.projectId) return;
  if (!confirmDiscard(['project', 'invoice'])) return;
  state.projectId = id;
  state.invoiceId = projectInvoices(id)[0]?.id ?? null;
  persistUi();
  loadForms({ animate: true, view: 'hub', history: 'push' });
}

function selectInvoice(id, mode = 'push') {
  if (id === state.invoiceId) return true;
  if (!confirmDiscard(['invoice'])) return false;
  state.invoiceId = id;
  persistUi();
  loadForms({ animate: true, history: mode });
  return true;
}

// ---------------------------------------------------------------------------
// Speichern (gruppenweise)
// ---------------------------------------------------------------------------
function saveGroup(group, { quiet = false } = {}) {
  let ok = true;
  if (group === 'contractor') {
    state.contractor = readForm(forms.contractor);
    ok = store.save('contractor', state.contractor);
  } else if (group === 'project') {
    const p = currentProject();
    if (!p) return false;
    Object.assign(p, readForm(forms.project), { updatedAt: new Date().toISOString() });
    ok = store.save('projects', state.projects);
  } else if (group === 'invoice') {
    const inv = currentInvoice();
    if (!inv) return false;
    Object.assign(inv, readForm(forms.invoice), { scopeHtml: editor.getHTML(), updatedAt: new Date().toISOString() });
    ok = store.save('invoices', state.invoices);
  }
  if (!ok) {
    toast('Speichern fehlgeschlagen – localStorage voll oder blockiert.', 'error');
    return false;
  }
  setDirty(group, false);
  renderSidebar();
  updateSummaries();
  if (!quiet) toast('Gespeichert');
  return true;
}

$$('[data-save]').forEach((btn) => btn.addEventListener('click', () => saveGroup(btn.dataset.save)));

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    const groups = Object.keys(state.dirty).filter((g) => state.dirty[g]);
    groups.forEach((g) => saveGroup(g, { quiet: true }));
    toast(groups.length ? 'Alle Änderungen gespeichert' : 'Keine ungespeicherten Änderungen');
  }
});

window.addEventListener('beforeunload', (e) => {
  if (Object.values(state.dirty).some(Boolean)) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Eingaben beobachten – über das form-Attribut können Felder auch außerhalb ihres <form> liegen
const groupOfForm = (f) => Object.keys(forms).find((g) => forms[g] === f);
document.addEventListener('input', (e) => {
  const group = e.target.form && groupOfForm(e.target.form);
  if (!group) return;
  setDirty(group, true);
  if (group === 'invoice' && ['stunden', 'stundensatz'].includes(e.target.name)) autoNetto();
  if (group === 'invoice') updateTotals();
  updateSummaries();
  schedulePreview();
});
Object.values(forms).forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

// ---------------------------------------------------------------------------
// Projekte & Abrechnungen anlegen / löschen
// ---------------------------------------------------------------------------
function createProject() {
  if (!confirmDiscard(['project', 'invoice'])) return;
  const p = {
    id: store.uid(),
    name: 'Neues Projekt',
    ag: { name: '', zusatz: '', strasse: '', plz: '', ort: '', land: '' },
    anrede: 'Sehr geehrte Damen und Herren,',
    projektAufRechnung: false,
    stundensatz: '',
    ustSatz: 19,
    zahlungsziel: 14,
    scopeTemplate: '',
    createdAt: new Date().toISOString(),
  };
  state.projects.push(p);
  store.save('projects', state.projects);
  state.projectId = p.id;
  state.invoiceId = null;
  persistUi();
  lastOpened.hub = 'project';
  loadForms({ animate: true, view: 'project', history: 'push' });
  forms.project.elements.name.select();
}
$('#btn-new-project').addEventListener('click', createProject);

$('#btn-delete-project').addEventListener('click', async () => {
  const p = currentProject();
  if (!p) return;
  const n = state.invoices.filter((i) => i.projectId === p.id).length;
  const sure = await confirmDialog({
    title: 'Projekt löschen?',
    text: `Das Projekt „${p.name || 'ohne Namen'}“${n ? ` und ${n === 1 ? 'seine Abrechnung' : `alle ${n} Abrechnungen`}` : ''} `
      + 'werden endgültig aus diesem Browser gelöscht. Das kann nicht rückgängig gemacht werden.',
    ok: 'Projekt löschen',
  });
  if (!sure) return;
  const removedIds = state.invoices.filter((i) => i.projectId === p.id).map((i) => i.id);
  state.projects = state.projects.filter((x) => x.id !== p.id);
  state.invoices = state.invoices.filter((i) => i.projectId !== p.id);
  removeAttachmentsOf(removedIds);
  store.save('projects', state.projects);
  store.save('invoices', state.invoices);
  state.projectId = state.projects[0]?.id ?? null;
  state.invoiceId = state.projectId ? projectInvoices(state.projectId)[0]?.id ?? null : null;
  setDirty('project', false);
  setDirty('invoice', false);
  persistUi();
  loadForms({ animate: true, view: 'hub' });
  toast(`Projekt „${p.name || 'ohne Namen'}“ gelöscht`);
});

function newInvoice(base = null) {
  const p = currentProject();
  if (!p) return;
  if (!confirmDiscard(['invoice'])) return;
  const datum = todayIso();
  const inv = base
    ? { ...structuredClone(base), id: store.uid(), nummer: suggestInvoiceNumber(datum), datum, createdAt: new Date().toISOString() }
    : {
      id: store.uid(),
      projectId: p.id,
      nummer: suggestInvoiceNumber(datum),
      datum,
      von: '',
      bis: '',
      stunden: '',
      stundensatz: p.stundensatz ?? '',
      netto: '',
      ustSatz: p.ustSatz ?? 19,
      zahlungsziel: p.zahlungsziel ?? 14,
      hinweis: toNum(p.ustSatz) === 0 ? 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.' : '',
      scopeHtml: p.scopeTemplate || '',
      createdAt: new Date().toISOString(),
    };
  state.invoices.push(inv);
  store.save('invoices', state.invoices);
  state.invoiceId = inv.id;
  persistUi();
  lastOpened.invoice = 'invoice-meta';
  loadForms({ animate: true, view: base ? 'invoice' : 'invoice-meta', history: 'push' });
}

$('#btn-new-invoice').addEventListener('click', () => newInvoice());
function duplicateInvoice(id = state.invoiceId) {
  const inv = state.invoices.find((i) => i.id === id);
  if (!inv) return;
  // Bei der geöffneten Abrechnung zuerst die aktuellen Eingaben übernehmen
  if (id === state.invoiceId && state.dirty.invoice) saveGroup('invoice', { quiet: true });
  const before = state.invoiceId;
  newInvoice(inv);
  if (state.invoiceId !== before) toast(`Abrechnung „${inv.nummer || 'ohne Nummer'}“ dupliziert`);
}
$('#btn-duplicate-invoice').addEventListener('click', () => duplicateInvoice());

async function deleteInvoice(id = state.invoiceId) {
  const inv = state.invoices.find((i) => i.id === id);
  if (!inv) return;
  const brutto = amounts(inv).brutto;
  const details = [fmtDate(inv.datum), eur.format(brutto)].filter(Boolean).join(', ');
  const sure = await confirmDialog({
    title: 'Abrechnung löschen?',
    text: `Die Abrechnung „${inv.nummer || 'ohne Nummer'}“${details ? ` (${details})` : ''} wird endgültig aus diesem Browser gelöscht. `
      + 'Das kann nicht rückgängig gemacht werden.',
    ok: 'Abrechnung löschen',
  });
  if (!sure) return;
  state.invoices = state.invoices.filter((i) => i.id !== inv.id);
  removeAttachmentsOf([inv.id]);
  if (!store.save('invoices', state.invoices)) {
    toast('Löschen fehlgeschlagen – localStorage nicht beschreibbar.', 'error');
    return;
  }
  if (inv.id === state.invoiceId) {
    state.invoiceId = projectInvoices(state.projectId)[0]?.id ?? null;
    setDirty('invoice', false);
    persistUi();
    loadForms({ animate: true, view: 'hub' });
  } else {
    // Eine andere Abrechnung wurde gelöscht – geöffnete Eingaben bleiben unberührt
    renderSidebar();
    updateWelcome();
  }
  toast(`Abrechnung „${inv.nummer || 'ohne Nummer'}“ gelöscht`);
}
$('#btn-delete-invoice').addEventListener('click', () => deleteInvoice());

// ---------------------------------------------------------------------------
// ⋯-Menü an den Abrechnungen in der Seitenleiste
// ---------------------------------------------------------------------------
const ICONS = {
  copy: '<path d="M9 9h10v10H9z"/><path d="M5 15V5h10"/>',
  pdf: '<path d="M12 4v11m-5-5 5 5 5-5"/><path d="M5 19h14"/>',
  word: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M9.5 12l1.2 5 1.3-3.5 1.3 3.5 1.2-5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
};
const invoiceMenu = document.createElement('div');
invoiceMenu.className = 'menu';
invoiceMenu.setAttribute('role', 'menu');
invoiceMenu.hidden = true;
document.body.append(invoiceMenu);
let menuTrigger = null;

function closeInvoiceMenu({ focusTrigger = false } = {}) {
  if (invoiceMenu.hidden) return;
  invoiceMenu.hidden = true;
  menuTrigger?.setAttribute('aria-expanded', 'false');
  menuTrigger?.closest('li')?.classList.remove('menu-open');
  if (focusTrigger) menuTrigger?.focus();
  menuTrigger = null;
}

function openInvoiceMenu(trigger, id) {
  const wasOpenHere = menuTrigger === trigger;
  closeInvoiceMenu();
  if (wasOpenHere) return; // zweiter Klick schließt
  const items = [
    { label: 'Duplizieren', icon: 'copy', run: () => duplicateInvoice(id) },
    { label: 'PDF herunterladen', icon: 'pdf', run: () => { if (selectInvoice(id)) downloadPdf(); } },
    { label: 'Word herunterladen (.docx)', icon: 'word', run: () => { if (selectInvoice(id)) downloadDocx(); } },
    { sep: true },
    { label: 'Rechnung löschen', icon: 'trash', danger: true, run: () => deleteInvoice(id) },
  ];
  invoiceMenu.replaceChildren(...items.map((it) => {
    if (it.sep) {
      const hr = document.createElement('div');
      hr.className = 'menu-sep';
      hr.setAttribute('role', 'separator');
      return hr;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.className = `menu-item${it.danger ? ' danger' : ''}`;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[it.icon]}</svg><span></span>`;
    b.querySelector('span').textContent = it.label;
    b.addEventListener('click', () => {
      closeInvoiceMenu();
      it.run();
    });
    return b;
  }));

  menuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  trigger.closest('li')?.classList.add('menu-open');
  invoiceMenu.hidden = false;
  // Unter dem Button ausrichten, bei Platzmangel nach oben öffnen
  const r = trigger.getBoundingClientRect();
  const mw = invoiceMenu.offsetWidth;
  const mh = invoiceMenu.offsetHeight;
  const left = Math.min(Math.max(8, r.right - mw), window.innerWidth - mw - 8);
  const below = r.bottom + 4 + mh < window.innerHeight - 8;
  invoiceMenu.style.left = `${left}px`;
  invoiceMenu.style.top = `${below ? r.bottom + 4 : r.top - mh - 4}px`;
  invoiceMenu.querySelector('.menu-item')?.focus();
}

invoiceMenu.addEventListener('keydown', (e) => {
  const items = [...invoiceMenu.querySelectorAll('.menu-item')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
  if (e.key === 'End') { e.preventDefault(); items.at(-1).focus(); }
  if (e.key === 'Escape') { e.preventDefault(); closeInvoiceMenu({ focusTrigger: true }); }
  if (e.key === 'Tab') closeInvoiceMenu();
});
document.addEventListener('pointerdown', (e) => {
  if (!invoiceMenu.hidden && !invoiceMenu.contains(e.target) && !menuTrigger?.contains(e.target)) closeInvoiceMenu();
});
window.addEventListener('resize', () => closeInvoiceMenu());
document.addEventListener('scroll', () => closeInvoiceMenu(), true);

// ---------------------------------------------------------------------------
// Leistungsteil aus einer Word-Rechnung importieren
// ---------------------------------------------------------------------------
const importDlg = $('#dlg-import');
const imp = { parsed: null, start: null, end: null, picking: false, html: '' };

function showImportStep(n) {
  $$('.import-step', importDlg).forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
  $$('.intro-steps .dot', importDlg).forEach((d, i) => d.classList.toggle('active', i === n - 1));
  $('#import-back').hidden = n === 1;
  $('#import-ok').hidden = n === 1;
}

function openImport(file) {
  if (!currentInvoice()) return;
  Object.assign(imp, { parsed: null, start: null, end: null, picking: false, html: '' });
  showImportStep(1);
  importDlg.showModal();
  if (file) loadImportFile(file);
}

async function loadImportFile(file) {
  if (!/\.docx$/i.test(file.name) && !file.type.includes('wordprocessingml')) {
    toast(/\.doc$/i.test(file.name) ? 'Bitte die .doc-Datei vorher in Word als .docx speichern.' : 'Bitte eine Word-Datei (.docx) wählen.', 'error');
    return;
  }
  try {
    const { readDocx } = await import('./docx-import.js');
    imp.parsed = await readDocx(file);
  } catch (e) {
    console.error(e);
    toast(e.message, 'error');
    return;
  }
  if (!imp.parsed.blocks.length) { toast('Das Dokument enthält keinen Text.', 'error'); return; }
  const s = imp.parsed.suggestion;
  imp.start = s?.start ?? null;
  imp.end = s?.end ?? null;
  imp.picking = false;
  $('#import-file').textContent = `${file.name} · ${imp.parsed.blocks.length} Blöcke`;
  const d = imp.parsed.data;
  $('#import-data-wrap').hidden = !d;
  if (d) $('#import-data-info').textContent = `(Nr. ${d.nummer || '–'}${d.datum ? `, ${fmtDate(d.datum)}` : ''}${d.netto ? `, ${eur.format(Number(d.netto) || 0)} netto` : ''})`;
  renderImportBlocks();
  showImportStep(2);
  importDlg.querySelector('.import-blocks .sel')?.scrollIntoView({ block: 'nearest' });
}

function importHint() {
  const s = imp.parsed?.suggestion;
  if (imp.picking) return 'Jetzt auf den letzten Block des Leistungsteils klicken.';
  if (imp.start == null) return 'Klicke auf den ersten Block des Leistungsteils.';
  const n = imp.end - imp.start + 1;
  const what = `${n} ${n === 1 ? 'Block' : 'Blöcke'} ausgewählt.`;
  if (s && s.start === imp.start && s.end === imp.end) {
    if (s.source === 'marker') return `Mit Daftar erstellte Datei erkannt – der Leistungsbereich ist exakt markiert. ${what}`;
    if (s.source === 'heuristic') return `Vorschlag: alles nach „${s.from}“ bis vor die Summen. ${what} Zum Ändern auf den ersten Block klicken.`;
    if (s.source === 'table') return `Vorschlag: die erste Tabelle. ${what} Zum Ändern auf den ersten Block klicken.`;
  }
  return `${what} Zum Ändern erneut auf den ersten Block klicken.`;
}

function renderImportBlocks() {
  const ol = $('#import-blocks');
  ol.replaceChildren(...imp.parsed.blocks.map((b, i) => {
    const li = document.createElement('li');
    const inRange = imp.start != null && i >= imp.start && i <= (imp.end ?? imp.start);
    li.className = `${b.kind}${inRange ? ' sel' : ''}${i === imp.start ? ' first' : ''}${i === imp.end ? ' last' : ''}${b.kind === 'p' && !b.text ? ' empty' : ''}`;
    li.tabIndex = 0;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = b.kind === 'table' ? `Tabelle ${b.rows}×${b.cols}` : b.heading ? 'Überschrift' : b.list ? (b.list === 'bullet' ? '• Liste' : '1. Liste') : b.tabs ? '⇥ Spalten' : '¶';
    const text = document.createElement('span');
    text.className = 'txt';
    text.textContent = b.text ? (b.text.length > 140 ? `${b.text.slice(0, 140)} …` : b.text) : '(leerer Absatz)';
    li.append(badge, text);
    const pick = () => {
      if (!imp.picking) { imp.start = i; imp.end = i; imp.picking = true; }
      else { imp.end = Math.max(i, imp.start); imp.start = Math.min(i, imp.start); imp.picking = false; }
      renderImportBlocks();
    };
    li.addEventListener('click', pick);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return li;
  }));
  $('#import-hint').textContent = importHint();
  updateImportPreview();
}

async function updateImportPreview() {
  const box = $('#import-preview');
  if (imp.start == null) { imp.html = ''; box.innerHTML = '<p class="muted">Noch kein Bereich gewählt.</p>'; $('#import-ok').disabled = true; return; }
  const { blocksRangeToHtml } = await import('./docx-import.js');
  imp.html = blocksRangeToHtml(imp.parsed, imp.start, imp.end ?? imp.start);
  box.innerHTML = imp.html || '<p class="muted">Der gewählte Bereich enthält keinen Text.</p>';
  $('#import-ok').disabled = !imp.html;
}

function applyImport() {
  if (!imp.html) return;
  const mode = importDlg.querySelector('input[name="import-mode"]:checked')?.value;
  const current = editor.getHTML();
  editor.setHTML(mode === 'append' && current ? current + imp.html : imp.html);
  let dataApplied = false;
  const d = imp.parsed.data;
  if (d && !$('#import-data-wrap').hidden && $('#import-data').checked) {
    for (const [k, v] of Object.entries(d)) {
      const el = forms.invoice.elements[k];
      if (el && v !== '') { el.value = v; dataApplied = true; }
    }
  }
  setDirty('invoice', true);
  updateTotals();
  updateSummaries();
  schedulePreview();
  importDlg.close();
  toast(dataApplied ? 'Leistungsteil und Rechnungsdaten übernommen – bitte prüfen und speichern.' : 'Leistungsteil übernommen – bitte prüfen und speichern.');
}

$('#btn-scope-import').addEventListener('click', () => openImport());
$('#import-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadImportFile(f); });
$('#import-ok').addEventListener('click', applyImport);
$('#import-back').addEventListener('click', () => showImportStep(1));
$('#import-cancel').addEventListener('click', () => importDlg.close());
const importDrop = $('#import-drop');
importDrop.addEventListener('dragover', (e) => { e.preventDefault(); importDrop.classList.add('over'); });
importDrop.addEventListener('dragleave', () => importDrop.classList.remove('over'));
importDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  importDrop.classList.remove('over');
  if (e.dataTransfer.files[0]) loadImportFile(e.dataTransfer.files[0]);
});

// Leistungsumfang als Projektvorlage
$('#btn-scope-store').addEventListener('click', () => {
  const p = currentProject();
  if (!p) return;
  p.scopeTemplate = editor.getHTML();
  store.save('projects', state.projects);
  toast('Leistungsumfang als Projektvorlage gespeichert');
});
$('#btn-scope-load').addEventListener('click', () => {
  const p = currentProject();
  if (!p?.scopeTemplate) { toast('Für dieses Projekt ist noch keine Vorlage gespeichert.', 'error'); return; }
  if (editor.getHTML() && !confirm('Aktuellen Leistungsumfang durch die Projektvorlage ersetzen?')) return;
  editor.setHTML(p.scopeTemplate);
  setDirty('invoice', true);
  schedulePreview();
});

// ---------------------------------------------------------------------------
// Beträge
// ---------------------------------------------------------------------------
function autoNetto() {
  const f = forms.invoice.elements;
  const st = toNum(f.stunden.value);
  const rate = toNum(f.stundensatz.value);
  if (st > 0 && rate > 0) f.netto.value = round2(st * rate).toFixed(2);
}

function amounts(inv) {
  const netto = round2(toNum(inv.netto));
  const satz = toNum(inv.ustSatz);
  const ust = round2((netto * satz) / 100);
  return { netto, satz, ust, brutto: round2(netto + ust) };
}

function updateTotals() {
  const a = amounts(readForm(forms.invoice));
  $('#totals').innerHTML = `
    <div><span>Netto</span><b>${eur.format(a.netto)}</b></div>
    <div><span>USt. ${pct.format(a.satz)} %</span><b>${eur.format(a.ust)}</b></div>
    <div class="sum"><span>Brutto</span><b>${eur.format(a.brutto)}</b></div>`;
}

// ---------------------------------------------------------------------------
// Anlagen – dauerhaft in IndexedDB (files.js), Verzeichnis im localStorage
// ---------------------------------------------------------------------------
function currentAttachments() {
  if (!state.invoiceId) return [];
  if (!state.attachments.has(state.invoiceId)) state.attachments.set(state.invoiceId, []);
  return state.attachments.get(state.invoiceId);
}
/** Anlagen mit vorhandener Datei (ohne „fehlt“-Hinweise) – für Vorschau und PDF. */
const usableAttachments = (invoiceId = state.invoiceId) => (state.attachments.get(invoiceId) || []).filter((a) => !a.missing);

function attachmentRecord(att, invoiceId, order) {
  return {
    id: att.id,
    invoiceId,
    order,
    label: att.label,
    name: att.file.name,
    type: att.file.type,
    size: att.file.size,
    kind: att.kind,
    pages: att.pages,
    addedAt: att.addedAt,
  };
}

/** Verzeichnis im localStorage: welche Anlagen zu welcher Abrechnung gespeichert sind. */
function writeAttachmentIndex() {
  const idx = {};
  for (const [invId, list] of state.attachments) {
    const items = list.filter((a) => a.saved || a.missing).map((a) => ({ id: a.id, label: a.label, name: a.missing ? a.name : a.file.name }));
    if (items.length) idx[invId] = items;
  }
  store.save('attachmentIndex', idx);
}

let storageWarned = false;
function attachmentStorageProblem(e) {
  console.error(e);
  if (storageWarned) return;
  storageWarned = true;
  toast(files.isQuotaError(e)
    ? 'Der Speicher des Browsers ist voll. Neue Anlagen sind nur bis zum Neuladen der Seite verfügbar.'
    : 'Anlagen können in diesem Browser nicht gespeichert werden. Sie sind nur bis zum Neuladen der Seite verfügbar.', 'error');
}

let persistAsked = false;
async function saveNewAttachments(invoiceId, atts) {
  const list = state.attachments.get(invoiceId) || [];
  try {
    await files.addAttachments(atts.map((a) => ({ meta: attachmentRecord(a, invoiceId, list.indexOf(a)), blob: a.file })));
    atts.forEach((a) => { a.saved = true; });
    if (!persistAsked) { persistAsked = true; files.requestPersist(); }
  } catch (e) {
    attachmentStorageProblem(e);
  }
  writeAttachmentIndex();
  if (invoiceId === state.invoiceId) renderAttachments();
}

/** Bezeichnungen, Reihenfolge und Seitenzahlen speichern (verzögert, pro Abrechnung). */
const metaTimers = new Map();
function persistAttachmentMeta(invoiceId = state.invoiceId) {
  clearTimeout(metaTimers.get(invoiceId));
  metaTimers.set(invoiceId, setTimeout(async () => {
    metaTimers.delete(invoiceId);
    const list = state.attachments.get(invoiceId) || [];
    const recs = list.map((a, i) => (a.saved ? attachmentRecord(a, invoiceId, i) : null)).filter(Boolean);
    try { if (recs.length) await files.updateMeta(recs); } catch (e) { attachmentStorageProblem(e); }
    writeAttachmentIndex();
  }, 400));
}

function removeAttachmentsOf(invoiceIds) {
  for (const id of invoiceIds) {
    (state.attachments.get(id) || []).forEach((a) => a.url && URL.revokeObjectURL(a.url));
    state.attachments.delete(id);
  }
  writeAttachmentIndex();
  files.deleteByInvoices(invoiceIds).catch(attachmentStorageProblem);
}

function attachmentFromRecord(r) {
  const file = r.blob instanceof File ? r.blob : new File([r.blob], r.name || 'Anlage', { type: r.type || r.blob.type });
  const kind = r.kind || (file.type === 'application/pdf' ? 'pdf' : 'image');
  return {
    id: r.id, file, kind, label: r.label || DEFAULT_ATTACHMENT_LABEL, pages: r.pages ?? (kind === 'pdf' ? null : 1),
    url: kind === 'image' ? URL.createObjectURL(file) : null, saved: true, addedAt: r.addedAt,
  };
}

/** Beim Start: gespeicherte Anlagen laden, verwaiste löschen, fehlende Dateien als Hinweis zeigen. */
async function loadStoredAttachments() {
  const index = store.load('attachmentIndex', {});
  const invoiceIds = new Set(state.invoices.map((i) => i.id));
  let records = [];
  try {
    records = await files.getAll();
  } catch (e) {
    console.error(e);
  }
  const orphans = records.filter((r) => !invoiceIds.has(r.invoiceId) || !r.blob).map((r) => r.id);
  if (orphans.length) files.deleteAttachments(orphans).catch(() => {});

  const byInvoice = new Map();
  records
    .filter((r) => invoiceIds.has(r.invoiceId) && r.blob)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .forEach((r) => {
      if (!byInvoice.has(r.invoiceId)) byInvoice.set(r.invoiceId, []);
      byInvoice.get(r.invoiceId).push(attachmentFromRecord(r));
    });
  // Im Verzeichnis eingetragen, aber Datei nicht mehr vorhanden → Hinweis „erneut hochladen“
  let missing = 0;
  for (const [invId, items] of Object.entries(index)) {
    if (!invoiceIds.has(invId)) continue;
    const list = byInvoice.get(invId) || [];
    const have = new Set(list.map((a) => a.id));
    items.forEach((it, pos) => {
      if (have.has(it.id)) return;
      missing += 1;
      list.splice(Math.min(pos, list.length), 0, { id: it.id, label: it.label, name: it.name, missing: true, kind: 'missing' });
    });
    if (list.length) byInvoice.set(invId, list);
  }
  for (const [invId, list] of byInvoice) {
    const session = (state.attachments.get(invId) || []).filter((a) => !list.some((x) => x.id === a.id));
    state.attachments.set(invId, [...list, ...session]);
  }
  writeAttachmentIndex();
  renderAttachments();
  attachmentsChanged();
  if (missing) toast(`${missing} gespeicherte ${missing === 1 ? 'Anlage ist' : 'Anlagen sind'} nicht mehr im Browser vorhanden – bitte erneut hinzufügen.`, 'error');
}

const DEFAULT_ATTACHMENT_LABEL = 'Arbeitsnachweis';
const isAllowedFile = (f) => f.type === 'application/pdf' || f.type.startsWith('image/');
const fileSize = (bytes) => {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

function makeAttachment(file, label = DEFAULT_ATTACHMENT_LABEL) {
  const isPdf = file.type === 'application/pdf';
  return {
    id: store.uid(),
    file,
    label,
    kind: isPdf ? 'pdf' : 'image',
    url: isPdf ? null : URL.createObjectURL(file),
    pages: isPdf ? null : 1,
    saved: false,
    addedAt: new Date().toISOString(),
  };
}

async function countPdfPages(att) {
  if (att.kind !== 'pdf') return;
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(await att.file.arrayBuffer(), { ignoreEncryption: true });
    att.pages = doc.getPageCount();
  } catch {
    att.pages = null;
  }
}

const attachmentsChanged = debounce(() => { schedulePreview(); updateSummaries(); }, 250);

function attachmentMeta(att) {
  const parts = [att.file.name, fileSize(att.file.size)];
  if (att.kind === 'pdf') parts.push(att.pages ? `${att.pages} ${att.pages === 1 ? 'Seite' : 'Seiten'}` : 'PDF');
  return parts.join(' · ');
}

/** Hinweis-Eintrag für eine gespeicherte Anlage, deren Datei nicht mehr vorhanden ist. */
function renderMissingAttachment(att, list) {
  const li = document.createElement('li');
  li.className = 'att-item missing';
  li.innerHTML = `<span class="thumb missing" aria-hidden="true">!</span>
    <span class="meta"><strong class="missing-title"></strong><span class="name"></span></span>`;
  li.querySelector('.missing-title').textContent = att.label || 'Anlage';
  li.querySelector('.name').textContent = `${att.name ? `${att.name} · ` : ''}Datei ist nicht mehr im Browser gespeichert – bitte erneut hinzufügen.`;
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'btn small primary';
  again.textContent = 'Erneut hinzufügen';
  again.addEventListener('click', () => openUpload(null, { replace: att }));
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn small ghost danger';
  del.title = 'Hinweis entfernen';
  del.setAttribute('aria-label', `Hinweis zu ${att.label} entfernen`);
  del.textContent = '✕';
  del.addEventListener('click', () => {
    list.splice(list.indexOf(att), 1);
    writeAttachmentIndex();
    renderAttachments();
    attachmentsChanged();
  });
  li.append(again, del);
  return li;
}

function thumbFor(att) {
  const t = document.createElement('span');
  t.className = `thumb ${att.kind}`;
  if (att.url) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = att.url;
    t.append(img);
  } else {
    t.textContent = 'PDF';
  }
  return t;
}

function renderAttachments() {
  const ul = $('#attachment-list');
  ul.replaceChildren();
  currentAttachments().forEach((att, idx, list) => {
    if (att.missing) { ul.append(renderMissingAttachment(att, list)); return; }
    const li = document.createElement('li');
    li.className = 'att-item';
    li.append(thumbFor(att));
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.innerHTML = '<label class="att-label"><span>Bezeichnung</span><input class="label-input" /></label><span class="name"></span>';
    const inp = meta.querySelector('input');
    inp.value = att.label;
    inp.addEventListener('input', () => { att.label = inp.value; attachmentsChanged(); persistAttachmentMeta(); });
    meta.querySelector('.name').textContent = attachmentMeta(att);
    if (!att.saved) {
      const badge = document.createElement('span');
      badge.className = 'unsaved-badge';
      badge.textContent = 'nur bis zum Neuladen';
      badge.title = 'Diese Anlage konnte nicht im Browser gespeichert werden.';
      meta.querySelector('.name').append(' · ', badge);
    }
    li.append(meta);
    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'btn small ghost';
    up.title = 'Nach oben';
    up.setAttribute('aria-label', `${att.label} nach oben verschieben`);
    up.textContent = '↑';
    up.disabled = idx === 0;
    up.addEventListener('click', () => {
      [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
      renderAttachments();
      attachmentsChanged();
      persistAttachmentMeta();
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small ghost danger';
    del.title = 'Entfernen';
    del.setAttribute('aria-label', `${att.label} entfernen`);
    del.textContent = '✕';
    del.addEventListener('click', () => {
      list.splice(list.indexOf(att), 1);
      if (att.url) URL.revokeObjectURL(att.url);
      if (att.saved) files.deleteAttachments([att.id]).catch(attachmentStorageProblem);
      writeAttachmentIndex();
      persistAttachmentMeta();
      renderAttachments();
      attachmentsChanged();
    });
    li.append(up, del);
    ul.append(li);
  });
}

// ---- Dialog „Anlage hinzufügen“ (Schritt 1: Datei, Schritt 2: Bezeichnung) ----
const uploadDlg = $('#dlg-upload');
let pendingUploads = [];
let uploadReplace = null; // fehlende Anlage, die ersetzt werden soll

function showUploadStep(n) {
  $$('.upload-step', uploadDlg).forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
  $$('.intro-steps .dot', uploadDlg).forEach((d, i) => d.classList.toggle('active', i === n - 1));
  $('#upload-back').hidden = n === 1;
  $('#upload-ok').hidden = n === 1;
  if (n === 2) {
    const first = $('#upload-items input');
    first?.focus();
    first?.select();
  }
}

function discardPending() {
  pendingUploads.forEach((a) => a.url && URL.revokeObjectURL(a.url));
  pendingUploads = [];
}

function openUpload(fileList, { replace = null } = {}) {
  if (!currentInvoice()) return;
  discardPending();
  uploadReplace = replace;
  $('#upload-items').replaceChildren();
  showUploadStep(1);
  uploadDlg.showModal();
  if (fileList?.length) addPending(fileList);
}

function addPending(files) {
  const all = [...files];
  const ok = all.filter(isAllowedFile);
  if (ok.length < all.length) toast('Nur PDF- und Bilddateien können angehängt werden.', 'error');
  if (!ok.length) return;
  pendingUploads.push(...ok.map((f) => makeAttachment(f, uploadReplace?.label || DEFAULT_ATTACHMENT_LABEL)));
  renderPending();
  showUploadStep(2);
}

function renderPending() {
  const ul = $('#upload-items');
  ul.replaceChildren(...pendingUploads.map((att) => {
    const li = document.createElement('li');
    li.className = 'att-item';
    li.append(thumbFor(att));
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.innerHTML = '<label class="att-label"><span>Bezeichnung</span><input class="label-input" /></label><span class="name"></span>';
    const inp = meta.querySelector('input');
    inp.value = att.label;
    inp.addEventListener('input', () => { att.label = inp.value; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmUpload(); } });
    meta.querySelector('.name').textContent = attachmentMeta(att);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small ghost danger';
    del.textContent = '✕';
    del.title = 'Nicht hinzufügen';
    del.addEventListener('click', () => {
      pendingUploads.splice(pendingUploads.indexOf(att), 1);
      if (att.url) URL.revokeObjectURL(att.url);
      if (pendingUploads.length) renderPending();
      else showUploadStep(1);
    });
    li.append(meta, del);
    return li;
  }));
}

function confirmUpload() {
  if (!pendingUploads.length) return;
  const added = pendingUploads;
  pendingUploads = [];
  added.forEach((a) => { a.label = a.label.trim() || DEFAULT_ATTACHMENT_LABEL; });
  const list = currentAttachments();
  const invoiceId = state.invoiceId;
  const pos = uploadReplace ? list.indexOf(uploadReplace) : -1;
  if (pos >= 0) list.splice(pos, 1, ...added); // fehlende Anlage an gleicher Stelle ersetzen
  else list.push(...added);
  uploadReplace = null;
  uploadDlg.close();
  renderAttachments();
  attachmentsChanged();
  toast(added.length === 1 ? `Anlage „${added[0].label}“ hinzugefügt` : `${added.length} Anlagen hinzugefügt`);
  // Seitenzahl der PDFs ermitteln, dann dauerhaft speichern
  Promise.all(added.map(countPdfPages)).then(async () => {
    await saveNewAttachments(invoiceId, added);
    persistAttachmentMeta(invoiceId);
    attachmentsChanged();
  });
}

$('#btn-add-attachment').addEventListener('click', () => openUpload());
$('#upload-input').addEventListener('change', (e) => { addPending(e.target.files); e.target.value = ''; });
$('#upload-ok').addEventListener('click', confirmUpload);
$('#upload-back').addEventListener('click', () => showUploadStep(1));
$('#upload-cancel').addEventListener('click', () => uploadDlg.close());
uploadDlg.addEventListener('close', () => { discardPending(); uploadReplace = null; });

const uploadDrop = $('#upload-drop');
uploadDrop.addEventListener('dragover', (e) => { e.preventDefault(); uploadDrop.classList.add('over'); });
uploadDrop.addEventListener('dragleave', () => uploadDrop.classList.remove('over'));
uploadDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadDrop.classList.remove('over');
  addPending(e.dataTransfer.files);
});

// Dateien direkt auf die Anlagen-Ansicht ziehen → Dialog öffnet gleich bei Schritt 2
const attachBody = $('#attach-body');
attachBody.addEventListener('dragover', (e) => { e.preventDefault(); attachBody.classList.add('over'); });
attachBody.addEventListener('dragleave', (e) => { if (!attachBody.contains(e.relatedTarget)) attachBody.classList.remove('over'); });
attachBody.addEventListener('drop', (e) => {
  e.preventDefault();
  attachBody.classList.remove('over');
  if (e.dataTransfer.files.length) openUpload(e.dataTransfer.files);
});
// Versehentlich daneben fallen gelassene Dateien nicht im Browser öffnen
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Daten für die Vorlage
// ---------------------------------------------------------------------------
export const PLACEHOLDERS = [
  ['an_name', 'Auftragnehmer: Name / Firma'],
  ['an_strasse', 'Auftragnehmer: Straße'],
  ['an_plz', 'Auftragnehmer: PLZ'],
  ['an_ort', 'Auftragnehmer: Ort'],
  ['an_telefon', 'Auftragnehmer: Telefon'],
  ['an_email', 'Auftragnehmer: E-Mail'],
  ['an_steuernummer', 'Auftragnehmer: Steuernummer'],
  ['{{#zeige_steuernummer}} … {{/zeige_steuernummer}}', 'Bedingung: nur wenn eine Steuernummer eingetragen ist'],
  ['an_ustid', 'Auftragnehmer: USt-IdNr.'],
  ['{{#zeige_ustid}} … {{/zeige_ustid}}', 'Bedingung: nur wenn eine USt-IdNr. eingetragen ist'],
  ['an_bank', 'Auftragnehmer: Bank'],
  ['an_iban', 'Auftragnehmer: IBAN'],
  ['an_bic', 'Auftragnehmer: BIC'],
  ['ag_name', 'Auftraggeber: Name / Firma'],
  ['ag_zusatz', 'Auftraggeber: Adresszusatz'],
  ['ag_strasse', 'Auftraggeber: Straße'],
  ['ag_plz', 'Auftraggeber: PLZ'],
  ['ag_ort', 'Auftraggeber: Ort'],
  ['ag_land', 'Auftraggeber: Land'],
  ['anrede', 'Anrede (aus dem Projekt)'],
  ['projekt', 'Projektname'],
  ['{{#zeige_projekt}} … {{/zeige_projekt}}', 'Bedingung: nur wenn „Projektname auf der Rechnung anzeigen“ angehakt ist'],
  ['rechnungsnummer', 'Rechnungsnummer'],
  ['rechnungsdatum', 'Rechnungsdatum (TT.MM.JJJJ)'],
  ['leistungszeitraum', 'Leistungszeitraum (von – bis)'],
  ['{{#zeige_leistungszeitraum}} … {{/zeige_leistungszeitraum}}', 'Bedingung: nur wenn ein Leistungszeitraum eingetragen ist'],
  ['stunden', 'Stunden'],
  ['stundensatz', 'Stundensatz (€)'],
  ['netto', 'Nettobetrag (€)'],
  ['ust_satz', 'USt.-Satz (z. B. „19 %“)'],
  ['ust_betrag', 'USt.-Betrag (€)'],
  ['brutto', 'Rechnungsbetrag brutto (€)'],
  ['zahlungsziel', 'Zahlungsziel in Tagen'],
  ['faellig_am', 'Fälligkeitsdatum (TT.MM.JJJJ)'],
  ['hinweis', 'Hinweistext'],
  ['leistungen', 'Leistungsumfang aus dem Editor – muss allein in einem eigenen Absatz stehen'],
];

function buildData() {
  const c = readForm(forms.contractor);
  const p = readForm(forms.project);
  const i = readForm(forms.invoice);
  const a = amounts(i);
  const zeitraum = i.von && i.bis && i.von !== i.bis
    ? `${fmtDate(i.von)} – ${fmtDate(i.bis)}`
    : fmtDate(i.von || i.bis);
  const data = {
    projekt: p.name,
    zeige_projekt: !!p.projektAufRechnung,
    anrede: p.anrede,
    rechnungsnummer: i.nummer,
    rechnungsdatum: fmtDate(i.datum),
    leistungszeitraum: zeitraum,
    zeige_leistungszeitraum: !!zeitraum,
    stunden: i.stunden === '' ? '' : num.format(i.stunden),
    stundensatz: i.stundensatz === '' ? '' : eur.format(i.stundensatz),
    netto: eur.format(a.netto),
    ust_satz: `${pct.format(a.satz)} %`,
    ust_betrag: eur.format(a.ust),
    brutto: eur.format(a.brutto),
    zahlungsziel: String(i.zahlungsziel ?? ''),
    faellig_am: fmtDate(addDays(i.datum, i.zahlungsziel)),
    hinweis: i.hinweis,
  };
  for (const [k, v] of Object.entries(c)) data[`an_${k}`] = v;
  data.zeige_steuernummer = !!c.steuernummer;
  data.zeige_ustid = !!c.ustid;
  for (const [k, v] of Object.entries(p.ag || {})) data[`ag_${k}`] = v;
  return data;
}

async function getTemplate() {
  return state.templateOverride?.buf ?? getDefaultTemplate();
}

// ---------------------------------------------------------------------------
// Vorschau
// ---------------------------------------------------------------------------
const previewEl = $('#preview');
const statusEl = $('#preview-status');
let previewToken = 0;

// Welche Abrechnung die Vorschau zuletzt gezeigt hat – bei einem Wechsel wird kurz aus- und wieder eingeblendet.
let previewShownInvoice = null;
const PREVIEW_FADE_MS = 170;
// Geänderte Stellen 10 Sekunden lang markieren (nur innerhalb derselben Abrechnung und Vorlage)
const previewMarker = createPreviewMarker();

async function renderPreview() {
  const token = ++previewToken;
  if (!isPreviewVisible()) return;
  if (!currentInvoice()) {
    previewEl.classList.remove('switching');
    previewEl.innerHTML = '<div class="preview-empty">Wähle oder erstelle eine Abrechnung, um die Vorschau zu sehen.</div>';
    previewEl.style.zoom = '';
    statusEl.textContent = '';
    previewShownInvoice = null;
    return;
  }
  const invoiceId = state.invoiceId;
  const switching = previewShownInvoice !== null && previewShownInvoice !== invoiceId && !reducedMotion();
  // Ausblenden läuft parallel zum Rendern; eingeblendet wird erst, wenn beides fertig ist
  const fadedOut = switching
    ? (previewEl.classList.add('switching'), new Promise((r) => { setTimeout(r, PREVIEW_FADE_MS); }))
    : null;
  statusEl.textContent = 'aktualisiere …';
  try {
    const buf = await getTemplate();
    const tmp = document.createElement('div');
    const pages = await renderPages(tmp, { templateBuf: buf, data: buildData(), scopeHtml: editor.getHTML() });
    if (token !== previewToken) return;
    // Jede A4-Seite mit Seitenangabe darunter anzeigen
    const styleHost = tmp.firstElementChild;
    const attPages = await renderAttachmentPreviews(usableAttachments());
    if (token !== previewToken) return;
    const all = [...pages.map((page) => ({ page })), ...attPages];
    const total = all.reduce((n, x) => n + (x.count || 1), 0);
    let no = 0;
    const sheets = all.map(({ page, count = 1, note }) => {
      const sheet = document.createElement('div');
      sheet.className = 'rt-sheet';
      const label = document.createElement('div');
      label.className = 'rt-page-label';
      const from = no + 1;
      no += count;
      label.textContent = count > 1 ? `Seiten ${from}–${no} von ${total}` : `Seite ${from} von ${total}`;
      if (note) label.textContent += ` · ${note}`;
      sheet.append(page, label);
      return sheet;
    });
    if (fadedOut) await fadedOut;
    if (token !== previewToken) return;
    const scroller = previewEl.parentElement;
    // Andere Abrechnung: oben beginnen; gleiche Abrechnung (Tippen): Scrollposition halten
    const scrollTop = switching ? 0 : scroller.scrollTop;
    const oldPages = switching ? [] : [...previewEl.querySelectorAll('.rt-page:not(.rt-attach-page)')];
    const drawRemoved = previewMarker.apply(oldPages, pages, `${invoiceId}|${state.templateOverride?.name || 'standard'}`);
    previewEl.replaceChildren(styleHost, ...sheets);
    fitPreview();
    drawRemoved();
    scroller.scrollTop = scrollTop;
    previewShownInvoice = invoiceId;
    // immer wieder einblenden – auch wenn ein abgebrochener Wechsel die Klasse hinterlassen hat
    requestAnimationFrame(() => previewEl.classList.remove('switching'));
    const parts = [`${total} ${total === 1 ? 'Seite' : 'Seiten'}`];
    if (state.templateOverride) parts.push(`Vorlage: ${state.templateOverride.name}`);
    statusEl.textContent = parts.join(' · ');
    statusEl.classList.toggle('multi', pages.length > 1);
    statusEl.title = pages.length > 1 ? `Die Rechnung selbst umfasst ${pages.length} Seiten.` : '';
  } catch (e) {
    if (token !== previewToken) return;
    console.error(e);
    previewEl.classList.remove('switching');
    previewEl.innerHTML = '<div class="preview-empty error"></div>';
    previewEl.firstChild.textContent = e.message;
    statusEl.textContent = 'Fehler';
  }
}
const schedulePreviewDebounced = debounce(renderPreview, 450);
function schedulePreview(delay) {
  if (delay === 0) renderPreview();
  else schedulePreviewDebounced();
}

function fitPreview() {
  const pages = [...previewEl.querySelectorAll('.rt-page')];
  if (!pages.length) return;
  previewEl.style.zoom = '1';
  const avail = previewEl.parentElement.clientWidth - 32;
  // Breiteste Seite zählt (Querformat-Seiten sind breiter als Hochformat)
  const widest = Math.max(...pages.map((p) => p.offsetWidth));
  const z = Math.min(1, avail / widest);
  previewEl.style.zoom = String(z);
}
new ResizeObserver(debounce(fitPreview, 100)).observe($('.preview-scroll'));

// ---------------------------------------------------------------------------
// PDF herunterladen
// ---------------------------------------------------------------------------
const safeName = (s) => (s || '').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^_+|_+$/g, '');

const DOWNLOADS = {
  pdf: { label: 'PDF', ext: 'pdf', busy: 'PDF wird erstellt …' },
  docx: { label: 'Word-Datei', ext: 'docx', busy: 'Word-Datei wird erstellt …' },
};

/** Abrechnung als PDF oder Word (.docx) herunterladen – jeweils inkl. Anlagen. */
const documentFileName = (data, ext) => `Rechnung_${safeName(data.rechnungsnummer) || 'ohne-Nummer'}${data.ag_name ? `_${safeName(data.ag_name)}` : ''}.${ext}`;

async function downloadDocument(kind = 'pdf') {
  const cfg = DOWNLOADS[kind];
  if (!currentInvoice()) { toast('Bitte zuerst eine Abrechnung auswählen.', 'error'); return; }
  const busy = $('#busy');
  $('#busy-text').textContent = cfg.busy;
  busy.hidden = false;
  try {
    const data = buildData();
    const input = { templateBuf: await getTemplate(), data, scopeHtml: editor.getHTML(), attachments: usableAttachments(), invoice: readForm(forms.invoice) };
    let blob;
    if (kind === 'docx') {
      const { buildDocx } = await import('./docx-export.js');
      blob = await buildDocx(input);
    } else {
      blob = new Blob([await buildPdf(input)], { type: 'application/pdf' });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = documentFileName(data, cfg.ext);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (Object.values(state.dirty).some(Boolean)) toast(`${cfg.label} erstellt – Hinweis: Es gibt noch ungespeicherte Änderungen.`);
    else toast(`${cfg.label} erstellt`);
  } catch (e) {
    console.error(e);
    toast(`${cfg.label} konnte nicht erstellt werden: ${e.message}`, 'error');
  } finally {
    busy.hidden = true;
  }
}
const downloadPdf = () => downloadDocument('pdf');
const downloadDocx = () => downloadDocument('docx');

// ---------------------------------------------------------------------------
// Rechnung fertigstellen: Vollständigkeit prüfen, dann Dateien laden
// ---------------------------------------------------------------------------
const filled = (v) => v != null && String(v).trim() !== '';

/** Pflichtangaben einer Rechnung – nur „ausgefüllt?“, keine inhaltliche Prüfung. */
function invoiceChecks() {
  const c = readForm(forms.contractor);
  const ag = readForm(forms.project).ag || {};
  const i = readForm(forms.invoice);
  const address = (o) => filled(o.strasse) && filled(o.plz) && filled(o.ort);
  const dirty = Object.values(state.dirty).some(Boolean);
  return [
    { group: 'Auftragnehmer', view: 'contractor', items: [
      { label: 'Name / Firma', ok: filled(c.name) },
      { label: 'Anschrift (Straße, PLZ, Ort)', ok: address(c) },
      { label: 'Steuernummer oder USt-IdNr.', ok: filled(c.steuernummer) || filled(c.ustid) },
      { label: 'Bankverbindung (IBAN)', ok: filled(c.iban) },
    ] },
    { group: 'Auftraggeber', view: 'project', items: [
      { label: 'Name / Firma', ok: filled(ag.name) },
      { label: 'Anschrift (Straße, PLZ, Ort)', ok: address(ag) },
    ] },
    { group: 'Rechnungsdaten', view: 'invoice-meta', items: [
      { label: 'Rechnungsnummer', ok: filled(i.nummer) },
      { label: 'Rechnungsdatum', ok: filled(i.datum) },
      { label: 'Leistungszeitraum bzw. Leistungsdatum', ok: filled(i.von) || filled(i.bis) },
    ] },
    { group: 'Leistungen & Beträge', view: 'invoice-scope', items: [
      { label: 'Leistungsumfang', ok: !!editor.getHTML() },
      { label: 'Nettobetrag', ok: toNum(i.netto) > 0 },
      { label: 'USt.-Satz', ok: filled(i.ustSatz) },
      ...(filled(i.ustSatz) && toNum(i.ustSatz) === 0
        ? [{ label: 'Hinweis zur Steuerbefreiung (z. B. § 19 UStG)', ok: filled(i.hinweis) }] : []),
      { label: 'Zahlungsziel', ok: filled(i.zahlungsziel) },
    ] },
    { group: 'Anlagen', view: 'invoice-attachments', items: [
      { label: 'Anhang (z. B. Arbeitsnachweis)', ok: usableAttachments().length > 0 },
    ] },
    { group: 'Speichern', view: null, items: [
      { label: 'Alle Änderungen gespeichert', ok: !dirty, save: true },
    ] },
  ];
}
const missingChecks = (groups) => groups.flatMap((g) => g.items.filter((it) => !it.ok));
const checkedInvoices = new Set(); // in dieser Sitzung geprüfte Abrechnungen

const ICON_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';

function renderInvoiceCheck() {
  const groups = invoiceChecks();
  const missing = missingChecks(groups);
  const box = $('#check-groups');
  box.replaceChildren(...groups.map((g) => {
    const sec = document.createElement('section');
    sec.className = 'check-group';
    sec.innerHTML = '<h3></h3><ul></ul>';
    sec.querySelector('h3').textContent = g.group;
    const ul = sec.querySelector('ul');
    for (const it of g.items) {
      const li = document.createElement('li');
      li.className = it.ok ? 'ok' : 'missing';
      li.innerHTML = `<span class="check-mark" aria-hidden="true">${it.ok ? ICON_OK : '?'}</span><span class="check-label"></span>`;
      li.querySelector('.check-label').textContent = it.label;
      li.setAttribute('aria-label', `${it.label}: ${it.ok ? 'ausgefüllt' : 'fehlt'}`);
      if (!it.ok) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'btn small ghost check-fix';
        if (it.save) {
          go.textContent = 'Jetzt speichern';
          go.addEventListener('click', () => {
            Object.keys(state.dirty).filter((k) => state.dirty[k]).forEach((k) => saveGroup(k, { quiet: true }));
            toast('Alle Änderungen gespeichert');
            renderInvoiceCheck();
          });
        } else {
          go.textContent = 'Ergänzen ›';
          go.addEventListener('click', () => openView(g.view));
        }
        li.append(go);
      }
      ul.append(li);
    }
    return sec;
  }));
  const sum = $('#finish-summary');
  sum.className = `finish-summary ${missing.length ? 'has-missing' : 'all-ok'}`;
  sum.innerHTML = missing.length
    ? '<span class="sum-icon" aria-hidden="true">?</span><span><strong></strong><br>Du kannst die Rechnungsdateien trotzdem jederzeit laden.</span>'
    : `<span class="sum-icon" aria-hidden="true">${ICON_OK}</span><span><strong>Alle notwendigen Angaben sind ausgefüllt.</strong><br>Die Rechnung ist bereit zum Abrufen.</span>`;
  if (missing.length) {
    sum.querySelector('strong').textContent = `${missing.length} ${missing.length === 1 ? 'Angabe fehlt' : 'Angaben fehlen'} oder ${missing.length === 1 ? 'ist' : 'sind'} unvollständig.`;
  }
  $('#finish-result').hidden = false;
  checkedInvoices.add(state.invoiceId);
  updateFinishSummary();
  return missing.length;
}

function updateFinishSummary() {
  if (!currentInvoice()) return;
  if (!checkedInvoices.has(state.invoiceId)) {
    setSummary('invoice-finish', ['Noch nicht geprüft', 'Angaben prüfen und Rechnung als PDF oder Word laden']);
    return;
  }
  const n = missingChecks(invoiceChecks()).length;
  setSummary('invoice-finish', n
    ? [`${n} ${n === 1 ? 'Hinweis' : 'Hinweise'}`, 'Fehlende Angaben ergänzen oder trotzdem laden']
    : ['Alles ausgefüllt', 'Bereit zum Abrufen als PDF oder Word'], n > 0);
}

/** Beim Öffnen des Panels: bereits geprüfte Abrechnung gleich aktualisieren, sonst Ausgangszustand. */
function prepareFinishPanel() {
  if (checkedInvoices.has(state.invoiceId)) renderInvoiceCheck();
  else $('#finish-result').hidden = true;
}

$('#btn-check-invoice').addEventListener('click', () => {
  renderInvoiceCheck();
  $('#finish-result').scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
});
$('#btn-recheck').addEventListener('click', () => { renderInvoiceCheck(); toast('Erneut geprüft'); });

const dlDialog = $('#dlg-downloads');
$('#btn-open-downloads').addEventListener('click', () => {
  const missing = renderInvoiceCheck();
  const data = buildData();
  $('#dl-sub').textContent = [`Abrechnung ${data.rechnungsnummer || '(ohne Nummer)'}`, data.ag_name].filter(Boolean).join(' · ');
  const warn = $('#dl-warn');
  warn.hidden = !missing;
  warn.textContent = missing
    ? `Hinweis: ${missing} ${missing === 1 ? 'Angabe fehlt' : 'Angaben fehlen'} noch (siehe Prüfung). Du kannst die Dateien trotzdem laden.`
    : '';
  $$('[data-dl-name]', dlDialog).forEach((el) => { el.textContent = documentFileName(data, el.dataset.dlName); });
  dlDialog.showModal();
});
$$('[data-download]', dlDialog).forEach((btn) => btn.addEventListener('click', async () => {
  if (btn.classList.contains('loading')) return;
  btn.classList.add('loading');
  btn.setAttribute('aria-busy', 'true');
  try { await downloadDocument(btn.dataset.download); } finally {
    btn.classList.remove('loading');
    btn.removeAttribute('aria-busy');
  }
}));
$('#dl-close').addEventListener('click', () => dlDialog.close());

// ---------------------------------------------------------------------------
// Dialog: Vorlage & Backup
// ---------------------------------------------------------------------------
const dlg = $('#dlg-settings');
$('#btn-settings').addEventListener('click', () => { updateStorageStatus(); dlg.showModal(); });

async function updateStorageStatus() {
  const saved = [...state.attachments.values()].flat().filter((a) => a.saved);
  const bytes = saved.reduce((n, a) => n + a.file.size, 0);
  const info = await files.storageInfo();
  const parts = [saved.length
    ? `${saved.length} ${saved.length === 1 ? 'Anlage' : 'Anlagen'} gespeichert (${fileSize(bytes)}).`
    : 'Keine Anlagen gespeichert.'];
  if (info.quota) parts.push(`Belegt insgesamt ${fileSize(info.usage || 0)} von etwa ${fileSize(info.quota)}.`);
  parts.push(info.persisted
    ? 'Der Browser hält die Daten dauerhaft vor.'
    : 'Hinweis: Der Browser darf die Daten bei Speichermangel löschen – exportiere regelmäßig ein Backup.');
  $('#storage-status').textContent = parts.join(' ');
}

$('#btn-clear-attachments').addEventListener('click', async () => {
  dlg.close();
  const n = [...state.attachments.values()].flat().filter((a) => a.saved).length;
  const sure = await confirmDialog({
    title: 'Alle Anlagen löschen?',
    text: `${n} gespeicherte ${n === 1 ? 'Anlage wird' : 'Anlagen werden'} aus diesem Browser gelöscht. Abrechnungen und Projekte bleiben erhalten.`,
    ok: 'Anlagen löschen',
  });
  if (!sure) return;
  for (const list of state.attachments.values()) list.forEach((a) => a.url && URL.revokeObjectURL(a.url));
  state.attachments.clear();
  try { await files.clearAll(); } catch (e) { attachmentStorageProblem(e); }
  writeAttachmentIndex();
  renderAttachments();
  attachmentsChanged();
  toast('Alle Anlagen gelöscht');
});

const phList = $('#placeholder-list');
phList.innerHTML = '<table><tbody></tbody></table>';
for (const [k, d] of PLACEHOLDERS) {
  const tr = document.createElement('tr');
  tr.innerHTML = '<td><code></code></td><td></td>';
  tr.querySelector('code').textContent = k.startsWith('{{') ? k : `{{${k}}}`;
  tr.lastChild.textContent = d;
  phList.querySelector('tbody').append(tr);
}

function updateTemplateStatus() {
  $('#template-status').textContent = state.templateOverride
    ? `Aktiv für diese Sitzung: ${state.templateOverride.name}`
    : 'Aktiv: Standardvorlage (/vorlage.docx)';
}
updateTemplateStatus();

$('#file-template').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  state.templateOverride = { name: file.name, buf: await file.arrayBuffer() };
  updateTemplateStatus();
  schedulePreview(0);
});
$('#btn-template-reset').addEventListener('click', () => {
  state.templateOverride = null;
  updateTemplateStatus();
  schedulePreview(0);
});

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/** Backup als JSON herunterladen (optional inkl. Anlagen) und den Zeitpunkt merken. */
async function exportBackup(withAttachments) {
  const data = store.exportAll();
  if (withAttachments) {
    data.attachments = [];
    for (const [invoiceId, list] of state.attachments) {
      for (const [i, a] of list.filter((x) => !x.missing).entries()) {
        data.attachments.push({ ...attachmentRecord(a, invoiceId, i), dataUrl: await blobToDataUrl(a.file) });
      }
    }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `daftar-backup-${todayIso()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  store.save('lastBackup', new Date().toISOString());
  toast('Backup heruntergeladen – bitte sicher ablegen.');
}
$('#btn-export').addEventListener('click', () => exportBackup($('#export-with-attachments').checked));

// ---------------------------------------------------------------------------
// Dialog: Datenspeicherort
// ---------------------------------------------------------------------------
const privacyDlg = $('#dlg-privacy');

function updatePrivacyStatus() {
  const saved = [...state.attachments.values()].flat().filter((a) => a.saved);
  const bytes = saved.reduce((n, a) => n + a.file.size, 0);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const last = store.load('lastBackup', null);
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
  const el = $('#privacy-status');
  el.textContent = `Gespeichert: ${plural(state.projects.length, 'Projekt', 'Projekte')}, `
    + `${plural(state.invoices.length, 'Abrechnung', 'Abrechnungen')}, ${plural(saved.length, 'Anlage', 'Anlagen')}`
    + `${saved.length ? ` (${fileSize(bytes)})` : ''}. `
    + (last
      ? `Letztes Backup: ${fmtDate(last.slice(0, 10))}${days > 0 ? ` (vor ${plural(days, 'Tag', 'Tagen')})` : ' (heute)'}.`
      : 'Es wurde noch kein Backup heruntergeladen.');
  el.classList.toggle('warn', !last || days > 30);
}

$$('.privacy-art', privacyDlg).forEach((el) => { el.innerHTML = privacyArt[Number(el.dataset.art)]; });
const PRIVACY_PAGES = 4;
let privacyPage = 1;

function showPrivacyPage(n, { focus = false } = {}) {
  const dir = n < privacyPage ? 'back' : 'forward';
  privacyPage = Math.min(Math.max(1, n), PRIVACY_PAGES);
  $$('.privacy-page', privacyDlg).forEach((el) => {
    const on = Number(el.dataset.page) === privacyPage;
    el.hidden = !on;
    el.classList.toggle('from-back', on && dir === 'back');
  });
  $$('.privacy-dots .dot', privacyDlg).forEach((d, i) => {
    d.classList.toggle('active', i === privacyPage - 1);
    d.setAttribute('aria-selected', String(i === privacyPage - 1));
  });
  $('#privacy-back').hidden = privacyPage === 1;
  $('#privacy-next').textContent = privacyPage === PRIVACY_PAGES ? 'Fertig' : 'Weiter';
  if (focus) $(`.privacy-page[data-page="${privacyPage}"] h2`, privacyDlg)?.focus({ preventScroll: true });
}

$('#btn-privacy').addEventListener('click', () => {
  updatePrivacyStatus();
  showPrivacyPage(1);
  privacyDlg.showModal();
  $('#privacy-next').focus();
});
$('#privacy-next').addEventListener('click', () => {
  if (privacyPage === PRIVACY_PAGES) privacyDlg.close();
  else showPrivacyPage(privacyPage + 1);
});
$('#privacy-back').addEventListener('click', () => showPrivacyPage(privacyPage - 1));
$('#privacy-close').addEventListener('click', () => privacyDlg.close());
$$('.privacy-dots .dot', privacyDlg).forEach((d) => d.addEventListener('click', () => showPrivacyPage(Number(d.dataset.goto))));
privacyDlg.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowRight' && privacyPage < PRIVACY_PAGES) { e.preventDefault(); showPrivacyPage(privacyPage + 1); }
  if (e.key === 'ArrowLeft' && privacyPage > 1) { e.preventDefault(); showPrivacyPage(privacyPage - 1); }
});
$('#btn-privacy-backup').addEventListener('click', async () => {
  await exportBackup(true);
  updatePrivacyStatus();
});

async function importBackupFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!confirm('Backup importieren? Alle aktuell gespeicherten Daten in diesem Browser werden ersetzt.')) return;
    store.importAll(data);
    if (Array.isArray(data.attachments)) {
      // Anlagen aus dem Backup übernehmen (ersetzt die bisher gespeicherten)
      await files.clearAll();
      const items = await Promise.all(data.attachments.map(async ({ dataUrl, ...meta }) => ({
        meta, blob: await (await fetch(dataUrl)).blob(),
      })));
      await files.addAttachments(items);
      const idx = {};
      data.attachments.forEach((a) => { (idx[a.invoiceId] ||= []).push({ id: a.id, label: a.label, name: a.name }); });
      store.save('attachmentIndex', idx);
    }
    location.reload();
  } catch (err) {
    toast(`Import fehlgeschlagen: ${err.message}`, 'error');
  }
}
$('#file-import').addEventListener('change', importBackupFile);
$('#file-import-welcome').addEventListener('change', importBackupFile);

$('#btn-wipe').addEventListener('click', async () => {
  dlg.close();
  const sure = await confirmDialog({
    title: 'Alle Daten löschen?',
    text: 'Auftragnehmer, alle Projekte und alle Abrechnungen werden endgültig aus diesem Browser gelöscht. '
      + 'Exportiere vorher ein Backup, falls du die Daten noch brauchst.',
    ok: 'Alles löschen',
  });
  if (!sure) return;
  store.wipe();
  try { await files.clearAll(); } catch { /* ignorieren */ }
  Object.keys(state.dirty).forEach((g) => setDirty(g, false));
  location.reload();
});

// ---------------------------------------------------------------------------
// Einführung (2 Schritte)
// ---------------------------------------------------------------------------
const intro = $('#dlg-intro');
$('#intro-art-1').innerHTML = introStep1;
$('#intro-art-2').innerHTML = introStep2;
let introStep = 1;

function showIntroStep(n) {
  introStep = n;
  $$('.intro-step', intro).forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
  $$('.intro-steps .dot', intro).forEach((d, i) => d.classList.toggle('active', i === n - 1));
  $('#intro-back').hidden = n === 1;
  $('#intro-next').textContent = n === 1 ? 'Weiter' : (currentProject() ? 'Erste Abrechnung anlegen' : 'Erstes Projekt anlegen');
}
$('#btn-intro').addEventListener('click', () => { showIntroStep(1); intro.showModal(); });
$('#intro-back').addEventListener('click', () => showIntroStep(1));
$('#intro-skip').addEventListener('click', () => intro.close());
$('#intro-next').addEventListener('click', () => {
  if (introStep === 1) { showIntroStep(2); return; }
  intro.close();
  startFirstStep();
});

function startFirstStep() {
  if (currentProject()) newInvoice();
  else createProject();
}
$('#btn-welcome-direct').addEventListener('click', startFirstStep);

// ---------------------------------------------------------------------------
// Titelseite
// ---------------------------------------------------------------------------
const splash = $('#splash');
$('#splash-art').innerHTML = heroIllustration;
const hasData = state.projects.length > 0 || state.invoices.length > 0 || !!state.contractor.name;
$('#btn-start').textContent = hasData ? 'Jetzt weitermachen' : 'Jetzt starten';
document.body.classList.add('splash-open');

function closeSplash() {
  if (splash.classList.contains('hide')) return;
  splash.classList.add('hide');
  document.body.classList.toggle('splash-open', false);
  const done = () => { splash.hidden = true; };
  splash.addEventListener('transitionend', done, { once: true });
  setTimeout(done, 700);
  revealView();
  if (isPreviewVisible()) fitPreview();
}
$('#btn-start').addEventListener('click', closeSplash);

// Bedeutung von „Daftar“: Tooltip am Info-Icon (Hover/Fokus, per Klick/Tipp umschaltbar)
const infoWrap = $('#splash-info-wrap');
const infoBtn = $('#splash-info');
const setInfo = (open) => {
  infoWrap.classList.toggle('open', open);
  infoWrap.classList.toggle('dismissed', !open);
  infoBtn.setAttribute('aria-expanded', String(open));
};
infoBtn.addEventListener('click', (e) => { e.stopPropagation(); setInfo(!infoWrap.classList.contains('open')); });
// Esc blendet den Tooltip immer aus – auch wenn die Maus noch darüber steht oder der Button fokussiert ist
infoBtn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); setInfo(false); } });
infoWrap.addEventListener('mouseleave', () => { if (!infoWrap.classList.contains('open')) infoWrap.classList.remove('dismissed'); });
infoBtn.addEventListener('blur', () => { if (!infoWrap.classList.contains('open')) infoWrap.classList.remove('dismissed'); });
splash.addEventListener('click', (e) => { if (!infoWrap.contains(e.target)) setInfo(false); });
// „Mehr erfahren“ öffnet den Dialog zum Datenspeicherort über der Titelseite
$('#splash-privacy-more').addEventListener('click', () => $('#btn-privacy').click());
$('#btn-start').focus();

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
loadForms();
loadStoredAttachments();
