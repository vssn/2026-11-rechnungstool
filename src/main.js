import './style.css';
import * as store from './store.js';
import { createEditor } from './editor.js';
import { getDefaultTemplate, renderPages, buildPdf } from './render.js';
import { heroIllustration, introStep1, introStep2 } from './illustration.js';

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
  $(`[data-save="${group}"]`)?.classList.toggle('pulse', val);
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
  onChange: () => { setDirty('invoice', true); schedulePreview(); },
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
    li.addEventListener('click', () => selectInvoice(inv.id));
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
function loadForms({ animate = false } = {}) {
  fillForm(forms.contractor, state.contractor);
  setDirty('contractor', false);

  const p = currentProject();
  $('#card-project').hidden = !p;
  if (p) fillForm(forms.project, p);
  setDirty('project', false);

  const inv = currentInvoice();
  $('#card-invoice').hidden = !inv;
  if (inv) {
    fillForm(forms.invoice, inv);
    editor.setHTML(inv.scopeHtml || '');
  }
  setDirty('invoice', false);

  updateWelcome();
  // Auftragnehmer beim allerersten Start aufklappen
  if (!state.contractor.name) $('#card-contractor').open = true;

  renderAttachments();
  updateTotals();
  renderSidebar();
  updatePreviewVisibility();
  if (animate) revealForms();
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

/** Bearbeitungsbereich nacheinander mit leichtem Versatz einblenden. */
function revealForms() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [];
  for (const el of $$('.forms > section:not([hidden]), .forms > details:not([hidden])')) {
    els.push(el);
    if (el.matches('details[open]')) els.push(...el.querySelectorAll(':scope > form > *'));
    if (el.matches('.welcome')) els.push(...el.querySelectorAll('.choice, .welcome-title, .welcome-sub'));
  }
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
  loadForms({ animate: true });
}

function selectInvoice(id) {
  if (id === state.invoiceId) return true;
  if (!confirmDiscard(['invoice'])) return false;
  state.invoiceId = id;
  persistUi();
  loadForms({ animate: true });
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
    if (!p) return;
    Object.assign(p, readForm(forms.project), { updatedAt: new Date().toISOString() });
    ok = store.save('projects', state.projects);
  } else if (group === 'invoice') {
    const inv = currentInvoice();
    if (!inv) return;
    Object.assign(inv, readForm(forms.invoice), { scopeHtml: editor.getHTML(), updatedAt: new Date().toISOString() });
    ok = store.save('invoices', state.invoices);
  }
  if (!ok) {
    toast('Speichern fehlgeschlagen – localStorage voll oder blockiert.', 'error');
    return;
  }
  setDirty(group, false);
  renderSidebar();
  if (!quiet) toast('Gespeichert');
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

// Eingaben beobachten
for (const [group, form] of Object.entries(forms)) {
  form.addEventListener('input', (e) => {
    setDirty(group, true);
    if (group === 'invoice' && ['stunden', 'stundensatz'].includes(e.target.name)) autoNetto();
    if (group === 'invoice') updateTotals();
    schedulePreview();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
}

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
  $('#card-project').open = true;
  loadForms({ animate: true });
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
  state.projects = state.projects.filter((x) => x.id !== p.id);
  state.invoices = state.invoices.filter((i) => i.projectId !== p.id);
  store.save('projects', state.projects);
  store.save('invoices', state.invoices);
  state.projectId = state.projects[0]?.id ?? null;
  state.invoiceId = state.projectId ? projectInvoices(state.projectId)[0]?.id ?? null : null;
  setDirty('project', false);
  setDirty('invoice', false);
  persistUi();
  loadForms({ animate: true });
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
  $('#card-invoice').open = true;
  loadForms({ animate: true });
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
  const list = state.attachments.get(inv.id) || [];
  list.forEach((a) => a.url && URL.revokeObjectURL(a.url));
  state.attachments.delete(inv.id);
  state.invoices = state.invoices.filter((i) => i.id !== inv.id);
  if (!store.save('invoices', state.invoices)) {
    toast('Löschen fehlgeschlagen – localStorage nicht beschreibbar.', 'error');
    return;
  }
  if (inv.id === state.invoiceId) {
    state.invoiceId = projectInvoices(state.projectId)[0]?.id ?? null;
    setDirty('invoice', false);
    persistUi();
    loadForms({ animate: true });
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
// Anlagen (nur Sitzung, werden nicht gespeichert)
// ---------------------------------------------------------------------------
function currentAttachments() {
  if (!state.invoiceId) return [];
  if (!state.attachments.has(state.invoiceId)) state.attachments.set(state.invoiceId, []);
  return state.attachments.get(state.invoiceId);
}

function addFiles(files) {
  const list = currentAttachments();
  for (const file of files) {
    if (!(file.type === 'application/pdf' || file.type.startsWith('image/'))) {
      toast(`„${file.name}“ ist weder PDF noch Bild.`, 'error');
      continue;
    }
    list.push({
      id: store.uid(),
      file,
      label: 'Stundenzettel',
      url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    });
  }
  renderAttachments();
}

function renderAttachments() {
  const ul = $('#attachment-list');
  ul.replaceChildren();
  for (const att of currentAttachments()) {
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="thumb">${att.url ? '<img alt="" />' : 'PDF'}</span>
      <span class="meta"><span class="name"></span><input class="label-input" title="Beschriftung auf der Anlagenseite (nur Bilder)" /></span>
      <button type="button" class="btn small ghost" data-act="up" title="Nach oben">↑</button>
      <button type="button" class="btn small ghost danger" data-act="del" title="Entfernen">✕</button>`;
    if (att.url) li.querySelector('img').src = att.url;
    li.querySelector('.name').textContent = `${att.file.name} (${Math.round(att.file.size / 1024)} KB)`;
    const inp = li.querySelector('.label-input');
    inp.value = att.label;
    inp.hidden = !att.url;
    inp.addEventListener('input', () => { att.label = inp.value; });
    li.querySelector('[data-act="del"]').addEventListener('click', () => {
      const list = currentAttachments();
      list.splice(list.indexOf(att), 1);
      if (att.url) URL.revokeObjectURL(att.url);
      renderAttachments();
    });
    li.querySelector('[data-act="up"]').addEventListener('click', () => {
      const list = currentAttachments();
      const i = list.indexOf(att);
      if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
      renderAttachments();
    });
    ul.append(li);
  }
}

const dz = $('#dropzone');
$('#file-attachments').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave', () => dz.classList.remove('over'));
dz.addEventListener('drop', (e) => {
  e.preventDefault();
  dz.classList.remove('over');
  addFiles(e.dataTransfer.files);
});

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

async function renderPreview() {
  const token = ++previewToken;
  if (!isPreviewVisible()) return;
  if (!currentInvoice()) {
    previewEl.innerHTML = '<div class="preview-empty">Wähle oder erstelle eine Abrechnung, um die Vorschau zu sehen.</div>';
    previewEl.style.zoom = '';
    statusEl.textContent = '';
    return;
  }
  statusEl.textContent = 'aktualisiere …';
  try {
    const buf = await getTemplate();
    const tmp = document.createElement('div');
    const pages = await renderPages(tmp, { templateBuf: buf, data: buildData(), scopeHtml: editor.getHTML() });
    if (token !== previewToken) return;
    // Jede A4-Seite mit Seitenangabe darunter anzeigen
    const styleHost = tmp.firstElementChild;
    const sheets = pages.map((page, i) => {
      const sheet = document.createElement('div');
      sheet.className = 'rt-sheet';
      const label = document.createElement('div');
      label.className = 'rt-page-label';
      label.textContent = `Seite ${i + 1} von ${pages.length}`;
      sheet.append(page, label);
      return sheet;
    });
    const scroller = previewEl.parentElement;
    const scrollTop = scroller.scrollTop;
    previewEl.replaceChildren(styleHost, ...sheets);
    fitPreview();
    scroller.scrollTop = scrollTop;
    const parts = [`${pages.length} ${pages.length === 1 ? 'Seite' : 'Seiten'}`];
    if (state.templateOverride) parts.push(`Vorlage: ${state.templateOverride.name}`);
    statusEl.textContent = parts.join(' · ');
    statusEl.classList.toggle('multi', pages.length > 1);
  } catch (e) {
    if (token !== previewToken) return;
    console.error(e);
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
  const sec = previewEl.querySelector('.rt-page');
  if (!sec) return;
  previewEl.style.zoom = '1';
  const avail = previewEl.parentElement.clientWidth - 32;
  const z = Math.min(1, avail / sec.offsetWidth);
  previewEl.style.zoom = String(z);
}
new ResizeObserver(debounce(fitPreview, 100)).observe($('.preview-scroll'));

// ---------------------------------------------------------------------------
// PDF herunterladen
// ---------------------------------------------------------------------------
const safeName = (s) => (s || '').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^_+|_+$/g, '');

async function downloadPdf() {
  if (!currentInvoice()) { toast('Bitte zuerst eine Abrechnung auswählen.', 'error'); return; }
  const busy = $('#busy');
  busy.hidden = false;
  try {
    const data = buildData();
    const bytes = await buildPdf({
      templateBuf: await getTemplate(),
      data,
      scopeHtml: editor.getHTML(),
      attachments: currentAttachments(),
    });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rechnung_${safeName(data.rechnungsnummer) || 'ohne-Nummer'}${data.ag_name ? `_${safeName(data.ag_name)}` : ''}.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (Object.values(state.dirty).some(Boolean)) toast('PDF erstellt – Hinweis: Es gibt noch ungespeicherte Änderungen.');
    else toast('PDF erstellt');
  } catch (e) {
    console.error(e);
    toast(`PDF konnte nicht erstellt werden: ${e.message}`, 'error');
  } finally {
    busy.hidden = true;
  }
}
$$('.js-pdf').forEach((b) => b.addEventListener('click', downloadPdf));

// ---------------------------------------------------------------------------
// Dialog: Vorlage & Backup
// ---------------------------------------------------------------------------
const dlg = $('#dlg-settings');
$('#btn-settings').addEventListener('click', () => dlg.showModal());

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

$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(store.exportAll(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `rechnungstool-backup-${todayIso()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

async function importBackupFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!confirm('Backup importieren? Alle aktuell gespeicherten Daten in diesem Browser werden ersetzt.')) return;
    store.importAll(data);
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
  revealForms();
  if (isPreviewVisible()) fitPreview();
}
$('#btn-start').addEventListener('click', closeSplash);
$('#btn-start').focus();

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
loadForms();
