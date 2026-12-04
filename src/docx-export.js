// Export der Abrechnung als bearbeitbare Word-Datei (.docx) – komplett im Browser.
// - Platzhalter werden wie beim PDF per docxtemplater befüllt.
// - Der Leistungsumfang aus dem Editor (HTML) wird in echtes Word-XML übersetzt:
//   Absätze, Überschriften, fett/kursiv/unterstrichen/durchgestrichen, Ausrichtung,
//   Aufzählungen/Nummerierungen (Word-Listen) und Tabellen (inkl. verbundener Zellen).
// - Anlagen kommen als Bilder auf eigene Seiten (eigener Abschnitt, bei Querformat quer).
//   PDF-Anlagen werden dafür mit pdf.js in Bilder umgewandelt.
import { fillTemplateZip, SCOPE_TOKEN, imageForPdf, attachmentCaption } from './render.js';
import { MARKER, DATA_PREFIX } from './docx-import.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const REL_NUMBERING = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering';
const CT_NUMBERING = 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml';
const BORDER = '9AA0AA';
const HEADER_FILL = 'F1F2F4';
const EMU_PER_TWIP = 635;
const REL_CUSTOM = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties';
const CT_CUSTOM = 'application/vnd.openxmlformats-officedocument.custom-properties+xml';
const CUSTOM_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/custom-properties';
const VT_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes';
/** Felder der Abrechnung, die für einen späteren Import in die Word-Datei geschrieben werden. */
const DATA_FIELDS = ['nummer', 'datum', 'von', 'bis', 'stunden', 'stundensatz', 'netto', 'ustSatz', 'zahlungsziel', 'hinweis'];

/** Abrechnungsdaten als benutzerdefinierte Dokumenteigenschaften („Daftar.nummer“ …) ablegen. */
function addCustomProperties(zip, invoice) {
  const path = 'docProps/custom.xml';
  let xml = zip.file(path)?.asText();
  if (!xml) {
    xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="${CUSTOM_NS}" xmlns:vt="${VT_NS}"></Properties>`;
    let rels = zip.file('_rels/.rels').asText();
    if (!rels.includes('docProps/custom.xml')) {
      rels = rels.replace('</Relationships>', `<Relationship Id="rIdDaftarCustom" Type="${REL_CUSTOM}" Target="docProps/custom.xml"/></Relationships>`);
      zip.file('_rels/.rels', rels);
    }
    let ct = zip.file('[Content_Types].xml').asText();
    if (!ct.includes('/docProps/custom.xml')) {
      ct = ct.replace('</Types>', `<Override PartName="/docProps/custom.xml" ContentType="${CT_CUSTOM}"/></Types>`);
      zip.file('[Content_Types].xml', ct);
    }
  }
  // leeres, selbstschließendes <Properties …/> aufklappen
  xml = xml.replace(/<Properties\b([^>]*?)\/>/, '<Properties$1></Properties>');
  // alte Daftar-Einträge entfernen, dann neu anhängen
  xml = xml.replace(new RegExp(`<property\\b[^>]*name="${DATA_PREFIX.replace('.', '\\.')}[^"]*"[^>]*>[\\s\\S]*?</property>`, 'g'), '');
  let pid = Math.max(1, ...[...xml.matchAll(/pid="(\d+)"/g)].map((m) => Number(m[1])));
  const props = [['version', '1'], ...DATA_FIELDS.map((k) => [k, invoice?.[k] ?? ''])]
    .map(([k, v]) => { pid += 1; return `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${pid}" name="${DATA_PREFIX}${k}"><vt:lpwstr>${esc(String(v))}</vt:lpwstr></property>`; })
    .join('');
  xml = xml.replace('</Properties>', `${props}</Properties>`);
  zip.file(path, xml);
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------------------
// Laufweiten-/Schrift-Eigenschaften (Reihenfolge nach OOXML-Schema!)
// ---------------------------------------------------------------------------
function baseRunProps(paragraphXml) {
  const rpr = (paragraphXml.match(/<w:r(?:\s[^>]*)?>\s*<w:rPr>([\s\S]*?)<\/w:rPr>/) || [])[1] || '';
  const pick = (re) => (rpr.match(re) || [])[0] || '';
  const size = Number((rpr.match(/<w:sz w:val="(\d+)"/) || [])[1]) || 22;
  return { fonts: pick(/<w:rFonts\b[^>]*\/>/), color: pick(/<w:color\b[^>]*\/>/), size };
}

function runProps(ctx, marks = {}) {
  const size = Math.round(ctx.base.size * (marks.scale || 1));
  return `<w:rPr>${ctx.base.fonts}${marks.b ? '<w:b/><w:bCs/>' : ''}${marks.i ? '<w:i/><w:iCs/>' : ''}`
    + `${marks.s ? '<w:strike/>' : ''}${marks.color ? `<w:color w:val="${marks.color}"/>` : ctx.base.color}`
    + `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${marks.u ? '<w:u w:val="single"/>' : ''}</w:rPr>`;
}

const textRun = (text, ctx, marks) => `<w:r>${runProps(ctx, marks)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;

/** Inline-Inhalt eines Elements als Folge von <w:r>. */
function inlineRuns(node, ctx, marks = {}) {
  let out = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) {
      if (c.nodeValue) out += textRun(c.nodeValue, ctx, marks);
      continue;
    }
    if (c.nodeType !== 1) continue;
    const tag = c.tagName.toLowerCase();
    if (tag === 'br') { out += '<w:r><w:br/></w:r>'; continue; }
    const m = { ...marks };
    if (tag === 'strong' || tag === 'b') m.b = true;
    if (tag === 'em' || tag === 'i') m.i = true;
    if (tag === 'u') m.u = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') m.s = true;
    out += inlineRuns(c, ctx, m);
  }
  return out;
}

function alignOf(el) {
  const a = (el.style && el.style.textAlign) || el.getAttribute?.('align') || '';
  return { center: 'center', right: 'right', justify: 'both', left: 'left' }[a] || '';
}

/** Absatz in Schema-Reihenfolge: keepNext, numPr, pBdr, spacing, ind, jc. */
function paragraph(runs, { keepNext, numPr, border, before = 0, after = 80, indLeft, align } = {}) {
  const ppr = `${keepNext ? '<w:keepNext/>' : ''}`
    + `${numPr ? `<w:numPr><w:ilvl w:val="${numPr.ilvl}"/><w:numId w:val="${numPr.numId}"/></w:numPr>` : ''}`
    + `${border ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="${BORDER}"/></w:pBdr>` : ''}`
    + `<w:spacing w:before="${before}" w:after="${after}"/>`
    + `${indLeft ? `<w:ind w:left="${indLeft}"/>` : ''}`
    + `${align ? `<w:jc w:val="${align}"/>` : ''}`;
  return `<w:p><w:pPr>${ppr}</w:pPr>${runs}</w:p>`;
}

// ---------------------------------------------------------------------------
// Blöcke
// ---------------------------------------------------------------------------
function blocks(parent, ctx, st = {}) {
  let out = '';
  const marks = st.marks || {};
  const after = st.inCell ? 0 : 80;
  for (const n of parent.childNodes) {
    if (n.nodeType === 3) {
      if (n.nodeValue.trim()) out += paragraph(textRun(n.nodeValue, ctx, marks), { after, indLeft: st.indLeft });
      continue;
    }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName.toLowerCase();
    if (tag === 'p' || tag === 'div') {
      out += paragraph(inlineRuns(n, ctx, marks), { after, indLeft: st.indLeft, align: alignOf(n) });
    } else if (/^h[1-6]$/.test(tag)) {
      const scale = { h1: 1.5, h2: 1.3, h3: 1.15, h4: 1.05 }[tag] || 1;
      out += paragraph(inlineRuns(n, ctx, { ...marks, b: true, scale }), { keepNext: true, before: 120, after: 60, indLeft: st.indLeft, align: alignOf(n) });
    } else if (tag === 'ul' || tag === 'ol') {
      out += list(n, ctx, { ...st, depth: (st.depth ?? -1) + 1 });
    } else if (tag === 'table') {
      out += table(n, ctx);
      if (!st.inCell) out += paragraph('', { after: 40 });
    } else if (tag === 'hr') {
      out += paragraph('', { border: true, after });
    } else if (tag === 'blockquote') {
      out += blocks(n, ctx, { ...st, indLeft: (st.indLeft || 0) + 567, marks: { ...marks, i: true } });
    } else {
      out += paragraph(inlineRuns(n, ctx, marks), { after, indLeft: st.indLeft });
    }
  }
  return out;
}

function list(el, ctx, st) {
  const ordered = el.tagName.toLowerCase() === 'ol';
  const numId = ctx.newNum(ordered, Number(el.getAttribute('start')) || 1);
  const ilvl = Math.min(st.depth, 8);
  let out = '';
  for (const li of el.children) {
    if (li.tagName.toLowerCase() !== 'li') continue;
    let first = true;
    for (const c of li.childNodes) {
      const tag = c.nodeType === 1 ? c.tagName.toLowerCase() : '#text';
      if (tag === 'ul' || tag === 'ol') { out += list(c, ctx, { ...st, depth: st.depth + 1 }); continue; }
      if (tag === '#text' && !c.nodeValue.trim()) continue;
      const runs = tag === '#text' ? textRun(c.nodeValue, ctx, st.marks) : inlineRuns(c, ctx, st.marks || {});
      out += first
        ? paragraph(runs, { numPr: { numId, ilvl }, after: st.inCell ? 0 : 40, align: c.nodeType === 1 ? alignOf(c) : '' })
        : paragraph(runs, { indLeft: 360 * (ilvl + 1), after: st.inCell ? 0 : 40 });
      first = false;
    }
    if (first) out += paragraph('', { numPr: { numId, ilvl }, after: 40 }); // leerer Listenpunkt
  }
  return out;
}

/** Tabelle inkl. colspan/rowspan; Kopfzeilen werden auf Folgeseiten wiederholt. */
function table(tbl, ctx) {
  const rows = [...tbl.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tfoot > tr, :scope > tr')];
  const grid = [];
  let cols = 0;
  rows.forEach((tr, r) => {
    grid[r] ||= [];
    let c = 0;
    for (const cell of tr.children) {
      while (grid[r][c]) c += 1;
      const cs = Math.max(1, Number(cell.getAttribute('colspan')) || 1);
      const rs = Math.max(1, Number(cell.getAttribute('rowspan')) || 1);
      for (let dr = 0; dr < rs; dr++) {
        grid[r + dr] ||= [];
        for (let dc = 0; dc < cs; dc++) grid[r + dr][c + dc] = { cell, r0: r, c0: c, cs, rs };
      }
      c += cs;
    }
  });
  grid.length = rows.length; // rowspan über das Tabellenende hinaus ignorieren
  grid.forEach((row) => { cols = Math.max(cols, row.length); });
  if (!cols) return '';
  const colW = Math.floor(ctx.textWidth / cols);
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${BORDER}"/>`).join('');
  let xml = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders>`
    + '<w:tblLayout w:type="autofit"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>'
    + '<w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>'
    + '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>'
    + `<w:tblGrid>${`<w:gridCol w:w="${colW}"/>`.repeat(cols)}</w:tblGrid>`;

  let leadingHeader = true;
  grid.forEach((row, r) => {
    const origins = row.filter((g) => g && g.r0 === r && g.c0 === row.indexOf(g));
    const isHeader = origins.length > 0 && origins.every((g) => g.cell.tagName.toLowerCase() === 'th');
    leadingHeader = leadingHeader && isHeader;
    xml += `<w:tr><w:trPr><w:cantSplit/>${leadingHeader ? '<w:tblHeader/>' : ''}</w:trPr>`;
    for (let c = 0; c < cols;) {
      const g = row[c];
      if (!g) {
        xml += `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`;
        c += 1;
        continue;
      }
      const span = g.cs > 1 ? `<w:gridSpan w:val="${g.cs}"/>` : '';
      const w = `<w:tcW w:w="${colW * g.cs}" w:type="dxa"/>`;
      if (g.r0 !== r) {
        xml += `<w:tc><w:tcPr>${w}${span}<w:vMerge/></w:tcPr><w:p/></w:tc>`;
      } else {
        const th = g.cell.tagName.toLowerCase() === 'th';
        const content = blocks(g.cell, ctx, { inCell: true, marks: th ? { b: true } : {} }) || '<w:p/>';
        xml += `<w:tc><w:tcPr>${w}${span}${g.rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}`
          + `${th ? `<w:shd w:val="clear" w:color="auto" w:fill="${HEADER_FILL}"/>` : ''}</w:tcPr>${content}</w:tc>`;
      }
      c += g.cs;
    }
    xml += '</w:tr>';
  });
  return `${xml}</w:tbl>`;
}

// ---------------------------------------------------------------------------
// Nummerierungen (numbering.xml)
// ---------------------------------------------------------------------------
const ABS_BULLET = 90001;
const ABS_ORDERED = 90002;

function abstractNums(fonts) {
  const bullets = ['•', '◦', '▪'];
  const ordered = [['decimal', '%1.'], ['lowerLetter', '%2)'], ['lowerRoman', '%3.']];
  const lvls = (kind) => Array.from({ length: 9 }, (_, i) => {
    const [fmt, text] = kind === 'bullet' ? ['bullet', bullets[i % 3]] : [ordered[i % 3][0], `%${i + 1}${ordered[i % 3][1].slice(2)}`];
    return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${esc(text)}"/>`
      + `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (i + 1)}" w:hanging="360"/></w:pPr>`
      + `${kind === 'bullet' ? `<w:rPr>${fonts}</w:rPr>` : ''}</w:lvl>`;
  }).join('');
  return `<w:abstractNum w:abstractNumId="${ABS_BULLET}"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('bullet')}</w:abstractNum>`
    + `<w:abstractNum w:abstractNumId="${ABS_ORDERED}"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('ordered')}</w:abstractNum>`;
}

function addNumbering(zip, nums, fonts) {
  if (!nums.length) return;
  const numsXml = nums.map(({ id, ordered, start }) => `<w:num w:numId="${id}"><w:abstractNumId w:val="${ordered ? ABS_ORDERED : ABS_BULLET}"/>`
    + `${ordered ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${start}"/></w:lvlOverride>` : ''}</w:num>`).join('');
  const path = 'word/numbering.xml';
  let xml = zip.file(path)?.asText();
  if (!xml) {
    xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W_NS}"></w:numbering>`;
    addRelationship(zip, REL_NUMBERING, 'numbering.xml');
    let ct = zip.file('[Content_Types].xml').asText();
    if (!ct.includes('/word/numbering.xml')) {
      ct = ct.replace('</Types>', `<Override PartName="/word/numbering.xml" ContentType="${CT_NUMBERING}"/></Types>`);
      zip.file('[Content_Types].xml', ct);
    }
  }
  // Schema: alle abstractNum vor den num-Einträgen
  const firstNum = xml.search(/<w:num[\s>]/);
  const abs = abstractNums(fonts);
  xml = firstNum >= 0 ? xml.slice(0, firstNum) + abs + xml.slice(firstNum) : xml.replace('</w:numbering>', `${abs}</w:numbering>`);
  const cleanup = xml.indexOf('<w:numIdMacAtCleanup');
  xml = cleanup >= 0 ? xml.slice(0, cleanup) + numsXml + xml.slice(cleanup) : xml.replace('</w:numbering>', `${numsXml}</w:numbering>`);
  zip.file(path, xml);
}

let relCounter = 0;
function addRelationship(zip, type, target) {
  const path = 'word/_rels/document.xml.rels';
  let rels = zip.file(path).asText();
  let id;
  do { relCounter += 1; id = `rIdRt${relCounter}`; } while (rels.includes(`Id="${id}"`));
  rels = rels.replace('</Relationships>', `<Relationship Id="${id}" Type="${type}" Target="${target}"/></Relationships>`);
  zip.file(path, rels);
  return id;
}

function ensureContentType(zip, ext, type) {
  let ct = zip.file('[Content_Types].xml').asText();
  if (!new RegExp(`Extension="${ext}"`, 'i').test(ct)) {
    ct = ct.replace('</Types>', `<Default Extension="${ext}" ContentType="${type}"/></Types>`);
    zip.file('[Content_Types].xml', ct);
  }
}

// ---------------------------------------------------------------------------
// Anlagen → Bilder
// ---------------------------------------------------------------------------
async function pdfToImages(file) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const pages = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 150 / 72 }); // ca. 150 dpi, Drehung wird berücksichtigt
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const c2d = canvas.getContext('2d');
      c2d.fillStyle = '#fff';
      c2d.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: c2d, viewport }).promise;
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()), ext: 'jpeg', w: canvas.width, h: canvas.height });
      page.cleanup();
    }
  } finally {
    doc.destroy();
  }
  return pages;
}

async function attachmentImages(attachments) {
  const out = [];
  for (const [idx, att] of attachments.entries()) {
    const n = idx + 1;
    if (att.file.type === 'application/pdf') {
      let pages;
      try {
        pages = await pdfToImages(att.file);
      } catch (e) {
        console.error(e);
        throw new Error(`Die Anlage „${att.label || att.file.name}“ konnte nicht in Bilder umgewandelt werden.`);
      }
      pages.forEach((p, i) => out.push({ ...p, caption: attachmentCaption(att, n, i + 1, pages.length), name: att.label }));
    } else {
      const { bytes, kind } = await imageForPdf(att.file);
      const bmp = await createImageBitmap(new Blob([bytes]));
      out.push({ bytes, ext: kind === 'png' ? 'png' : 'jpeg', w: bmp.width, h: bmp.height, caption: attachmentCaption(att, n, 1, 1), name: att.label });
      bmp.close?.();
    }
  }
  return out;
}

function drawing(relId, cx, cy, id, name) {
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'
    + `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${esc(name)}"/>`
    + '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
    + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`
    + '<a:ln w="6350"><a:solidFill><a:srgbClr val="C7C7CC"/></a:solidFill></a:ln></pic:spPr></pic:pic>'
    + '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
}

/** Abschnittseigenschaften für eine Anlagenseite (neue Seite, ggf. Querformat). */
function sectionFor(baseSect, page, landscape) {
  const [w, h] = landscape ? [page.h, page.w] : [page.w, page.h];
  let s = baseSect.replace(/<w:type\b[^>]*\/>/, '');
  s = s.replace(/<w:pgSz\b[^>]*\/>/, `<w:type w:val="nextPage"/><w:pgSz w:w="${w}" w:h="${h}"${landscape ? ' w:orient="landscape"' : ''}/>`);
  return s;
}

// ---------------------------------------------------------------------------
// Hauptfunktion
// ---------------------------------------------------------------------------
export async function buildDocx({ templateBuf, data, scopeHtml, attachments = [], invoice = null }) {
  const zip = fillTemplateZip(templateBuf, data);
  let xml = zip.file('word/document.xml').asText();

  // Seitengröße und Ränder aus dem (letzten) Abschnitt der Vorlage
  const bodyEnd = xml.lastIndexOf('</w:body>');
  const sectStart = xml.lastIndexOf('<w:sectPr', bodyEnd);
  const baseSect = sectStart >= 0 ? xml.slice(sectStart, xml.indexOf('</w:sectPr>', sectStart) + 11) : '';
  const num = (re, d) => Number((baseSect.match(re) || [])[1]) || d;
  const page = { w: num(/<w:pgSz[^>]*w:w="(\d+)"/, 11906), h: num(/<w:pgSz[^>]*w:h="(\d+)"/, 16838) };
  const mar = {
    top: num(/<w:pgMar[^>]*w:top="(\d+)"/, 1134), bottom: num(/<w:pgMar[^>]*w:bottom="(\d+)"/, 1134),
    left: num(/<w:pgMar[^>]*w:left="(\d+)"/, 1134), right: num(/<w:pgMar[^>]*w:right="(\d+)"/, 1134),
  };

  // Leistungsumfang einsetzen
  const nums = [];
  let nextNumId = 90001;
  let idx;
  while ((idx = xml.indexOf(SCOPE_TOKEN)) >= 0) {
    const pStart = Math.max(xml.lastIndexOf('<w:p>', idx), xml.lastIndexOf('<w:p ', idx));
    const pEnd = xml.indexOf('</w:p>', idx) + 6;
    const pXml = xml.slice(pStart, pEnd);
    const before = xml.slice(0, pStart);
    const inCell = (before.match(/<w:tc[\s>]/g) || []).length > (before.match(/<\/w:tc>/g) || []).length;
    const ctx = {
      base: baseRunProps(pXml),
      textWidth: page.w - mar.left - mar.right,
      newNum: (ordered, start) => { const id = nextNumId++; nums.push({ id, ordered, start }); return id; },
    };
    const parsed = new DOMParser().parseFromString(`<div>${scopeHtml || ''}</div>`, 'text/html').body.firstElementChild;
    let body = blocks(parsed, ctx);
    if (!body && inCell) body = '<w:p/>';
    // Unsichtbare Textmarke um den Leistungsbereich – für einen späteren exakten Import
    if (!xml.includes(`w:name="${MARKER}"`)) {
      body = `<w:bookmarkStart w:id="90901" w:name="${MARKER}"/>${body}<w:bookmarkEnd w:id="90901"/>`;
    }
    xml = before + body + xml.slice(pEnd);
    if (!zip.__numFonts) zip.__numFonts = ctx.base.fonts;
  }
  addNumbering(zip, nums, zip.__numFonts || '');

  // Anlagen: jede Seite als Bild in einem eigenen Abschnitt
  const images = attachments.length ? await attachmentImages(attachments) : [];
  if (images.length && baseSect) {
    let extra = '';
    // Ende des Rechnungsteils markieren (unsichtbarer Absatz mit den Original-Abschnittseigenschaften)
    extra += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>${baseSect}</w:pPr></w:p>`;
    let lastSect = baseSect;
    images.forEach((img, i) => {
      const landscape = img.w > img.h;
      const pw = landscape ? page.h : page.w;
      const ph = landscape ? page.w : page.h;
      const boxW = pw - mar.left - mar.right;
      const boxH = ph - mar.top - mar.bottom - 900; // Platz für die Beschriftung
      const s = Math.min(boxW / img.w, boxH / img.h);
      const cx = Math.round(img.w * s * EMU_PER_TWIP);
      const cy = Math.round(img.h * s * EMU_PER_TWIP);
      const name = `rt-anlage-${i + 1}.${img.ext}`;
      zip.file(`word/media/${name}`, img.bytes);
      ensureContentType(zip, img.ext, img.ext === 'png' ? 'image/png' : 'image/jpeg');
      const relId = addRelationship(zip, REL_IMAGE, `media/${name}`);
      const sect = sectionFor(baseSect, page, landscape);
      const caption = `<w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="120"/></w:pPr>${textRun(img.caption, { base: { fonts: '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>', color: '', size: 19 } }, { color: '59595F' })}</w:p>`;
      const isLast = i === images.length - 1;
      extra += caption
        + `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/>${isLast ? '' : sect}</w:pPr>${drawing(relId, cx, cy, 7000 + i, img.name || `Anlage ${i + 1}`)}</w:p>`;
      lastSect = sect;
    });
    const bodySectStart = xml.lastIndexOf('<w:sectPr', xml.lastIndexOf('</w:body>'));
    const bodySectEnd = xml.indexOf('</w:sectPr>', bodySectStart) + 11;
    xml = xml.slice(0, bodySectStart) + extra + lastSect + xml.slice(bodySectEnd);
  }

  zip.file('word/document.xml', xml);
  addCustomProperties(zip, invoice);
  return zip.generate({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });
}
