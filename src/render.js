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

/**
 * Rendert die befüllte Vorlage als HTML in `container`.
 * Gibt die gerenderten Seiten (section.docx) zurück.
 */
export async function renderInto(container, { templateBuf, data, scopeHtml }) {
  const blob = fillTemplate(templateBuf, data);
  const styleHost = document.createElement('div');
  const body = document.createElement('div');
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
  container.replaceChildren(styleHost, body);
  injectScope(body, scopeHtml);
  return [...body.querySelectorAll('section.docx')];
}

const pxToMm = (px) => (px * 25.4) / 96;
const FOOTER_BOTTOM_MM = 12;

async function elementToImage(el, html2canvas) {
  const canvas = await html2canvas(el, { scale: 3, backgroundColor: null, logging: false });
  return {
    data: canvas.toDataURL('image/png'),
    wMm: pxToMm(el.offsetWidth),
    hMm: pxToMm(el.offsetHeight),
  };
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
 */
export async function buildPdf({ templateBuf, data, scopeHtml, attachments = [] }) {
  const [{ default: html2pdf }, { default: html2canvas }] = await Promise.all([import('html2pdf.js'), import('html2canvas')]);
  const host = document.createElement('div');
  host.className = 'rt-export-host';
  document.body.append(host);
  try {
    const sections = await renderInto(host, { templateBuf, data, scopeHtml });
    if (!sections.length) throw new Error('Die Vorlage enthält keine darstellbaren Seiten.');

    // Seitenränder aus der Vorlage übernehmen
    const first = getComputedStyle(sections[0]);
    const marginTop = pxToMm(parseFloat(first.paddingTop) || 0);
    const marginBottom = pxToMm(parseFloat(first.paddingBottom) || 0);
    const padLeft = pxToMm(parseFloat(first.paddingLeft) || 0);

    // Kopf-/Fußzeile separat rendern – sie werden auf jeder PDF-Seite wiederholt.
    const headerEl = sections[0].querySelector(':scope > header');
    const footerEl = sections[0].querySelector(':scope > footer');
    [headerEl, footerEl].forEach((el) => {
      if (!el) return;
      el.style.margin = '0';
      el.style.minHeight = '0';
    });
    const headerImg = headerEl && headerEl.textContent.trim() ? await elementToImage(headerEl, html2canvas) : null;
    const footerImg = footerEl && footerEl.textContent.trim() ? await elementToImage(footerEl, html2canvas) : null;

    sections.forEach((s, i) => {
      s.querySelectorAll(':scope > header, :scope > footer').forEach((el) => el.remove());
      s.style.paddingTop = '0';
      s.style.paddingBottom = '0';
      s.style.minHeight = '0';
      s.style.margin = '0';
      s.style.boxShadow = 'none';
      if (i > 0) s.style.pageBreakBefore = 'always';
    });

    const worker = html2pdf()
      .set({
        margin: [marginTop, 0, marginBottom, 0],
        image: { type: 'jpeg', quality: 0.92 },
        html2canvas: { scale: 2, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'p', 'li', 'img', 'h3', 'h4'] },
      })
      .from(host.lastElementChild)
      .toPdf();
    const pdf = await worker.get('pdf');

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const pages = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      if (headerImg) {
        const y = Math.max(5, (marginTop - headerImg.hMm) / 2);
        pdf.addImage(headerImg.data, 'PNG', padLeft, y, headerImg.wMm, headerImg.hMm);
      }
      if (footerImg) {
        // Unterkante der Fußzeile 12 mm über dem Seitenende (wie in der Vorschau),
        // aber nie in den Inhaltsbereich hinein.
        const y = Math.max(pageH - marginBottom + 2, pageH - FOOTER_BOTTOM_MM - footerImg.hMm);
        pdf.addImage(footerImg.data, 'PNG', (pageW - footerImg.wMm) / 2, y, footerImg.wMm, footerImg.hMm);
      }
    }
    pdf.setProperties({ title: `Rechnung ${data.rechnungsnummer || ''}`.trim(), creator: 'Rechnungstool' });

    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    return appendAttachments(bytes, attachments);
  } finally {
    host.remove();
  }
}
