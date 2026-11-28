// WYSIWYG-Editor (TipTap) mit Tabellenfunktion für den Leistungsumfang.
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';

const BUTTONS = [
  { id: 'bold', label: '<b>B</b>', title: 'Fett', run: (c) => c.toggleBold(), active: (e) => e.isActive('bold') },
  { id: 'italic', label: '<i>I</i>', title: 'Kursiv', run: (c) => c.toggleItalic(), active: (e) => e.isActive('italic') },
  { id: 'underline', label: '<u>U</u>', title: 'Unterstrichen', run: (c) => c.toggleUnderline(), active: (e) => e.isActive('underline') },
  { sep: true },
  { id: 'bullet', label: '• Liste', title: 'Aufzählung', run: (c) => c.toggleBulletList(), active: (e) => e.isActive('bulletList') },
  { id: 'ordered', label: '1. Liste', title: 'Nummerierung', run: (c) => c.toggleOrderedList(), active: (e) => e.isActive('orderedList') },
  { sep: true },
  { id: 'left', label: '⇤', title: 'Linksbündig', run: (c) => c.setTextAlign('left'), active: (e) => e.isActive({ textAlign: 'left' }) },
  { id: 'center', label: '↔', title: 'Zentriert', run: (c) => c.setTextAlign('center'), active: (e) => e.isActive({ textAlign: 'center' }) },
  { id: 'right', label: '⇥', title: 'Rechtsbündig (z. B. für Beträge)', run: (c) => c.setTextAlign('right'), active: (e) => e.isActive({ textAlign: 'right' }) },
  { sep: true },
  { id: 'table', label: '▦ Tabelle', title: 'Tabelle einfügen (mit Kopfzeile)', run: (c) => c.insertTable({ rows: 3, cols: 4, withHeaderRow: true }) },
  { id: 'rowAfter', label: '+ Zeile', title: 'Zeile darunter einfügen', run: (c) => c.addRowAfter(), table: true },
  { id: 'colAfter', label: '+ Spalte', title: 'Spalte rechts einfügen', run: (c) => c.addColumnAfter(), table: true },
  { id: 'delRow', label: '− Zeile', title: 'Zeile löschen', run: (c) => c.deleteRow(), table: true },
  { id: 'delCol', label: '− Spalte', title: 'Spalte löschen', run: (c) => c.deleteColumn(), table: true },
  { id: 'header', label: 'Kopfzeile', title: 'Kopfzeile ein/aus', run: (c) => c.toggleHeaderRow(), table: true },
  { id: 'merge', label: 'Verbinden', title: 'Zellen verbinden/teilen', run: (c) => c.mergeOrSplit(), table: true },
  { id: 'delTable', label: '✕ Tabelle', title: 'Tabelle löschen', run: (c) => c.deleteTable(), table: true },
  { sep: true },
  { id: 'undo', label: '↶', title: 'Rückgängig', run: (c) => c.undo() },
  { id: 'redo', label: '↷', title: 'Wiederholen', run: (c) => c.redo() },
];

export function createEditor({ element, toolbar, onChange }) {
  const editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({ link: false, code: false, codeBlock: false, heading: { levels: [3, 4] } }),
      TableKit.configure({ table: { resizable: false } }),
      TextAlign.configure({ types: ['paragraph', 'heading'] }),
    ],
    content: '',
  });

  const btnEls = [];
  for (const b of BUTTONS) {
    if (b.sep) {
      const s = document.createElement('span');
      s.className = 'sep';
      toolbar.append(s);
      continue;
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.innerHTML = b.label;
    el.title = b.title;
    el.addEventListener('mousedown', (ev) => ev.preventDefault());
    el.addEventListener('click', () => {
      b.run(editor.chain().focus()).run();
      refresh();
    });
    toolbar.append(el);
    btnEls.push([b, el]);
  }

  function refresh() {
    const inTable = editor.isActive('table');
    for (const [b, el] of btnEls) {
      el.classList.toggle('active', !!(b.active && b.active(editor)));
      if (b.table) el.disabled = !inTable;
    }
  }

  let silent = false;
  editor.on('update', () => {
    refresh();
    if (!silent) onChange?.(editor.getHTML());
  });
  editor.on('selectionUpdate', refresh);
  refresh();

  return {
    getHTML: () => {
      const html = editor.getHTML();
      return html === '<p></p>' ? '' : html;
    },
    setHTML(html) {
      silent = true;
      editor.commands.setContent(html || '', { emitUpdate: true });
      silent = false;
      refresh();
    },
    editor,
  };
}
