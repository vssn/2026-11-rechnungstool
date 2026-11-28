// Befüllen der Word-Vorlage, HTML-Rendering und PDF-Erzeugung – alles im Browser.
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { renderAsync } from 'docx-preview';

const SCOPE_TOKEN = '§§LEISTUNGEN§§';
const DEFAULT_TEMPLATE_URL = '/vorlage.docx';

let defaultTemplate = null;

export async function getDefaultTemplate() {
  if (!defaultTemplate) {
    const res = await fetch(DEFAULT_TEMPLATE_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Vorlage ${DEFAULT_TEMPLATE_URL} konnte nicht geladen werden (${res.status}).`);
    defaultTemplate = await res.arrayBuffer();
  }
  return defaultTemplate;
}

/** Liefert eine lesbare Fehlermeldung für Vorlagenfehler von docxtemplater. */
function describeTemplateError(e) {
  const errs = e?.properties?.errors;
  if (Array.isArray(errs) && errs.length) {
    return 'Fehler in der Word-Vorlage: ' + errs
      .map((x) => `${x.properties?.explanation || x.message}`)
      .join('; ');
  }
  return e?.message || String(e);
}

/** Setzt die Platzhalter der Vorlage ein und liefert die fertige DOCX als Blob. */
export function fillTemplate(templateBuf, data) {
  let doc;
  try {
    const zip = new PizZip(templateBuf);
    doc = new Docxtemplater(zip, {
      delimiters: { start: '{{', end: '}}' },
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '',
    });
    doc.render({ ...data, leistungen: SCOPE_TOKEN });
  } catch (e) {
    throw new Error(describeTemplateError(e));
  }
  return doc.getZip().generate({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/** Ersetzt den Absatz mit dem Leistungs-Platzhalter durch das HTML aus dem Editor. */
function injectScope(root, scopeHtml) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.includes(SCOPE_TOKEN)) hits.push(walker.currentNode);
  }
  for (const node of hits) {
    const para = node.parentElement.closest('p') || node.parentElement;
    const span = node.parentElement;
    const cs = getComputedStyle(span);
    const box = document.createElement('div');
    box.className = 'rt-scope';
    box.style.fontFamily = cs.fontFamily;
    box.style.fontSize = cs.fontSize;
    box.style.color = cs.color;
    box.innerHTML = scopeHtml || '';
    para.replaceWith(box);
  }
}

/** Befüllt die Vorlage und rendert sie mit docx-preview (noch ohne Seitenaufteilung). */
async function renderDocx(styleHost, body, { templateBuf, data, scopeHtml }) {
  const blob = fillTemplate(templateBuf, data);
  await renderAsync(blob, body, styleHost, {
    inWrapper: false,
    breakPages: true,
    ignoreLastRenderedPageBreak: true,
    renderHeaders: true,
    renderFooters: true,
    renderFootnotes: false,
    renderEndnotes: false,
    renderComments: false,
    useBase64URL: true,
    experimental: true,
  });
  injectScope(body, scopeHtml);
}

const MM = 96 / 25.4; // px pro mm
const pxToMm = (px) => px / MM;
const FOOTER_BOTTOM_MM = 12;
/** Elemente, die nicht über einen Seitenumbruch hinweg geteilt werden. */
const AVOID_BREAK = 'tr, p, li, img, h1, h2, h3, h4, h5, h6';

/** Abstandhalter vor `el` einfügen, damit es auf der nächsten Seite beginnt. */
function insertSpacer(el, height) {
  let spacer;
  if (el.tagName === 'TR') {
    spacer = document.createElement('tr');
    spacer.className = 'rt-spacer';
    const td = document.createElement('td');
    td.colSpan = 1000;
    td.style.cssText = `height:${height}px;padding:0;border:none;background:transparent;`;
    spacer.append(td);
  } else {
    spacer = document.createElement('div');
    spacer.className = 'rt-spacer';
    spacer.style.cssText = `display:block;height:${height}px;margin:0;padding:0;`;
  }
  el.parentNode.insertBefore(spacer, el);
}

/**
 * Verschiebt Absätze, Tabellenzeilen usw., die über eine Seitengrenze ragen würden,
 * auf die nächste Seite. Liefert die Anzahl der Seiten.
 */
function paginateFlow(flow, pageH) {
  const rootTop = () => flow.getBoundingClientRect().top;
  for (const el of flow.querySelectorAll(AVOID_BREAK)) {
    const r = el.getBoundingClientRect();
    if (r.height <= 0 || r.height > pageH * 0.9) continue;
    const top = r.top - rootTop();
    const bottom = top + r.height;
    const pageEnd = (Math.floor(top / pageH) + 1) * pageH;
    if (bottom > pageEnd + 0.5) insertSpacer(el, pageEnd - top);
  }
  return Math.max(1, Math.ceil((flow.scrollHeight - 1) / pageH));
}

/** Kopf-/Fußzeile in einen flachen Abschnitts-Klon packen, damit die docx-Styles greifen. */
function wrapInSection(section, el) {
  const wrap = section.cloneNode(false);
  wrap.removeAttribute('id');
  Object.assign(wrap.style, {
    position: 'absolute', left: '0', top: '0', margin: '0', minHeight: '0',
    paddingTop: '0', paddingBottom: '0', boxShadow: 'none', background: 'transparent',
  });
  const clone = el.cloneNode(true);
  Object.assign(clone.style, { margin: '0', minHeight: '0', position: 'static' });
  wrap.append(clone);
  return wrap;
}

/**
 * Rendert die befüllte Vorlage als echte A4-Seiten (div.rt-page) in `target`.
 * Vorschau und PDF verwenden genau diese Seiten – dadurch sehen beide gleich aus.
 */
export async function renderPages(target, { templateBuf, data, scopeHtml }) {
  const measure = document.createElement('div');
  measure.className = 'rt-measure';
  const styleHost = document.createElement('div');
  const body = document.createElement('div');
  measure.append(styleHost, body);
  document.body.append(measure);
  try {
    await renderDocx(styleHost, body, { templateBuf, data, scopeHtml });
    await Promise.all([...body.querySelectorAll('img')].map((img) => img.decode?.().catch(() => {})));
    if (document.fonts?.ready) await document.fonts.ready;

    const pages = [];
    const sections = [...body.querySelectorAll('section.docx')];
    if (!sections.length) throw new Error('Die Vorlage enthält keine darstellbaren Seiten.');

    for (const section of sections) {
      const cs = getComputedStyle(section);
      const pageW = section.offsetWidth;
      const pageHTotal = parseFloat(cs.minHeight) || 297 * MM;
      const padTop = parseFloat(cs.paddingTop) || 0;
      const padBottom = parseFloat(cs.paddingBottom) || 0;
      const innerH = Math.floor(pageHTotal - padTop - padBottom);

      // Kopf- und Fußzeile herauslösen und vermessen
      const take = (sel) => {
        const el = section.querySelector(`:scope > ${sel}`);
        if (!el) return null;
        el.remove();
        if (!el.textContent.trim() && !el.querySelector('img')) return null;
        const wrap = wrapInSection(section, el);
        measure.append(wrap);
        const h = wrap.offsetHeight;
        wrap.remove();
        return { wrap, h };
      };
      const header = take('header');
      const footer = take('footer');

      // Fließtext ohne obere/untere Ränder → ein langer Streifen mit Seitenhöhe innerH
      Object.assign(section.style, {
        paddingTop: '0', paddingBottom: '0', minHeight: '0', margin: '0',
        boxShadow: 'none', background: 'transparent', position: 'relative',
      });
      const count = paginateFlow(section, innerH);

      for (let i = 0; i < count; i++) {
        const page = document.createElement('div');
        page.className = 'rt-page';
        page.style.width = `${pageW}px`;
        page.style.height = `${pageHTotal}px`;

        const viewport = document.createElement('div');
        viewport.className = 'rt-page-body';
        viewport.style.cssText = `position:absolute;left:0;right:0;top:${padTop}px;height:${innerH}px;overflow:hidden;`;
        const flow = section.cloneNode(true);
        flow.style.position = 'absolute';
        flow.style.left = '0';
        flow.style.top = `${-i * innerH}px`;
        viewport.append(flow);
        page.append(viewport);

        if (header) {
          const h = header.wrap.cloneNode(true);
          h.style.top = `${Math.max(5 * MM, (padTop - header.h) / 2)}px`;
          page.append(h);
        }
        if (footer) {
          const f = footer.wrap.cloneNode(true);
          // Unterkante 12 mm über dem Seitenende, aber nie im Inhaltsbereich
          const top = Math.max(pageHTotal - padBottom + 2 * MM, pageHTotal - FOOTER_BOTTOM_MM * MM - footer.h);
          f.style.top = `${top}px`;
          page.append(f);
        }
        pages.push(page);
      }
    }
    target.replaceChildren(styleHost, ...pages);
    return pages;
  } finally {
    measure.remove();
  }
}

/** Bilddatei (beliebiges Browserformat) in PNG/JPEG-Bytes für pdf-lib umwandeln. */
async function imageForPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.type === 'image/png') return { bytes, kind: 'png' };
  if (file.type === 'image/jpeg') return { bytes, kind: 'jpg' };
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'png' };
}

/** Text auf Zeichen reduzieren, die die PDF-Standardschrift (WinAnsi) darstellen kann. */
const winAnsi = (s) => s.replace(/[^\x20-\x7E\xA0-\xFF–—„“”‚‘’€…]/g, '?');

async function appendAttachments(pdfBytes, attachments) {
  if (!attachments.length) return pdfBytes;
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const out = await PDFDocument.load(pdfBytes);
  const font = await out.embedFont(StandardFonts.Helvetica);
  for (const att of attachments) {
    const file = att.file;
    if (file.type === 'application/pdf') {
      const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
      continue;
    }
    const { bytes, kind } = await imageForPdf(file);
    const img = kind === 'png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    const landscape = img.width > img.height;
    const [W, H] = landscape ? [841.89, 595.28] : [595.28, 841.89];
    const page = out.addPage([W, H]);
    const margin = 36;
    const captionH = 22;
    page.drawText(winAnsi(`Anlage: ${att.label || file.name}`), {
      x: margin, y: H - margin - 10, size: 10, font, color: rgb(0.3, 0.3, 0.3),
    });
    const maxW = W - 2 * margin;
    const maxH = H - 2 * margin - captionH;
    const s = Math.min(maxW / img.width, maxH / img.height);
    const w = img.width * s;
    const h = img.height * s;
    page.drawImage(img, { x: (W - w) / 2, y: margin + (maxH - h), width: w, height: h });
  }
  return out.save();
}

/**
 * Erzeugt das komplette PDF (Rechnung + Anlagen) und gibt es als Uint8Array zurück.
 * Jede Seite aus renderPages() wird 1:1 als Bild auf eine PDF-Seite gelegt.
 */
export async function buildPdf({ templateBuf, data, scopeHtml, attachments = [] }) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const host = document.createElement('div');
  host.className = 'rt-export-host';
  document.body.append(host);
  try {
    const pages = await renderPages(host, { templateBuf, data, scopeHtml });
    let pdf = null;
    for (const page of pages) {
      const wMm = pxToMm(page.offsetWidth);
      const hMm = pxToMm(page.offsetHeight);
      const orientation = wMm > hMm ? 'landscape' : 'portrait';
      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: [wMm, hMm], orientation, compress: true });
      else pdf.addPage([wMm, hMm], orientation);
      const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#ffffff', logging: false });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wMm, hMm, undefined, 'FAST');
    }
    pdf.setProperties({ title: `Rechnung ${data.rechnungsnummer || ''}`.trim(), creator: 'Rechnungstool' });
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    return appendAttachments(bytes, attachments);
  } finally {
    host.remove();
  }
}
