// Markierung geänderter Stellen in der Vorschau – wie mit einem Textmarker.
// Nach jedem Neuaufbau der Vorschau werden alte und neue Blöcke (Absätze, Überschriften,
// Listenpunkte, Tabellenzeilen) verglichen: Neues/Geändertes wird grün hinterlegt,
// an Stellen mit entfernten Blöcken erscheint eine rote Linie. Nach 10 Sekunden blendet alles aus.
// Nur in der Vorschau – PDF und Word werden separat erzeugt und enthalten keine Markierungen.

export const MARK_LIFETIME_MS = 10_000;

const norm = (s) => s.replace(/\s+/g, ' ').trim();

/** Vergleichbare Blöcke eines Seitenbereichs in Dokumentreihenfolge. */
function blocksOf(root) {
  const out = [];
  if (!root) return out;
  for (const el of root.querySelectorAll('p, li, tr, h1, h2, h3, h4, h5, h6')) {
    if (el.closest('.rt-spacer') || el.classList.contains('rt-spacer')) continue;
    if (el.closest('.rt-scope')) {
      // Leistungsteil: ganze Tabellenzeilen und Listenpunkte, keine Absätze darin
      if (el.tagName !== 'TR' && el.parentElement.closest('tr, li')) continue;
      if (el.tagName === 'LI' && el.parentElement.closest('li')) continue;
    } else if (el.tagName === 'TR' || el.tagName === 'LI') {
      continue; // Vorlage: einzelne Absätze (auch in Layout-Tabellen)
    }
    const cells = el.tagName === 'TR' ? [...el.children].map((c) => norm(c.textContent)) : null;
    if (cells && !cells.some(Boolean)) continue; // leere Zeile
    const text = cells ? cells.join(' | ') : norm(el.textContent);
    if (!text) continue;
    out.push({ el, text, tag: el.tagName });
  }
  return out;
}

/** Fließtext + Kopf-/Fußzeile einer A4-Seite (auf allen Seiten gleich aufgebaut). */
function pageBlocks(page) {
  const flow = page.querySelector(':scope > .rt-page-body > section');
  const wraps = [...page.querySelectorAll(':scope > section')];
  return [flow, ...wraps].flatMap(blocksOf);
}

/** Schlüssel mit Vorkommenszähler, damit gleiche Texte unterscheidbar bleiben. */
function withKeys(blocks) {
  const seen = new Map();
  return blocks.map((b) => {
    const base = `${b.tag}:${b.text}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { ...b, key: `${base}#${n}` };
  });
}

/** Längste gemeinsame Teilfolge → Liste von Abschnitten { added: [i…], removed: [j…], next: i }. */
function diff(oldB, newB) {
  const a = oldB.map((b) => b.key);
  const b = newB.map((x) => x.key);
  const n = a.length;
  const m = b.length;
  if (n * m > 4_000_000) return [];
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const hunks = [];
  let cur = null;
  const flush = (next) => { if (cur) { cur.next = next; hunks.push(cur); cur = null; } };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { flush(j); i++; j++; continue; }
    cur ||= { added: [], removed: [] };
    if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { cur.added.push(j); j++; }
    else { cur.removed.push({ text: oldB[i].text, tag: oldB[i].tag }); i++; }
  }
  flush(m);
  return hunks;
}

/** y-Position eines Elements innerhalb seines Seitenfließtexts (unabhängig vom Vorschau-Zoom). */
function offsetWithin(el, flow) {
  let y = 0;
  let n = el;
  while (n && n !== flow) { y += n.offsetTop; n = n.offsetParent; }
  return n === flow ? y : null;
}

export function createPreviewMarker() {
  let state = null; // { scope, changed: Map(key → Start), removed: [{ anchor, after, text, start }] }

  return {
    reset() { state = null; },

    /**
     * Vergleicht die bisher gezeigten mit den neuen Seiten und setzt Markierungen in den neuen Seiten.
     * Gibt eine Funktion zurück, die nach dem Einhängen ins DOM die „entfernt“-Linien zeichnet.
     */
    apply(oldPages, newPages, scope) {
      const now = performance.now();
      const newPerPage = newPages.map(pageBlocks);
      const newB = withKeys(newPerPage[0] || []);
      if (!state || state.scope !== scope || !oldPages.length) {
        state = { scope, changed: new Map(), removed: [] };
        return () => {};
      }
      const oldB = withKeys(pageBlocks(oldPages[0]));
      const hunks = diff(oldB, newB);
      // „Entfernt“ nur, wenn es von einer Blockart wirklich weniger gibt als vorher –
      // eine ausgefüllte oder umformulierte Zeile ist eine Änderung, keine Entfernung.
      const net = {};
      for (const h of hunks) {
        h.removed.forEach((r) => { net[r.tag] = (net[r.tag] || 0) + 1; });
        h.added.forEach((idx) => { net[newB[idx].tag] = (net[newB[idx].tag] || 0) - 1; });
      }
      for (const h of hunks) {
        h.added.forEach((idx) => state.changed.set(newB[idx].key, now));
        if (h.added.length || !h.removed.length) continue;
        const real = h.removed.filter((r) => {
          if ((net[r.tag] || 0) <= 0) return false;
          net[r.tag] -= 1;
          return true;
        });
        if (!real.length) continue;
        const after = h.next >= newB.length;
        const anchor = after ? newB[newB.length - 1]?.key : newB[h.next]?.key;
        if (anchor) state.removed.push({ anchor, after, text: real.map((r) => r.text).join(' · '), start: now });
      }
      for (const [k, t] of state.changed) if (now - t > MARK_LIFETIME_MS) state.changed.delete(k);
      state.removed = state.removed.filter((r) => now - r.start < MARK_LIFETIME_MS);

      // Grün: in allen Seiten (jede Seite enthält den kompletten Fließtext, sichtbar ist ein Ausschnitt)
      newB.forEach((b, idx) => {
        const start = state.changed.get(b.key);
        if (start == null) return;
        for (const blocks of newPerPage) {
          const el = blocks[idx]?.el;
          if (!el) continue;
          el.classList.add('rt-changed');
          el.style.setProperty('--mark-delay', `${Math.round(start - now)}ms`);
        }
      });

      const removed = state.removed.slice();
      return () => {
        for (const r of removed) {
          const idx = newB.findIndex((b) => b.key === r.anchor);
          if (idx < 0) continue;
          for (const blocks of newPerPage) {
            const el = blocks[idx]?.el;
            const flow = el?.closest('.rt-page-body > section');
            if (!flow) continue;
            const y = offsetWithin(el, flow);
            if (y == null) continue;
            const cs = getComputedStyle(flow);
            const mark = document.createElement('div');
            mark.className = 'rt-removed-mark';
            mark.title = `Entfernt: ${r.text}`;
            mark.style.top = `${y + (r.after ? el.offsetHeight : 0)}px`;
            mark.style.left = cs.paddingLeft;
            mark.style.right = cs.paddingRight;
            mark.style.setProperty('--mark-delay', `${Math.round(r.start - performance.now())}ms`);
            flow.append(mark);
          }
        }
      };
    },
  };
}
