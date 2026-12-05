// Markierung geänderter Stellen in der Vorschau – wie mit einem Textmarker, direkt auf den Zeichen.
// Nach jedem Neuaufbau werden die Blöcke (Absätze, Überschriften, Listenpunkte, Tabellenzeilen)
// mit dem vorherigen Stand verglichen. Innerhalb geänderter Blöcke wird wortweise verglichen:
// nur neue/geänderte Wörter bekommen einen grünen Marker, gelöschte Wörter eine kleine rote Einfügemarke,
// ganz entfernte Blöcke eine rote Linie. Bezugspunkt ist der Stand vor Beginn der Bearbeitung;
// 10 Sekunden nach der letzten Änderung blendet alles aus.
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
    const cellEls = el.tagName === 'TR' ? [...el.children] : null;
    const raw = cellEls ? cellEls.map((c) => c.textContent) : el.textContent;
    const cells = cellEls ? raw.map(norm) : null;
    if (cells && !cells.some(Boolean)) continue; // leere Zeile
    const text = cells ? cells.join(' | ') : norm(raw);
    if (!text) continue;
    out.push({ el, text, tag: el.tagName, raw });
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

/** Längste gemeinsame Teilfolge zweier Listen → Tabelle für die Rückverfolgung. */
function lcsTable(a, b, eq = (x, y) => x === y) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  return dp;
}

/** Blockvergleich → Abschnitte { added: [Index neu…], removed: [Block alt…], next }. */
function diffBlocks(oldB, newB) {
  const a = oldB.map((b) => b.key);
  const b = newB.map((x) => x.key);
  if (a.length * b.length > 4_000_000) return [];
  const dp = lcsTable(a, b);
  const hunks = [];
  let cur = null;
  const flush = (next) => { if (cur) { cur.next = next; hunks.push(cur); cur = null; } };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { flush(j); i++; j++; continue; }
    cur ||= { added: [], removed: [] };
    if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) { cur.added.push(j); j++; }
    else { cur.removed.push(oldB[i]); i++; }
  }
  flush(b.length);
  return hunks;
}

// ---------------------------------------------------------------------------
// Wortweiser Vergleich innerhalb eines Blocks
// ---------------------------------------------------------------------------
const TOKEN_RE = /\s+|[\p{L}\p{N}]+(?:[.,:/-][\p{N}]+)*|[^\s]/gu;
const tokenize = (s) => {
  const out = [];
  for (const m of s.matchAll(TOKEN_RE)) out.push({ t: m[0], at: m.index });
  return out;
};
const isSpace = (t) => /^\s+$/.test(t);

/**
 * Vergleicht den Ausgangstext mit dem aktuellen Text.
 * Liefert markierte Zeichenbereiche [von, bis) im aktuellen Text und Löschstellen { pos, text }.
 */
function diffChars(before, after) {
  const a = tokenize(before);
  const b = tokenize(after);
  if (a.length * b.length > 250_000) return { ranges: after.trim() ? [[0, after.length]] : [], deletions: [] };
  const dp = lcsTable(a, b, (x, y) => x.t === y.t);
  const ranges = [];
  const deletions = [];
  let i = 0;
  let j = 0;
  let pendingDel = '';
  const pushRange = (s, e) => {
    const last = ranges.at(-1);
    // Bereiche, zwischen denen nur Leerraum liegt, zu einem durchgehenden Marker verbinden
    if (last && !after.slice(last[1], s).trim()) last[1] = e;
    else ranges.push([s, e]);
  };
  const flushDel = () => {
    if (pendingDel.trim()) deletions.push({ pos: j < b.length ? b[j].at : after.length, text: pendingDel.trim() });
    pendingDel = '';
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].t === b[j].t) { flushDel(); i++; j++; continue; }
    if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) {
      if (!isSpace(b[j].t)) pushRange(b[j].at, b[j].at + b[j].t.length);
      j++;
    } else {
      pendingDel += a[i].t;
      i++;
    }
  }
  flushDel();
  // Löschstellen innerhalb eines markierten Bereichs sind schon durch den Marker sichtbar
  const covered = (p) => ranges.some(([s, e]) => p > s && p < e);
  return { ranges, deletions: deletions.filter((d) => !covered(d.pos)) };
}

/** Zeichenbereiche eines Elements mit <mark> umschließen und Löschmarken einfügen. */
function decorate(root, { ranges, deletions }, delay) {
  if (!ranges.length && !deletions.length) return false;
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode()) {
    const n = walker.currentNode;
    nodes.push({ n, start: offset, end: offset + n.nodeValue.length });
    offset += n.nodeValue.length;
  }
  const at = (pos) => nodes.find((x) => pos >= x.start && pos <= x.end && x.n.nodeValue.length);
  // von hinten nach vorne, damit frühere Offsets gültig bleiben
  const ops = [
    ...ranges.map(([s, e]) => ({ kind: 'mark', s, e })),
    ...deletions.map((d) => ({ kind: 'del', s: d.pos, e: d.pos, text: d.text })),
  ].sort((x, y) => y.s - x.s || (x.kind === 'del' ? -1 : 1));
  let done = false;
  for (const op of ops) {
    if (op.kind === 'del') {
      const hit = at(op.s);
      if (!hit) continue;
      const caret = document.createElement('span');
      caret.className = 'rt-del-caret';
      caret.title = `Entfernt: ${op.text}`;
      caret.style.setProperty('--mark-delay', `${delay}ms`);
      const rest = hit.n.splitText(op.s - hit.start);
      rest.parentNode.insertBefore(caret, rest);
      done = true;
      continue;
    }
    // Bereich kann über mehrere Textknoten gehen (z. B. Formatierungswechsel)
    for (const x of nodes.slice().reverse()) {
      const s = Math.max(op.s, x.start);
      const e = Math.min(op.e, x.end);
      if (s >= e) continue;
      let node = x.n;
      if (e < x.end) node.splitText(e - x.start);
      if (s > x.start) node = node.splitText(s - x.start);
      if (!node.nodeValue.trim()) continue;
      const mark = document.createElement('mark');
      mark.className = 'rt-mark-chars';
      mark.style.setProperty('--mark-delay', `${delay}ms`);
      node.parentNode.insertBefore(mark, node);
      mark.append(node);
      done = true;
    }
  }
  return done;
}

/** y-Position eines Elements innerhalb seines Seitenfließtexts (unabhängig vom Vorschau-Zoom). */
function offsetWithin(el, flow) {
  let y = 0;
  let n = el;
  while (n && n !== flow) { y += n.offsetTop; n = n.offsetParent; }
  return n === flow ? y : null;
}

export function createPreviewMarker() {
  // blocks: Schlüssel → { baseline: Ausgangstext (bzw. Zellen), start: letzte Änderung }
  let state = null;

  return {
    reset() { state = null; },

    /**
     * Vergleicht die bisher gezeigten mit den neuen Seiten und markiert Änderungen in den neuen Seiten.
     * Gibt eine Funktion zurück, die nach dem Einhängen ins DOM die „entfernt“-Linien zeichnet.
     */
    apply(oldPages, newPages, scope) {
      const now = performance.now();
      const newPerPage = newPages.map(pageBlocks);
      const newB = withKeys(newPerPage[0] || []);
      if (!state || state.scope !== scope || !oldPages.length) {
        state = { scope, blocks: new Map(), removed: [] };
        return () => {};
      }
      const alive = (info) => info && now - info.start < MARK_LIFETIME_MS;
      const oldB = withKeys(pageBlocks(oldPages[0]));
      const hunks = diffBlocks(oldB, newB);

      // „Entfernt“ nur, wenn es von einer Blockart wirklich weniger gibt als vorher
      const net = {};
      for (const h of hunks) {
        h.removed.forEach((r) => { net[r.tag] = (net[r.tag] || 0) + 1; });
        h.added.forEach((idx) => { net[newB[idx].tag] = (net[newB[idx].tag] || 0) - 1; });
      }
      for (const h of hunks) {
        // geänderte Blöcke paarweise zuordnen (gleiche Art, in Reihenfolge) – Ausgangstext übernehmen
        const pool = h.removed.slice();
        for (const idx of h.added) {
          const nb = newB[idx];
          const pi = pool.findIndex((r) => r.tag === nb.tag);
          const old = pi >= 0 ? pool.splice(pi, 1)[0] : null;
          const prev = old ? state.blocks.get(old.key) : null;
          const baseline = alive(prev) ? prev.baseline : (old ? old.raw : (nb.tag === 'TR' ? [] : ''));
          state.blocks.set(nb.key, { baseline, start: now });
        }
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
      for (const [k, info] of state.blocks) if (!alive(info)) state.blocks.delete(k);
      state.removed = state.removed.filter((r) => now - r.start < MARK_LIFETIME_MS);

      // Grüne Marker auf den geänderten Zeichen – in allen Seiten (jede enthält den kompletten Fließtext)
      newB.forEach((b, idx) => {
        const info = state.blocks.get(b.key);
        if (!info) return;
        const delay = Math.round(info.start - now);
        if (b.tag === 'TR') {
          const diffs = b.raw.map((cell, ci) => diffChars(info.baseline[ci] || '', cell));
          for (const blocks of newPerPage) {
            const row = blocks[idx]?.el;
            if (!row) continue;
            let any = false;
            [...row.children].forEach((cellEl, ci) => { if (diffs[ci] && decorate(cellEl, diffs[ci], delay)) any = true; });
            if (any) row.classList.add('rt-changed');
          }
        } else {
          const d = diffChars(info.baseline, b.raw);
          for (const blocks of newPerPage) {
            const el = blocks[idx]?.el;
            if (el && decorate(el, d, delay)) el.classList.add('rt-changed');
          }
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
