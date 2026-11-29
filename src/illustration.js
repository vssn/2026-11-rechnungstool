// Illustration für die Titelseite im Zeichenstil: Tusche-Konturen mit leichtem Zittern,
// lose Aquarell-Flächen, Bleistift-Schraffuren und Papierstruktur. Reines SVG.
const INK = '#4b4060';

const attrs = (a) => Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ');
const el = (tag, a) => `<${tag} ${attrs(a)}/>`;

/**
 * Ein Bildteil aus Formen: zuerst die Aquarell-Flächen (leicht versetzt, ausgefranst),
 * darüber die Tusche-Konturen (zittrig). s = { t, a, fill?, ink?, w?, stroke? }
 */
function unit(shapes, cls = '') {
  const fills = shapes
    .filter((s) => s.fill)
    .map((s) => el(s.t, { ...s.a, fill: s.fill, stroke: 'none' }))
    .join('');
  const inks = shapes
    .filter((s) => s.ink !== false)
    .map((s) => el(s.t, {
      ...s.a,
      fill: s.inkFill || 'none',
      stroke: s.stroke || INK,
      'stroke-width': s.w || 2.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      ...(s.op ? { opacity: s.op } : {}),
    }))
    .join('');
  return `<g class="${cls}"><g filter="url(#hd-wash)" transform="translate(1.5 1.5)">${fills}</g><g filter="url(#hd-ink)">${inks}</g></g>`;
}

/** Bleistift-Schraffur: parallele, leicht schräge Striche in einem Rechteck. */
function hatch(x, y, w, h, gap = 6, slant = 6) {
  let d = '';
  for (let i = 0; i <= w; i += gap) d += `M${x + i} ${y + h} l${slant} ${-h} `;
  return { t: 'path', a: { d }, w: 1.2, op: 0.45 };
}

const cloud = (x, y, s, cls) => `<g transform="translate(${x} ${y}) scale(${s})">${unit([{
  t: 'path',
  a: { d: 'M-46 20 C-58 18 -56 0 -40 2 C-40 -14 -20 -18 -12 -8 C-6 -28 22 -28 24 -8 C36 -14 50 -4 44 8 C56 10 54 24 40 22 Z' },
  fill: '#ffffff',
  w: 2.2,
}, {
  t: 'path', a: { d: 'M-30 14 C-24 18 -14 18 -8 14' }, w: 1.4, op: 0.5,
}], `cloud ${cls}`)}</g>`;

const sparkle = (x, y, s, color) => `<g transform="translate(${x} ${y}) scale(${s})">${unit([{
  t: 'path',
  a: { d: 'M0 -10 C1.5 -3 3 -1.5 10 0 C3 1.5 1.5 3 0 10 C-1.5 3 -3 1.5 -10 0 C-3 -1.5 -1.5 -3 0 -10Z' },
  fill: color,
  w: 1.6,
}], 'sparkle')}</g>`;

export const heroIllustration = `
<svg class="hero-svg" viewBox="0 0 520 420" role="img" aria-labelledby="hero-title" xmlns="http://www.w3.org/2000/svg">
  <title id="hero-title">Gezeichnetes Bild: Eine fröhliche Person und ein lächelnder Computer schauen einer Rechnung mit Flügeln nach, die in die Wolken fliegt.</title>
  <defs>
    <!-- zittrige Tuschelinie -->
    <filter id="hd-ink" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <!-- ausgefranste Aquarellfläche mit etwas Körnung -->
    <filter id="hd-wash" x="-15%" y="-15%" width="130%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="3" seed="3" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="11" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.25" result="ga"/>
      <feComposite in="d" in2="ga" operator="in" result="grainy"/>
      <feGaussianBlur in="grainy" stdDeviation="0.5" result="soft"/>
      <feComponentTransfer in="soft"><feFuncA type="linear" slope="0.92"/></feComponentTransfer>
    </filter>
    <!-- großflächige Farbwolken für den Himmel -->
    <filter id="hd-sky" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="5" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="40" xChannelSelector="R" yChannelSelector="G"/>
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <!-- Papierkörnung -->
    <filter id="hd-paper" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="2" stitchTiles="stitch" result="p"/>
      <feColorMatrix in="p" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 -0.7 0.42"/>
    </filter>
    <clipPath id="hd-sheet"><rect x="6" y="6" width="508" height="408" rx="22"/></clipPath>
  </defs>

  <!-- Papier -->
  <g clip-path="url(#hd-sheet)">
    <rect x="0" y="0" width="520" height="420" fill="#fbf6ec"/>
    <g filter="url(#hd-sky)" opacity=".75">
      <ellipse cx="150" cy="90" rx="190" ry="90" fill="#d9e9fb"/>
      <ellipse cx="400" cy="130" rx="150" ry="80" fill="#f1e4fb"/>
      <ellipse cx="300" cy="250" rx="220" ry="60" fill="#fde6ee" opacity=".7"/>
    </g>
    <rect x="0" y="0" width="520" height="420" filter="url(#hd-paper)"/>
  </g>
  <rect x="6" y="6" width="508" height="408" rx="22" fill="none" stroke="${INK}" stroke-width="1.6" opacity=".35" filter="url(#hd-ink)"/>

  <!-- Sonne -->
  ${unit([
    { t: 'circle', a: { cx: 455, cy: 72, r: 26 }, fill: '#ffe7a3' },
    { t: 'path', a: { d: 'M455 32 v-10 M455 112 v10 M415 72 h-10 M495 72 h10 M427 44 l-7 -7 M483 100 l7 7 M483 44 l7 -7 M427 100 l-7 7' }, w: 2 },
  ])}

  ${cloud(110, 72, 1.05, 'c1')}
  ${cloud(400, 142, 0.8, 'c2')}
  ${cloud(268, 44, 0.62, 'c3')}

  <!-- Flugspur -->
  ${unit([{ t: 'path', a: { d: 'M232 194 C 250 160, 290 172, 300 142', 'stroke-dasharray': '3 10' }, w: 2.4, op: 0.7 }])}

  <!-- Rechnung mit Flügeln -->
  <g class="flying-invoice"><g transform="translate(318 104) rotate(-10)">
    ${unit([
      { t: 'path', a: { class: 'wing wing-l', d: 'M-30 -6 C -62 -34, -88 -18, -84 -2 C -96 2, -88 18, -72 14 C -74 26, -52 28, -30 12 Z' }, fill: '#ffd3e0' },
      { t: 'path', a: { class: 'wing wing-l', d: 'M-36 0 C -54 -10, -66 -6, -72 0 M-36 6 C -50 6, -60 12, -64 17' }, w: 1.6, op: 0.8 },
      { t: 'path', a: { class: 'wing wing-r', d: 'M30 -6 C 62 -34, 88 -18, 84 -2 C 96 2, 88 18, 72 14 C 74 26, 52 28, 30 12 Z' }, fill: '#ffd3e0' },
      { t: 'path', a: { class: 'wing wing-r', d: 'M36 0 C 54 -10, 66 -6, 72 0 M36 6 C 50 6, 60 12, 64 17' }, w: 1.6, op: 0.8 },
      { t: 'path', a: { d: 'M-28 -40 L18 -40 L30 -28 L30 37 L-28 38 Z' }, fill: '#fffdf6' },
      { t: 'path', a: { d: 'M18 -40 L18 -28 L30 -28' }, fill: '#ece6fb', w: 2 },
      { t: 'path', a: { d: 'M-19 -28 h22' }, stroke: '#9d8ae0', w: 4 },
      { t: 'path', a: { d: 'M-19 -15 h36 M-19 -7 h30 M-19 1 h36 M-19 9 h20' }, w: 1.6, op: 0.6 },
      { t: 'circle', a: { cx: 12, cy: 24, r: 9 }, fill: '#bfe8d3', w: 1.8 },
      { t: 'path', a: { d: 'M16 19.5 C12 17 8 19 8 24 C8 29 12 31 16 28.5 M6 22.5 h7 M6 25.5 h7' }, stroke: '#3f7d62', w: 1.6 },
    ])}
  </g></g>
  <!-- Bewegungsstriche -->
  ${unit([{ t: 'path', a: { d: 'M262 150 q-8 6 -16 6 M270 162 q-10 6 -20 5 M282 170 q-8 5 -16 5' }, w: 1.6, op: 0.55 }])}
  ${sparkle(250, 118, 1.1, '#f7cf73')}
  ${sparkle(392, 80, 0.8, '#f4a9c0')}
  ${sparkle(360, 172, 0.6, '#a9c8f4')}

  <!-- Boden -->
  ${unit([
    { t: 'path', a: { d: 'M40 392 C 120 376, 400 374, 482 390 C 420 404, 110 406, 40 392 Z' }, fill: '#dcf1e2', w: 1.8, op: 0.7 },
    { t: 'path', a: { d: 'M70 388 q4 -8 8 0 M90 392 q3 -6 6 0 M452 389 q4 -8 8 0 M432 393 q3 -6 6 0' }, stroke: '#6aa58a', w: 1.6 },
  ])}

  <!-- Schreibtisch -->
  ${unit([
    hatch(132, 368, 178, 18, 9, 9),
    { t: 'path', a: { d: 'M112 312 h10 v76 h-10 Z' }, fill: '#efc591' },
    { t: 'path', a: { d: 'M320 312 h10 v76 h-10 Z' }, fill: '#efc591' },
    { t: 'path', a: { d: 'M95 300 C 160 298, 280 298, 347 300 L 346 312 C 280 313, 160 313, 96 312 Z' }, fill: '#f6d4a8' },
  ])}

  <!-- Computer -->
  ${unit([
    { t: 'path', a: { d: 'M206 284 h28 l6 16 h-40 Z' }, fill: '#b9a8ec' },
    { t: 'rect', a: { x: 140, y: 190, width: 160, height: 96, rx: 14 }, fill: '#cdbdf3' },
    hatch(284, 196, 10, 84, 5, 4),
    { t: 'rect', a: { x: 152, y: 202, width: 136, height: 72, rx: 8 }, fill: '#f4fbff', w: 1.8 },
    { t: 'path', a: { d: 'M196 230 q7 -10 14 0 M230 230 q7 -10 14 0' }, w: 3.2 },
    { t: 'circle', a: { cx: 190, cy: 244, r: 6 }, fill: '#ffc3d4', ink: false },
    { t: 'circle', a: { cx: 250, cy: 244, r: 6 }, fill: '#ffc3d4', ink: false },
    { t: 'path', a: { d: 'M206 244 q14 17 28 0 Z' }, fill: '#ff9fb8', w: 2.6 },
    { t: 'path', a: { d: 'M150 296 h62' }, w: 2 },
  ])}

  <!-- Person -->
  ${unit([
    { t: 'path', a: { d: 'M378 330 h16 v54 h-16 Z' }, fill: '#9fb6e6' },
    { t: 'path', a: { d: 'M404 330 h16 v54 h-16 Z' }, fill: '#9fb6e6' },
    { t: 'ellipse', a: { cx: 385, cy: 388, rx: 13, ry: 6 }, fill: '#7d8fb8' },
    { t: 'ellipse', a: { cx: 413, cy: 388, rx: 13, ry: 6 }, fill: '#7d8fb8' },
    { t: 'path', a: { d: 'M378 268 C 360 250, 350 230, 346 208' }, w: 16 },
    { t: 'path', a: { d: 'M378 268 C 360 250, 350 230, 346 208' }, stroke: '#f8d5bb', w: 11 },
    { t: 'path', a: { d: 'M420 268 C 438 250, 448 230, 452 208' }, w: 16 },
    { t: 'path', a: { d: 'M420 268 C 438 250, 448 230, 452 208' }, stroke: '#f8d5bb', w: 11 },
    { t: 'circle', a: { cx: 346, cy: 204, r: 8 }, fill: '#f8d5bb', inkFill: '#f8d5bb', w: 2.2 },
    { t: 'circle', a: { cx: 452, cy: 204, r: 8 }, fill: '#f8d5bb', inkFill: '#f8d5bb', w: 2.2 },
    { t: 'path', a: { d: 'M370 268 C 370 252, 382 246, 399 246 C 416 246, 428 252, 428 268 L 426 340 L 372 340 Z' }, fill: '#aee3c9' },
    hatch(408, 262, 16, 74, 5, 3),
    { t: 'path', a: { d: 'M386 248 L399 262 L412 248' }, w: 2 },
    { t: 'path', a: { d: 'M392 230 h14 v18 h-14 Z' }, fill: '#f8d5bb', ink: false },
    { t: 'circle', a: { cx: 399, cy: 212, r: 27 }, fill: '#fadcc4' },
    { t: 'path', a: { d: 'M372 210 C 368 182, 394 174, 410 182 C 426 186, 430 200, 427 210 C 420 196, 404 192, 392 196 C 384 198, 376 204, 372 210 Z' }, fill: '#9a7563' },
    { t: 'path', a: { d: 'M386 210 q5 -7 10 0 M404 210 q5 -7 10 0' }, w: 2.8 },
    { t: 'circle', a: { cx: 383, cy: 221, r: 4.5 }, fill: '#ffbccb', ink: false },
    { t: 'circle', a: { cx: 417, cy: 221, r: 4.5 }, fill: '#ffbccb', ink: false },
    { t: 'path', a: { d: 'M391 222 q9 12 18 0 Z' }, fill: '#ff9fb8', w: 2.4 },
  ], 'person')}
</svg>`;

// Kleine schematische Bilder für die Einführung
export const introStep1 = `
<svg viewBox="0 0 320 170" class="intro-svg" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <rect width="320" height="170" rx="14" fill="#f5f2fd"/>
  <rect x="14" y="14" width="96" height="142" rx="10" fill="#ece8fb"/>
  <text x="24" y="34" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="#7a72a8">PROJEKTE</text>
  <rect x="78" y="24" width="26" height="14" rx="4" fill="#5b5bd6"/>
  <text x="91" y="34" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7.5" fill="#fff">+ Neu</text>
  <circle cx="91" cy="31" r="15" fill="none" stroke="#5b5bd6" stroke-width="2" opacity=".35"/>
  <rect x="22" y="48" width="80" height="26" rx="6" fill="#ddd5f7"/>
  <rect x="28" y="54" width="48" height="5" rx="2.5" fill="#7a72a8"/>
  <rect x="28" y="63" width="34" height="4" rx="2" fill="#b3abd6"/>
  <rect x="124" y="14" width="182" height="142" rx="10" fill="#ffffff" stroke="#e1dbf6"/>
  <rect x="124" y="14" width="182" height="26" rx="10" fill="#ece8fb"/>
  <text x="136" y="31" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#5e5486">Projekt &amp; Auftraggeber</text>
  <rect x="136" y="52" width="158" height="14" rx="4" fill="#f4f2fb" stroke="#e1dbf6"/>
  <rect x="136" y="74" width="158" height="14" rx="4" fill="#f4f2fb" stroke="#e1dbf6"/>
  <rect x="136" y="96" width="74" height="14" rx="4" fill="#f4f2fb" stroke="#e1dbf6"/>
  <rect x="220" y="96" width="74" height="14" rx="4" fill="#f4f2fb" stroke="#e1dbf6"/>
  <rect x="226" y="126" width="68" height="18" rx="5" fill="#5b5bd6"/>
  <text x="260" y="138" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" fill="#fff">Speichern</text>
</svg>`;

export const introStep2 = `
<svg viewBox="0 0 320 170" class="intro-svg" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <rect width="320" height="170" rx="14" fill="#eef8f2"/>
  <rect x="14" y="14" width="96" height="142" rx="10" fill="#ece8fb"/>
  <rect x="22" y="22" width="80" height="22" rx="6" fill="#ddd5f7"/>
  <text x="24" y="64" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="#7a72a8">ABRECHNUNG</text>
  <rect x="78" y="74" width="26" height="14" rx="4" fill="#5b5bd6"/>
  <text x="91" y="84" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7.5" fill="#fff">+ Neu</text>
  <circle cx="91" cy="81" r="15" fill="none" stroke="#5b5bd6" stroke-width="2" opacity=".35"/>
  <rect x="124" y="14" width="110" height="142" rx="10" fill="#ffffff" stroke="#cdeadb"/>
  <rect x="124" y="14" width="110" height="26" rx="10" fill="#dff3e9"/>
  <text x="134" y="31" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#3f7d62">Abrechnung</text>
  <rect x="134" y="50" width="90" height="40" rx="4" fill="#ffffff" stroke="#cdeadb"/>
  <path d="M134 63 h90 M134 76 h90 M164 50 v40" stroke="#cdeadb"/>
  <rect x="134" y="98" width="42" height="12" rx="3" fill="#f2faf6" stroke="#cdeadb"/>
  <rect x="182" y="98" width="42" height="12" rx="3" fill="#f2faf6" stroke="#cdeadb"/>
  <rect x="134" y="118" width="90" height="16" rx="4" fill="#fff" stroke="#bfe0cf" stroke-dasharray="3 3"/>
  <text x="179" y="129" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8" fill="#6aa58a">Arbeitsnachweis</text>
  <path d="M240 85 h14" stroke="#b9a8ec" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 5"/>
  <g transform="translate(258 44)">
    <rect width="48" height="64" rx="5" fill="#fffdf7" stroke="#e7d9c4" stroke-width="1.5"/>
    <rect x="8" y="9" width="20" height="4" rx="2" fill="#b9a8ec"/>
    <rect x="8" y="20" width="32" height="3" rx="1.5" fill="#dfe3ef"/>
    <rect x="8" y="27" width="26" height="3" rx="1.5" fill="#dfe3ef"/>
    <rect x="8" y="34" width="32" height="3" rx="1.5" fill="#dfe3ef"/>
    <rect x="10" y="46" width="28" height="11" rx="3" fill="#f7b6c8"/>
    <text x="24" y="54" text-anchor="middle" font-family="system-ui, sans-serif" font-size="7" font-weight="700" fill="#fff">PDF</text>
  </g>
  <path d="M282 118 v18 m-6 -6 l6 6 l6 -6" fill="none" stroke="#5b5bd6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
