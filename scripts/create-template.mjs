// Erzeugt die Basis-Rechnungsvorlage public/vorlage.docx
// Aufruf: npm run template
// Die erzeugte Datei kann jederzeit durch eine eigene Word-Vorlage ersetzt werden,
// solange sie die gleichen {{platzhalter}} verwendet (siehe README).
import fs from 'node:fs';
import path from 'node:path';
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, Footer, TabStopType,
} from 'docx';

const FONT = 'Arial';
const GREY = '666666';
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

const t = (text, opts = {}) => new TextRun({ text, font: FONT, size: 20, ...opts });
const p = (children, opts = {}) => new Paragraph({ children: Array.isArray(children) ? children : [children], spacing: { after: 0 }, ...opts });

const cell = (paragraphs, width, opts = {}) => new TableCell({
  children: paragraphs,
  width: { size: width, type: WidthType.DXA },
  borders: noBorders,
  ...opts,
});

// --- Kopf: Empfänger links, Absender rechts --------------------------------
const header = new Table({
  width: { size: 9638, type: WidthType.DXA },
  columnWidths: [5400, 4238],
  borders: noBorders,
  rows: [new TableRow({
    children: [
      cell([
        p(t('{{an_name}} · {{an_strasse}} · {{an_plz}} {{an_ort}}', { size: 14, color: GREY, underline: {} })),
        p(t(' ')),
        p(t('{{ag_name}}', { bold: true })),
        p(t('{{ag_zusatz}}')),
        p(t('{{ag_strasse}}')),
        p(t('{{ag_plz}} {{ag_ort}}')),
        p(t('{{ag_land}}')),
      ], 5400),
      cell([
        p(t('{{an_name}}', { bold: true, size: 24 }), { alignment: AlignmentType.RIGHT }),
        p(t('{{an_strasse}}'), { alignment: AlignmentType.RIGHT }),
        p(t('{{an_plz}} {{an_ort}}'), { alignment: AlignmentType.RIGHT }),
        p(t(' '), { alignment: AlignmentType.RIGHT }),
        p(t('Tel.: {{an_telefon}}'), { alignment: AlignmentType.RIGHT }),
        p(t('E-Mail: {{an_email}}'), { alignment: AlignmentType.RIGHT }),
        // Optionale Zeilen: Stehen öffnendes und schließendes Tag jeweils allein in einem Absatz,
        // entfernt docxtemplater diese Absätze – und bei leerem Wert auch die Zeile dazwischen.
        p(t('{{#zeige_steuernummer}}'), { alignment: AlignmentType.RIGHT }),
        p(t('Steuernr.: {{an_steuernummer}}'), { alignment: AlignmentType.RIGHT }),
        p(t('{{/zeige_steuernummer}}'), { alignment: AlignmentType.RIGHT }),
        p(t('{{#zeige_ustid}}'), { alignment: AlignmentType.RIGHT }),
        p(t('USt-IdNr.: {{an_ustid}}'), { alignment: AlignmentType.RIGHT }),
        p(t('{{/zeige_ustid}}'), { alignment: AlignmentType.RIGHT }),
      ], 4238),
    ],
  })],
});

// --- Rechnungsdaten -------------------------------------------------------
const metaRow = (label, value) => new TableRow({
  children: [
    cell([p(t(label, { color: GREY }))], 2600),
    cell([p(t(value))], 3400),
  ],
});
const meta = new Table({
  width: { size: 6000, type: WidthType.DXA },
  columnWidths: [2600, 3400],
  borders: noBorders,
  rows: [
    metaRow('Rechnungsnummer', '{{rechnungsnummer}}'),
    metaRow('Rechnungsdatum', '{{rechnungsdatum}}'),
    // Optionale Zeilen: Beginnen und enden die Bedingungs-Tags in derselben Tabellenzeile,
    // entfernt docxtemplater die ganze Zeile, wenn die Bedingung nicht erfüllt ist.
    metaRow('{{#zeige_leistungszeitraum}}Leistungszeitraum', '{{leistungszeitraum}}{{/zeige_leistungszeitraum}}'),
    metaRow('{{#zeige_projekt}}Projekt', '{{projekt}}{{/zeige_projekt}}'),
  ],
});

// --- Summen ---------------------------------------------------------------
const line = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const sumRow = (label, value, bold = false, top = false) => new TableRow({
  children: [
    cell([p(t(label, { bold }))], 6638, top ? { borders: { ...noBorders, top: line } } : {}),
    cell([p(t(value, { bold }), { alignment: AlignmentType.RIGHT })], 3000, top ? { borders: { ...noBorders, top: line } } : {}),
  ],
});
const sums = new Table({
  width: { size: 9638, type: WidthType.DXA },
  columnWidths: [6638, 3000],
  borders: noBorders,
  rows: [
    sumRow('Nettobetrag', '{{netto}}', false, true),
    sumRow('zzgl. {{ust_satz}} USt.', '{{ust_betrag}}'),
    sumRow('Rechnungsbetrag', '{{brutto}}', true, true),
  ],
});

const footer = new Footer({
  children: [
    p(t('{{an_name}} · {{an_strasse}} · {{an_plz}} {{an_ort}}', { size: 16 }), {
      alignment: AlignmentType.CENTER,
      border: { top: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 6 } },
    }),
    p(t('{{an_bank}} · IBAN: {{an_iban}} · BIC: {{an_bic}}', { size: 16 }), { alignment: AlignmentType.CENTER }),
  ],
});

const doc = new Document({
  creator: 'Rechnungstool',
  title: 'Rechnungsvorlage',
  styles: { default: { document: { run: { font: FONT, size: 20 } } } },
  sections: [{
    properties: {
      page: {
        size: { width: 11906, height: 16838 }, // A4
        margin: { top: 1134, bottom: 1701, left: 1134, right: 1134, footer: 794 },
      },
    },
    footers: { default: footer },
    children: [
      header,
      p(t(' '), { spacing: { after: 600 } }),
      p(t('Rechnung', { bold: true, size: 36 }), { spacing: { after: 200 } }),
      meta,
      p(t(' '), { spacing: { after: 200 } }),
      p(t('{{anrede}}'), { spacing: { after: 200 } }),
      p(t('für die im genannten Zeitraum erbrachten Leistungen erlaube ich mir, wie folgt abzurechnen:'), { spacing: { after: 200 } }),
      p(t('Leistungen', { bold: true }), { spacing: { after: 100 } }),
      // Dieser Absatz wird komplett durch den Inhalt des Editors (Text/Tabellen) ersetzt.
      // Der Platzhalter muss allein in einem eigenen Absatz stehen.
      p(t('{{leistungen}}')),
      p(t(' '), { spacing: { after: 200 } }),
      sums,
      p(t(' '), { spacing: { after: 200 } }),
      p(t('{{hinweis}}'), { spacing: { after: 200 } }),
      p(t('Bitte überweisen Sie den Rechnungsbetrag bis zum {{faellig_am}} unter Angabe der Rechnungsnummer auf das unten angegebene Konto.'), { spacing: { after: 200 } }),
      p(t('Mit freundlichen Grüßen')),
      p(t(' ')),
      p(t('{{an_name}}')),
    ],
  }],
});

const out = path.resolve('public/vorlage.docx');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, await Packer.toBuffer(doc));
console.log('Vorlage geschrieben:', out);
