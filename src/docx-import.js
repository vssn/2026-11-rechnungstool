// Import des Leistungsteils aus einer bestehenden Word-Rechnung (.docx) – komplett im Browser.
// Das Dokument wird in Blöcke (Absätze, Tabellen) zerlegt; ein Bereich davon wird in
// Editor-HTML übersetzt (Absätze, Formatierungen, Ausrichtung, Listen, Tabellen).
import PizZip from 'pizzip';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const MARKER = 'daftar_leistungen';
export const DATA_PREFIX = 'Daftar.';

const isW = (n, name) => n && n.nodeType === 1 && n.namespaceURI === W && (!name || n.localName === name);
const kids = (el, name) => (el ? [...el.children].filter((c) => isW(c, name)) : []);
const kid = (el, name) => (el ? [...el.children].find((c) => isW(c, name)) : undefined);
const val = (el) => (el ? el.getAttributeNS(W, 'val') ?? el.getAttribute('w:val') : null);
const attr = (el, name) => (el ? el.getAttributeNS(W, name) ?? el.getAttribute(`w:${name}`) : null);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const parseXml = (text) => new DOMParser().parseFromString(text, 'application/xml');

// Inhaltssteuerelemente u. Ä. umschließen manchmal Zeilen, Zellen oder Absätze – sie werden „durchsichtig“ behandelt.
const WRAPPERS = new Set(['sdt', 'sdtContent', 'customXml', 'smartTag']);
function descend(el, name) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children) {
      if (isW(c, name)) out.push(c);
      else if (isW(c) && WRAPPERS.has(c.localName)) walk(c);
    }
  };
  if (el) walk(el);
  return out;
}
const rowsOf = (tbl) => descend(tbl, 'tr');
const cellsOf = (tr) => descend(tr, 'tc');
/** Block-Inhalt eines Containers (Zelle, Inhaltssteuerelement) ohne Hüllen: Absätze und Tabellen. */
function blockChildren(el) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children) {
      if (isW(c, 'p') || isW(c, 'tbl')) out.push(c);
      else if (isW(c) && WRAPPERS.has(c.localName)) walk(c);
    }
  };
  if (el) walk(el);
  return out;
}
function tableShape(tbl) {
  const rows = rowsOf(tbl);
  const cols = Math.max(0, ...rows.map((tr) => cellsOf(tr).reduce((n, tc) => n + (Number(val(kid(kid(tc, 'tcPr'), 'gridSpan'))) || 1), 0)));
  return { rows: rows.length, cols };
}
/**
 * Layouttabelle = nur Gerüst für die Seitengestaltung: eine einzige Zelle oder Zellen mit
 * weiteren Tabellen darin. Ihr Inhalt wird wie normaler Fließtext behandelt.
 */
function isLayoutTable(tbl) {
  const { rows, cols } = tableShape(tbl);
  if (rows <= 1 && cols <= 1) return true;
  return rowsOf(tbl).some((tr) => cellsOf(tr).some((tc) => tc.getElementsByTagNameNS(W, 'tbl').length > 0));
}

// ---------------------------------------------------------------------------
// Nummerierungen und Formatvorlagen
// ---------------------------------------------------------------------------
function parseNumbering(xmlText) {
  const abstract = new Map();
  const nums = new Map();
  if (!xmlText) return { fmt: () => null };
  const doc = parseXml(xmlText);
  for (const a of doc.getElementsByTagNameNS(W, 'abstractNum')) {
    const lvls = new Map();
    for (const l of kids(a, 'lvl')) lvls.set(attr(l, 'ilvl'), val(kid(l, 'numFmt')) || 'decimal');
    abstract.set(attr(a, 'abstractNumId'), lvls);
  }
  for (const n of doc.getElementsByTagNameNS(W, 'num')) {
    const overrides = new Map();
    for (const o of kids(n, 'lvlOverride')) {
      const l = kid(o, 'lvl');
      if (l) overrides.set(attr(o, 'ilvl'), val(kid(l, 'numFmt')));
    }
    nums.set(attr(n, 'numId'), { abs: val(kid(n, 'abstractNumId')), overrides });
  }
  return {
    /** 'bullet' | 'ordered' | null */
    fmt(numId, ilvl) {
      if (!numId || numId === '0') return null;
      const n = nums.get(numId);
      if (!n) return null;
      const f = n.overrides.get(String(ilvl)) || abstract.get(n.abs)?.get(String(ilvl)) || abstract.get(n.abs)?.get('0');
      if (!f || f === 'none') return null;
      return f === 'bullet' ? 'bullet' : 'ordered';
    },
  };
}

function parseStyles(xmlText) {
  const styles = new Map();
  if (!xmlText) return styles;
  const doc = parseXml(xmlText);
  for (const s of doc.getElementsByTagNameNS(W, 'style')) {
    if (attr(s, 'type') !== 'paragraph') continue;
    const pPr = kid(s, 'pPr');
    const numPr = kid(pPr, 'numPr');
    const name = (val(kid(s, 'name')) || '').toLowerCase();
    const id = attr(s, 'styleId') || '';
    const m = name.match(/^heading (\d)$/) || id.match(/^(?:Heading|berschrift|Überschrift)(\d)$/i);
    const outline = val(kid(pPr, 'outlineLvl'));
    styles.set(id, {
      basedOn: val(kid(s, 'basedOn')),
      numId: val(kid(numPr, 'numId')),
      ilvl: val(kid(numPr, 'ilvl')),
      heading: m ? Number(m[1]) : (name === 'title' ? 1 : (outline != null && Number(outline) < 6 ? Number(outline) + 1 : 0)),
    });
  }
  return styles;
}

function styleProps(styles, id) {
  const out = {};
  for (let i = 0, s = styles.get(id); s && i < 6; i++, s = styles.get(s.basedOn)) {
    out.numId ??= s.numId;
    out.ilvl ??= s.ilvl;
    if (!out.heading && s.heading) out.heading = s.heading;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Absätze
// ---------------------------------------------------------------------------
const on = (rPr, name) => {
  const el = kid(rPr, name);
  return !!el && !['0', 'false', 'none', 'off'].includes(val(el) || '');
};

function runHtml(r) {
  const rPr = kid(r, 'rPr');
  if (rPr && kid(rPr, 'vanish')) return { html: '', text: '' };
  let html = '';
  let text = '';
  for (const c of r.children) {
    if (!isW(c)) continue;
    if (c.localName === 't') { html += esc(c.textContent); text += c.textContent; }
    else if (c.localName === 'tab' || c.localName === 'ptab') { html += '\t'; text += '\t'; }
    else if (c.localName === 'br' && !['page', 'column'].includes(attr(c, 'type'))) { html += '<br>'; text += ' '; }
    else if (c.localName === 'noBreakHyphen' || c.localName === 'softHyphen') { html += '-'; text += '-'; }
    else if (c.localName === 'sym') { html += '•'; text += '•'; }
  }
  if (!html) return { html, text };
  const u = kid(rPr, 'u');
  if (on(rPr, 'strike') || on(rPr, 'dstrike')) html = `<s>${html}</s>`;
  if (u && val(u) !== 'none') html = `<u>${html}</u>`;
  if (on(rPr, 'i')) html = `<em>${html}</em>`;
  if (on(rPr, 'b')) html = `<strong>${html}</strong>`;
  return { html, text };
}

const INLINE_CONTAINERS = new Set(['hyperlink', 'smartTag', 'ins', 'sdt', 'sdtContent', 'customXml', 'fldSimple', 'moveTo', 'dir', 'bdo']);

function inline(node, acc) {
  for (const c of node.children) {
    if (!isW(c)) continue;
    if (c.localName === 'r') {
      const { html, text } = runHtml(c);
      acc.html += html;
      acc.text += text;
    } else if (INLINE_CONTAINERS.has(c.localName)) {
      inline(c, acc);
    }
  }
  return acc;
}

function paraInfo(p, ctx) {
  const pPr = kid(p, 'pPr');
  const st = styleProps(ctx.styles, val(kid(pPr, 'pStyle')));
  const numPr = kid(pPr, 'numPr');
  const numId = val(kid(numPr, 'numId')) ?? st.numId;
  const ilvl = Number(val(kid(numPr, 'ilvl')) ?? st.ilvl ?? 0) || 0;
  const list = ctx.numbering.fmt(numId, ilvl);
  const jc = val(kid(pPr, 'jc'));
  const align = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }[jc] || '';
  const { html, text } = inline(p, { html: '', text: '' });
  return {
    list, ilvl: Math.min(ilvl, 8), align, heading: st.heading || 0, html,
    tabs: text.includes('\t'),
    text: text.replace(/\t+/g, ' │ ').replace(/[^\S\t]+/g, ' ').replace(/^( │ )+/, '').trim(),
  };
}

const untab = (html) => html.replace(/\t+/g, ' ');

/** Felder einer Tabulator-Zeile (führende Tabs = Einrückung, werden ignoriert). */
function tabFields(info) {
  const parts = info.html.split('\t');
  while (parts.length > 1 && !parts[0].replace(/<[^>]+>/g, '').trim()) parts.shift();
  return parts;
}

/** Mindestens zwei aufeinanderfolgende Zeilen mit gleich vielen Tab-Spalten (≥ 2) → Tabelle. */
function tabTableHtml(rowsInfo) {
  const rows = rowsInfo.map(tabFields);
  const bold = rows[0].every((c) => /^<strong>[\s\S]*<\/strong>$/.test(c.trim()) || !c.trim());
  return `<table><tbody>${rows.map((r, i) => `<tr>${r.map((c) => {
    const tag = i === 0 && bold ? 'th' : 'td';
    const right = /^[\s\d.,%€$+-]+(€|EUR|%)?\s*$/.test(c.replace(/<[^>]+>/g, '')) && c.trim() ? ' style="text-align: right"' : '';
    return `<${tag}><p${right}>${c.trim()}</p></${tag}>`;
  }).join('')}</tr>`).join('')}</tbody></table>`;
}

function paragraphHtml(info) {
  info = { ...info, html: untab(info.html) };
  const style = info.align ? ` style="text-align: ${info.align}"` : '';
  if (info.heading && info.text) return `<${info.heading <= 2 ? 'h3' : 'h4'}${style}>${info.html}</${info.heading <= 2 ? 'h3' : 'h4'}>`;
  return `<p${style}>${info.html}</p>`;
}

// ---------------------------------------------------------------------------
// Blöcke → HTML (inkl. verschachtelter Listen)
// ---------------------------------------------------------------------------
function flattenBlocks(els) {
  const out = [];
  for (const el of els) {
    if (isW(el, 'p') || isW(el, 'tbl')) out.push(el);
    else if (isW(el) && WRAPPERS.has(el.localName)) out.push(...blockChildren(el));
  }
  return out;
}

function blocksToHtml(els, ctx, { inCell = false } = {}) {
  let html = '';
  const stack = []; // offene Listen: { tag, level }
  const close = () => { html += `</li></${stack.pop().tag}>`; };
  const closeAll = () => { while (stack.length) close(); };
  const list = flattenBlocks(els);
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (isW(el, 'p')) {
      const info = paraInfo(el, ctx);
      // Tabulator-„Tabelle“: aufeinanderfolgende Zeilen mit gleicher Spaltenzahl
      if (!inCell && info.tabs && !info.list && !info.heading) {
        const group = [info];
        while (i + group.length < list.length && isW(list[i + group.length], 'p')) {
          const next = paraInfo(list[i + group.length], ctx);
          if (!next.tabs || next.list || next.heading) break;
          group.push(next);
        }
        const n = tabFields(info).length;
        if (group.length >= 2 && n >= 2 && group.every((g) => tabFields(g).length === n)) {
          closeAll();
          html += tabTableHtml(group);
          i += group.length - 1;
          continue;
        }
      }
      if (info.list) {
        const tag = info.list === 'bullet' ? 'ul' : 'ol';
        while (stack.length && stack.at(-1).level > info.ilvl) close();
        const top = stack.at(-1);
        if (top && top.level === info.ilvl && top.tag !== tag) close();
        const now = stack.at(-1);
        if (now && now.level === info.ilvl) html += '</li><li>';
        else { html += `<${tag}><li>`; stack.push({ tag, level: info.ilvl }); }
        html += `<p${info.align ? ` style="text-align: ${info.align}"` : ''}>${info.html}</p>`;
        continue;
      }
      closeAll();
      html += paragraphHtml(info);
    } else if (isW(el, 'tbl')) {
      closeAll();
      if (inCell) html += flatTableHtml(el, ctx);
      else if (isLayoutTable(el)) html += blocksToHtml(rowsOf(el).flatMap((tr) => cellsOf(tr).flatMap(blockChildren)), ctx);
      else html += tableHtml(el, ctx);
    }
  }
  closeAll();
  return html;
}

/** Verschachtelte Tabellen in Zellen: Inhalt als einfache Absätze. */
function flatTableHtml(tbl, ctx) {
  return rowsOf(tbl).flatMap(cellsOf).map((tc) => blocksToHtml(blockChildren(tc), ctx, { inCell: true })).join('');
}

function tableHtml(tbl, ctx) {
  const rows = rowsOf(tbl).map((tr) => {
    const trPr = kid(tr, 'trPr');
    let col = Number(val(kid(trPr, 'gridBefore'))) || 0;
    const cells = cellsOf(tr).map((tc) => {
      const tcPr = kid(tc, 'tcPr');
      const colspan = Number(val(kid(tcPr, 'gridSpan'))) || 1;
      const vm = kid(tcPr, 'vMerge');
      const cell = { tc, col, colspan, rowspan: 1, vmerge: vm ? (val(vm) === 'restart' ? 'restart' : 'continue') : null };
      col += colspan;
      return cell;
    });
    return { header: !!kid(trPr, 'tblHeader'), cells };
  });
  // Vertikal verbundene Zellen in rowspan umrechnen
  const origin = new Map();
  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.vmerge === 'continue' && origin.has(cell.col)) {
        origin.get(cell.col).rowspan += 1;
        cell.skip = true;
      } else if (cell.vmerge === 'restart') origin.set(cell.col, cell);
      else origin.delete(cell.col);
    }
  }
  let leading = true;
  let html = '<table><tbody>';
  for (const row of rows) {
    leading = leading && row.header;
    html += '<tr>';
    for (const cell of row.cells) {
      if (cell.skip) continue;
      const tag = leading ? 'th' : 'td';
      const span = `${cell.colspan > 1 ? ` colspan="${cell.colspan}"` : ''}${cell.rowspan > 1 ? ` rowspan="${cell.rowspan}"` : ''}`;
      html += `<${tag}${span}>${blocksToHtml(blockChildren(cell.tc), ctx, { inCell: true }) || '<p></p>'}</${tag}>`;
    }
    html += '</tr>';
  }
  return `${html}</tbody></table>`;
}

const tableText = (tbl) => [...tbl.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join(' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------
// Vorschlag für den Leistungsbereich
// ---------------------------------------------------------------------------
const START_RE = /^(leistungen|leistungs(übersicht|umfang|beschreibung|nachweis)|erbrachte leistungen|tätigkeiten|positionen|beschreibung der leistung)\b/i;
const END_RE = /^(netto(betrag)?|zwischensumme|gesamt(betrag|summe)?|rechnungsbetrag|summe netto|zzgl\.?|zu zahlen|endbetrag|bitte überweisen)/i;

function suggest(blocks, marker) {
  if (marker.start != null) {
    const end = marker.end != null && marker.end >= marker.start ? marker.end : blocks.length - 1;
    return { start: marker.start, end, source: 'marker' };
  }
  const startHead = blocks.findIndex((b) => b.kind === 'p' && START_RE.test(b.text));
  if (startHead >= 0) {
    let start = startHead + 1;
    while (start < blocks.length && blocks[start].kind === 'p' && !blocks[start].text) start += 1;
    let end = blocks.findIndex((b, i) => i >= start && END_RE.test(b.text));
    end = end < 0 ? blocks.length - 1 : end - 1;
    while (end > start && blocks[end].kind === 'p' && !blocks[end].text) end -= 1;
    if (start <= end) return { start, end, source: 'heuristic', from: blocks[startHead].text };
  }
  const table = blocks.findIndex((b) => b.kind === 'table' && b.rows >= 2 && !END_RE.test(b.text));
  if (table >= 0) return { start: table, end: table, source: 'table' };
  return null;
}

// ---------------------------------------------------------------------------
// Öffentliche Funktionen
// ---------------------------------------------------------------------------
/** Liest eine .docx und liefert Blöcke, einen Bereichsvorschlag und ggf. Daftar-Abrechnungsdaten. */
export async function readDocx(file) {
  let zip;
  try {
    zip = new PizZip(await file.arrayBuffer());
  } catch {
    throw new Error('Die Datei ist keine gültige Word-Datei (.docx).');
  }
  const docXml = zip.file('word/document.xml')?.asText();
  if (!docXml) throw new Error('In der Datei wurde kein Word-Dokument gefunden.');
  const ctx = {
    numbering: parseNumbering(zip.file('word/numbering.xml')?.asText()),
    styles: parseStyles(zip.file('word/styles.xml')?.asText()),
  };
  const body = parseXml(docXml).getElementsByTagNameNS(W, 'body')[0];
  if (!body) throw new Error('Das Word-Dokument ist leer oder beschädigt.');

  const blocks = [];
  const marker = { id: null, start: null, end: null };
  const visit = (parent) => {
    for (const el of parent.children) {
      if (!isW(el)) continue;
      if (el.localName === 'sdt') { visit(kid(el, 'sdtContent') || el); continue; }
      if (el.localName === 'bookmarkStart' && attr(el, 'name') === MARKER) { marker.id = attr(el, 'id'); marker.start = blocks.length; continue; }
      if (el.localName === 'bookmarkEnd' && marker.id != null && attr(el, 'id') === marker.id) { marker.end = blocks.length - 1; continue; }
      if (el.localName === 'p') {
        const info = paraInfo(el, ctx);
        // Markierung kann auch innerhalb eines Absatzes stehen (nach Bearbeitung in Word)
        for (const bs of el.getElementsByTagNameNS(W, 'bookmarkStart')) {
          if (attr(bs, 'name') === MARKER && marker.start == null) { marker.id = attr(bs, 'id'); marker.start = blocks.length; }
        }
        for (const be of el.getElementsByTagNameNS(W, 'bookmarkEnd')) {
          if (marker.id != null && attr(be, 'id') === marker.id) marker.end = blocks.length;
        }
        blocks.push({ el, kind: 'p', text: info.text, list: info.list, heading: info.heading, tabs: info.tabs });
      } else if (el.localName === 'tbl') {
        if (isLayoutTable(el)) {
          // Gerüst-Tabelle: Inhalt der Zellen als eigene Blöcke anbieten
          for (const tr of rowsOf(el)) for (const tc of cellsOf(tr)) visit(tc);
          continue;
        }
        const { rows, cols } = tableShape(el);
        blocks.push({ el, kind: 'table', text: tableText(el), rows, cols });
      }
    }
  };
  visit(body);

  // Abrechnungsdaten aus einer Daftar-Datei (benutzerdefinierte Eigenschaften)
  let data = null;
  const custom = zip.file('docProps/custom.xml')?.asText();
  if (custom) {
    const doc = parseXml(custom);
    for (const prop of doc.getElementsByTagName('*')) {
      const name = prop.getAttribute?.('name');
      if (!name || !name.startsWith(DATA_PREFIX)) continue;
      (data ||= {})[name.slice(DATA_PREFIX.length)] = prop.textContent;
    }
  }
  return { blocks, ctx, suggestion: suggest(blocks, marker), data };
}

/** Wandelt einen Blockbereich in Editor-HTML um (leere Absätze an den Rändern entfallen). */
export function blocksRangeToHtml(parsed, start, end) {
  let s = start;
  let e = end;
  const empty = (b) => b.kind === 'p' && !b.text;
  while (s <= e && empty(parsed.blocks[s])) s += 1;
  while (e >= s && empty(parsed.blocks[e])) e -= 1;
  if (s > e) return '';
  return blocksToHtml(parsed.blocks.slice(s, e + 1).map((b) => b.el), parsed.ctx);
}
