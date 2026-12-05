# Daftar

*دفتر – persisch-arabisch für „Rechnungsbuch“.*


Rein clientseitige Web-App, die aus einer Word-Vorlage (`.docx`) eine fertige Rechnungs-PDF erzeugt.
Es gibt **kein Backend**: Alle Daten bleiben im `localStorage` des Browsers, auf Netlify wird nur die statische Seite ausgeliefert.

## Funktionen

- **Auftragnehmer** (eigene Adresse, Bank, Steuernummer, USt-IdNr.): einmal pflegen, gilt für alle Projekte.
- **Projekte** = Auftraggeber inkl. Adresse, Anrede und Standardwerten (Stundensatz, USt., Zahlungsziel).
- **Abrechnungen** innerhalb eines Projekts: Rechnungsnummer (automatisch vorgeschlagen, `JJJJ-NNN`), Datum, Leistungszeitraum, Beträge, Hinweis.
- **Leistungsumfang** im WYSIWYG-Editor (TipTap) als Freitext, Liste und/oder Tabelle. Kann als Projektvorlage gespeichert und wieder geladen werden.
- **Anlagen** (z. B. Arbeitsnachweis als PDF oder Bild) werden über einen zweistufigen Dialog hinzugefügt (Datei per Drag & Drop, dann Bezeichnung). Jede Bild- oder PDF-Seite wird mit Rand und Beschriftung („Anlage 1: Arbeitsnachweis“) auf ein eigenes A4-Blatt gesetzt (bei Querformat quer). Anlagen werden pro Abrechnung in **IndexedDB** gespeichert (nur im Browser) und sind nach dem Neuladen wieder da. Sollte der Browser sie gelöscht haben, zeigt die App einen Hinweis zum erneuten Hochladen.
- **Übersicht mit Kacheln**: Auftragnehmer, Projekt & Auftraggeber und je eine Kachel pro Abrechnung. Eine geöffnete Abrechnung enthält die Bereiche Rechnungsdaten, Leistungen & Beträge und Anlagen – jeweils eine eigene Ansicht mit „Zurück“, „Speichern“ und „Speichern & schließen“.
- **Gruppenweises Speichern**: Auftragnehmer, Projekt und Abrechnung haben jeweils einen eigenen Speichern-Button (orangener Punkt = ungespeichert). `Cmd/Strg + S` speichert alles.
- **Leistungsteil aus Word importieren** („Leistungen & Beträge“ → „Aus Word importieren“): Bestehende Rechnung als `.docx` hochladen, Bereich wählen (Daftar schlägt ihn vor: nach „Leistungen“ bis vor „Nettobetrag/Summe“), übernehmen – ersetzen oder anhängen. Absätze, Formatierungen, Ausrichtung, Listen und Tabellen (inkl. verbundener Zellen) bleiben erhalten. Mit Daftar exportierte Word-Dateien enthalten eine unsichtbare Textmarke und die Abrechnungsdaten als Dokumenteigenschaften (`Daftar.nummer` …) und lassen sich dadurch exakt wieder einlesen – auf Wunsch inkl. Rechnungsnummer, Datum, Beträgen und Hinweis.
- **Live-Vorschau** der befüllten Word-Vorlage.
- **Download als PDF oder Word (.docx)**: Die Word-Datei ist bearbeitbar – der Leistungsumfang wird als echte Word-Absätze, -Listen und -Tabellen eingefügt (Kopfzeilen von Tabellen wiederholen sich auf Folgeseiten). Anlagen kommen als Bilder auf eigene Seiten (bei Querformat in einem Querformat-Abschnitt); PDF-Anlagen werden dafür mit pdf.js in Bilder (ca. 150 dpi) umgewandelt.
- **Backup** als JSON exportieren/importieren (Dialog „Vorlage & Backup“), optional inklusive Anlagen. Dort steht auch, wie viel Speicher die Anlagen belegen.

## Entwicklung

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

## Browsertests

Die Basisfunktionen sind mit [Playwright](https://playwright.dev) abgesichert (`tests/e2e/`). Die Tests bauen die App, starten `vite preview` auf Port 4180 und laufen jeweils in einem frischen, leeren Browserprofil.

| Datei | Prüft |
|---|---|
| `start.spec.js` | Titelseite, Startauswahl, Einführung, Datenspeicherort-Dialog |
| `stammdaten.spec.js` | Auftragnehmer und Projekt anlegen/speichern/löschen, ungespeicherte Änderungen |
| `abrechnung.spec.js` | Abrechnung anlegen, Navigation, Beträge, Editor mit Tabelle, Duplizieren, Löschen |
| `vorschau.spec.js` | A4-Vorschau, optionale Zeilen, Seitenumbruch, Vorschau ein-/ausblenden |
| `export.spec.js` | PDF- und Word-Download (Inhalt, Textmarke, Abrechnungsdaten) |
| `anlagen.spec.js` | Anlagen hinzufügen/entfernen, A4-Einbettung im PDF, Speicherung über Neuladen |
| `import.spec.js` | Word-Import (fremde Datei mit Layout-Tabelle, Daftar-Rückimport) |
| `backup.spec.js` | Backup exportieren/importieren, alle Daten löschen |

Mit installiertem Microsoft Edge oder Google Chrome (kein Browser-Download nötig):

```bash
npm run test:e2e:edge
```

```bash
npm run test:e2e:chrome
```

Mit dem Playwright-eigenen Chromium (einmalig installieren):

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

Bericht des letzten Laufs (mit Screenshots und Traces fehlgeschlagener Tests):

```bash
npm run test:e2e:report
```

## Deployment auf Netlify

Repository mit Netlify verbinden – `netlify.toml` ist bereits konfiguriert (Build: `npm run build`, Publish: `dist`).
Alternativ per Drag & Drop den `dist`-Ordner hochladen. Es werden keine Netlify Functions, Forms oder sonstigen Server-Features genutzt.
Die Content-Security-Policy in `netlify.toml` verhindert Verbindungen zu fremden Servern.

## Eigene Word-Vorlage

Die Vorlage liegt unter **`public/vorlage.docx`**. Einfach durch eine eigene Datei mit gleichem Namen ersetzen und neu deployen.
Die mitgelieferte Basisvorlage wird von `npm run template` (`scripts/create-template.mjs`) erzeugt.

Zum Ausprobieren kann eine Vorlage auch im Dialog „Vorlage & Backup“ für die aktuelle Sitzung geladen werden.

### Platzhalter

Platzhalter werden in doppelten geschweiften Klammern geschrieben, z. B. `{{rechnungsnummer}}`.

| Platzhalter | Inhalt |
|---|---|
| `{{an_name}}`, `{{an_strasse}}`, `{{an_plz}}`, `{{an_ort}}` | Auftragnehmer-Adresse |
| `{{an_telefon}}`, `{{an_email}}` | Auftragnehmer-Kontakt |
| `{{an_steuernummer}}`, `{{an_ustid}}` | Steuernummer, USt-IdNr. |
| `{{#zeige_steuernummer}}…{{/zeige_steuernummer}}`, `{{#zeige_ustid}}…{{/zeige_ustid}}` | nur sichtbar, wenn der jeweilige Wert eingetragen ist |
| `{{an_bank}}`, `{{an_iban}}`, `{{an_bic}}` | Bankverbindung |
| `{{ag_name}}`, `{{ag_zusatz}}`, `{{ag_strasse}}`, `{{ag_plz}}`, `{{ag_ort}}`, `{{ag_land}}` | Auftraggeber-Adresse |
| `{{anrede}}`, `{{projekt}}` | aus dem Projekt |
| `{{#zeige_projekt}}…{{/zeige_projekt}}` | nur sichtbar, wenn im Projekt „Projektname auf der Rechnung anzeigen“ angehakt ist |
| `{{#zeige_leistungszeitraum}}…{{/zeige_leistungszeitraum}}` | nur sichtbar, wenn ein Leistungszeitraum eingetragen ist |
| `{{rechnungsnummer}}`, `{{rechnungsdatum}}`, `{{leistungszeitraum}}` | Rechnungsdaten |
| `{{stunden}}`, `{{stundensatz}}`, `{{netto}}`, `{{ust_satz}}`, `{{ust_betrag}}`, `{{brutto}}` | Beträge (formatiert, z. B. `1.264,38 €`) |
| `{{zahlungsziel}}`, `{{faellig_am}}`, `{{hinweis}}` | Zahlung |
| `{{leistungen}}` | Inhalt des Editors (Text/Tabellen) |

Hinweise:

- **`{{leistungen}}` muss allein in einem eigenen Absatz stehen** – dieser Absatz wird komplett durch den Editor-Inhalt ersetzt.
- Bedingte Abschnitte sind möglich (docxtemplater-Syntax), z. B. `{{#hinweis}}…{{/hinweis}}`.
  Stehen öffnendes und schließendes Tag in **derselben Tabellenzeile**, wird bei nicht erfüllter Bedingung die ganze Zeile entfernt
  (so sind Projekt und Leistungszeitraum in der Basisvorlage umgesetzt).
  Für einzelne Zeilen im Fließtext: öffnendes Tag, Inhalt und schließendes Tag jeweils in einen eigenen Absatz –
  dann verschwinden bei leerem Wert alle drei Absätze (so bei Steuernummer und USt-IdNr.).
- Platzhalter möglichst in einem Zug tippen (nicht nachträglich teilweise formatieren), damit Word sie nicht intern zerstückelt. docxtemplater kommt zwar mit den meisten Fällen klar, eine einheitliche Formatierung pro Platzhalter ist aber am sichersten.
- Kopf- und Fußzeile der Vorlage werden auf jeder PDF-Seite wiederholt.

## Technik & Grenzen

- Befüllen: [docxtemplater](https://docxtemplater.com) · Darstellung: [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) · Seitenaufteilung auf A4: eigene Logik (Vorschau und PDF nutzen dieselben Seiten) · PDF: html2canvas + jsPDF · Anlagen: pdf-lib · Word-Export: eigene HTML→OOXML-Umsetzung, PDF-Anlagen als Bilder via pdf.js · Editor: TipTap.
- Die Rechnungsseiten im PDF sind **gerenderte Bilder** (2-fache Auflösung). Der Text ist daher nicht durchsuchbar/kopierbar. Angehängte PDF-Anlagen bleiben unverändert.
- docx-preview stellt nicht jede Word-Funktion dar (z. B. Textfelder/Formen mit absoluter Position, komplexe Feldfunktionen). Für die Vorlage am besten Tabellen ohne Rahmen für das Layout verwenden.
- Daten im `localStorage` (Stammdaten, Abrechnungen) und in IndexedDB (Anlagen) sind an Browser + Domain gebunden. Beim Wechsel des Browsers/der Netlify-Domain per Backup übertragen. Die App bittet den Browser, die Daten dauerhaft zu behalten (`navigator.storage.persist()`); Safari kann Website-Daten trotzdem nach längerer Nichtnutzung löschen.
