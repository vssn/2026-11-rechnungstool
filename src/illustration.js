// Illustration für die Titelseite im Zeichenstil: Tusche-Konturen mit leichtem Zittern,
// lose Aquarell-Flächen, Bleistift-Schraffuren und Papierstruktur. Reines SVG.
const INK = '#4b4060';

const attrs = (a) => Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ');
const el = (tag, a) => `<${tag} ${attrs(a)}/>`;

/**
 * Ein Bildteil aus Formen: zuerst die Aquarell-Flächen (leicht versetzt, ausgefranst),
 * darüber die Tusche-Konturen (zittrig). s = { t, a, fill?, ink?, w?, stroke? }
 */
function unit(shapes, cls = '', f = 'hd') {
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
  return `<g class="${cls}"><g filter="url(#${f}-wash)" transform="translate(1.5 1.5)">${fills}</g><g filter="url(#${f}-ink)">${inks}</g></g>`;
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

const sparkle = (x, y, s, color, f = 'hd') => `<g transform="translate(${x} ${y}) scale(${s})">${unit([{
  t: 'path',
  a: { d: 'M0 -10 C1.5 -3 3 -1.5 10 0 C3 1.5 1.5 3 0 10 C-1.5 3 -3 1.5 -10 0 C-3 -1.5 -1.5 -3 0 -10Z' },
  fill: color,
  w: 1.6,
}], 'sparkle', f)}</g>`;

export const heroIllustration = `
<svg class="hero-svg" viewBox="0 0 520 420" role="img" aria-labelledby="hero-title" xmlns="http://www.w3.org/2000/svg">
  <title id="hero-title">Gezeichnetes Bild: Eine weise Frau und ein weiser Mann stehen an beiden Seiten eines Tisches, über den eine Rechnung mit Flügeln fliegt.</title>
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
    { t: 'circle', a: { cx: 462, cy: 60, r: 22 }, fill: '#ffe7a3' },
    { t: 'path', a: { d: 'M462 26 v-8 M462 94 v8 M428 60 h-8 M496 60 h8 M438 36 l-6 -6 M486 84 l6 6 M486 36 l6 -6 M438 84 l-6 6' }, w: 2 },
  ])}

  ${cloud(92, 64, 1.0, 'c1')}
  ${cloud(352, 52, 0.7, 'c2')}
  ${cloud(214, 40, 0.55, 'c3')}

  <!-- Flugbahn über den Tisch: von ihr zu ihm -->
  ${unit([{ t: 'path', a: { d: 'M156 200 C 196 118, 326 112, 366 196', 'stroke-dasharray': '3 10' }, w: 2.2, op: 0.6 }])}

  <!-- Rechnung mit Flügeln -->
  <g class="flying-invoice"><g transform="translate(261 138) rotate(-8) scale(.82)">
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
  ${sparkle(176, 120, 0.9, '#f7cf73')}
  ${sparkle(340, 104, 0.7, '#f4a9c0')}
  ${sparkle(262, 212, 0.55, '#a9c8f4')}

  <!-- Boden -->
  ${unit([
    { t: 'path', a: { d: 'M30 392 C 120 376, 400 374, 492 390 C 420 404, 110 406, 30 392 Z' }, fill: '#dcf1e2', w: 1.8, op: 0.7 },
    { t: 'path', a: { d: 'M44 388 q4 -8 8 0 M232 394 q3 -6 6 0 M480 389 q4 -8 8 0 M290 393 q3 -6 6 0' }, stroke: '#6aa58a', w: 1.6 },
  ])}

  <!-- Tisch mit kleinem Laptop, Tintenfass und Feder -->
  ${unit([
    hatch(186, 372, 150, 14, 9, 8),
    { t: 'path', a: { d: 'M188 312 h10 v76 h-10 Z' }, fill: '#efc591' },
    { t: 'path', a: { d: 'M324 312 h10 v76 h-10 Z' }, fill: '#efc591' },
    { t: 'path', a: { d: 'M168 300 C 220 298, 300 298, 354 300 L 353 312 C 300 313, 220 313, 169 312 Z' }, fill: '#f6d4a8' },
  ])}
  ${unit([
    { t: 'path', a: { d: 'M228 252 C 228 248, 230 246, 234 246 L 290 246 C 294 246, 296 248, 296 252 L 296 292 L 228 292 Z' }, fill: '#cdbdf3' },
    { t: 'rect', a: { x: 235, y: 253, width: 54, height: 33, rx: 4 }, fill: '#f4fbff', w: 1.6 },
    { t: 'path', a: { d: 'M216 292 L308 292 L302 300 L222 300 Z' }, fill: '#b9a8ec' },
    { t: 'path', a: { d: 'M250 266 q3 -4 6 0 M268 266 q3 -4 6 0' }, w: 2 },
    { t: 'path', a: { d: 'M254 274 q8 8 16 0 Z' }, fill: '#ff9fb8', w: 1.6 },
    { t: 'path', a: { d: 'M318 286 h18 l-2 14 h-14 Z' }, fill: '#9fb6e6' },
    { t: 'path', a: { d: 'M330 288 C 334 270, 344 258, 352 250 C 346 262, 340 274, 332 288' }, fill: '#fffdf6', w: 1.6 },
    { t: 'path', a: { d: 'M188 300 l4 -10 h18 l4 10' }, fill: '#fffdf6', w: 1.4 },
  ])}

  <!-- Weise Frau (links): silbernes Haar im Dutt, Brille, Buch im Arm -->
  ${unit([
    { t: 'ellipse', a: { cx: 84, cy: 388, rx: 12, ry: 5 }, fill: '#7d6b8f' },
    { t: 'ellipse', a: { cx: 108, cy: 388, rx: 12, ry: 5 }, fill: '#7d6b8f' },
    { t: 'path', a: { d: 'M118 262 C 132 246, 142 230, 148 214' }, w: 15 },
    { t: 'path', a: { d: 'M118 262 C 132 246, 142 230, 148 214' }, stroke: '#f8d5bb', w: 10 },
    { t: 'circle', a: { cx: 149, cy: 210, r: 7.5 }, fill: '#f8d5bb', inkFill: '#f8d5bb', w: 2.2 },
    { t: 'path', a: { d: 'M70 262 C 70 248, 82 242, 96 242 C 110 242, 122 248, 122 262 L 134 384 L 58 384 Z' }, fill: '#d9c2e8' },
    { t: 'path', a: { d: 'M74 262 C 80 300, 82 340, 78 384 M118 262 C 112 300, 110 340, 114 384' }, stroke: '#b9a8ec', w: 1.4, op: 0.7 },
    hatch(108, 268, 16, 110, 6, 3),
    { t: 'path', a: { d: 'M84 246 L96 262 L108 246' }, w: 2 },
    { t: 'path', a: { d: 'M66 302 l34 -6 l5 34 l-34 6 Z' }, fill: '#bfe6d3' },
    { t: 'path', a: { d: 'M72 302 l5 34' }, w: 1.6 },
    { t: 'path', a: { d: 'M80 310 l16 -3 M82 318 l12 -2' }, w: 1.2, op: 0.6 },
    { t: 'path', a: { d: 'M74 266 C 66 284, 70 300, 86 318' }, w: 14 },
    { t: 'path', a: { d: 'M74 266 C 66 284, 70 300, 86 318' }, stroke: '#d9c2e8', w: 9 },
    { t: 'circle', a: { cx: 89, cy: 320, r: 7 }, fill: '#f8d5bb', inkFill: '#f8d5bb', w: 2.2 },
    { t: 'path', a: { d: 'M89 226 h14 v18 h-14 Z' }, fill: '#f8d5bb', ink: false },
    { t: 'circle', a: { cx: 96, cy: 208, r: 26 }, fill: '#f9dcc6' },
    { t: 'circle', a: { cx: 96, cy: 175, r: 11 }, fill: '#dedbe6' },
    { t: 'path', a: { d: 'M70 210 C 66 186, 82 178, 96 180 C 112 178, 126 186, 122 210 C 118 198, 108 192, 96 194 C 86 194, 76 198, 70 210 Z' }, fill: '#dedbe6' },
    { t: 'path', a: { d: 'M82 186 C 88 182, 96 181, 104 183 M90 172 C 94 170, 99 170, 102 173' }, w: 1.2, op: 0.6 },
    { t: 'circle', a: { cx: 87, cy: 209, r: 7 }, fill: '#ffffff', w: 2 },
    { t: 'circle', a: { cx: 106, cy: 209, r: 7 }, fill: '#ffffff', w: 2 },
    { t: 'path', a: { d: 'M94 208 h5' }, w: 2 },
    { t: 'path', a: { d: 'M83 210 q4 -4 8 0 M102 210 q4 -4 8 0' }, w: 2.2 },
    { t: 'path', a: { d: 'M75 214 l-3 2 M117 214 l3 2' }, w: 1.2, op: 0.6 },
    { t: 'circle', a: { cx: 80, cy: 221, r: 4 }, fill: '#ffbccb', ink: false },
    { t: 'circle', a: { cx: 112, cy: 221, r: 4 }, fill: '#ffbccb', ink: false },
    { t: 'path', a: { d: 'M89 224 q7 7 14 0' }, w: 2.2 },
  ], 'woman')}

  <!-- Weiser Mann (rechts): grauer Bart, Brille, Gelehrtengewand -->
  ${unit([
    { t: 'path', a: { d: 'M406 366 h14 v18 h-14 Z' }, fill: '#8e9ab8' },
    { t: 'path', a: { d: 'M432 366 h14 v18 h-14 Z' }, fill: '#8e9ab8' },
    { t: 'ellipse', a: { cx: 411, cy: 388, rx: 12, ry: 5 }, fill: '#6f6a7f' },
    { t: 'ellipse', a: { cx: 441, cy: 388, rx: 12, ry: 5 }, fill: '#6f6a7f' },
    { t: 'path', a: { d: 'M404 262 C 390 246, 380 230, 374 216' }, w: 15 },
    { t: 'path', a: { d: 'M404 262 C 390 246, 380 230, 374 216' }, stroke: '#c4dcf5', w: 10 },
    { t: 'path', a: { d: 'M366 210 C 364 202, 370 198, 374 204 C 376 196, 382 198, 381 206 C 386 206, 386 214, 380 216 L 372 218 C 366 218, 364 214, 366 210 Z' }, fill: '#f3cfb4', inkFill: '#f3cfb4', w: 2 },
    { t: 'path', a: { d: 'M398 262 C 398 248, 410 242, 426 242 C 442 242, 454 248, 454 262 L 460 368 L 392 368 Z' }, fill: '#c4dcf5' },
    { t: 'path', a: { d: 'M426 246 V 368' }, stroke: '#8fb2dc', w: 1.6, op: 0.8 },
    { t: 'path', a: { d: 'M394 302 C 410 306, 442 306, 458 302 L 459 312 C 442 316, 410 316, 393 312 Z' }, fill: '#f5cfae', w: 1.8 },
    hatch(436, 268, 16, 96, 6, 3),
    { t: 'path', a: { d: 'M452 266 C 460 284, 462 300, 460 318' }, w: 14 },
    { t: 'path', a: { d: 'M452 266 C 460 284, 462 300, 460 318' }, stroke: '#c4dcf5', w: 9 },
    { t: 'circle', a: { cx: 459, cy: 322, r: 7 }, fill: '#f3cfb4', inkFill: '#f3cfb4', w: 2.2 },
    { t: 'path', a: { d: 'M419 226 h14 v18 h-14 Z' }, fill: '#f3cfb4', ink: false },
    { t: 'circle', a: { cx: 426, cy: 206, r: 26 }, fill: '#f6d3ba' },
    { t: 'path', a: { d: 'M401 207 C 399 198, 401 191, 406 187 C 404 194, 404 201, 406 207 Z' }, fill: '#e2e0e6', w: 1.3 },
    { t: 'path', a: { d: 'M451 207 C 453 198, 451 191, 446 187 C 448 194, 448 201, 446 207 Z' }, fill: '#e2e0e6', w: 1.3 },
    { t: 'path', a: { d: 'M402 196 q-3 2 -2 6 M450 196 q3 2 2 6' }, w: 1.1, op: 0.6 },
    { t: 'path', a: { d: 'M414 186 C 420 182, 430 182, 436 186' }, stroke: '#ffffff', w: 2.4, op: 0.8 },
    { t: 'path', a: { d: 'M402 214 C 403 240, 414 256, 426 256 C 438 256, 449 240, 450 214 C 442 224, 434 228, 426 228 C 418 228, 410 224, 402 214 Z' }, fill: '#e6e3ea' },
    { t: 'path', a: { d: 'M414 240 q4 6 8 8 M438 240 q-4 6 -8 8 M426 244 v8' }, w: 1.1, op: 0.5 },
    { t: 'path', a: { d: 'M414 226 C 418 220, 424 220, 426 224 C 428 220, 434 220, 438 226 C 432 228, 428 228, 426 226 C 424 228, 420 228, 414 226 Z' }, fill: '#dcd8e2', w: 1.8 },
    { t: 'path', a: { d: 'M421 233 q5 4 10 0' }, w: 2 },
    { t: 'path', a: { d: 'M411 195 q5 -3 10 0 M431 195 q5 -3 10 0' }, stroke: '#9a96a6', w: 3 },
    { t: 'circle', a: { cx: 416, cy: 205, r: 7 }, fill: '#ffffff', w: 2 },
    { t: 'circle', a: { cx: 436, cy: 205, r: 7 }, fill: '#ffffff', w: 2 },
    { t: 'path', a: { d: 'M423 204 h6' }, w: 2 },
    { t: 'path', a: { d: 'M412 206 q4 -4 8 0 M432 206 q4 -4 8 0' }, w: 2.2 },
    { t: 'path', a: { d: 'M404 210 l-3 2 M448 210 l3 2' }, w: 1.2, op: 0.6 },
  ], 'man')}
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

// ---------------------------------------------------------------------------
// Seitliche Grafiken für den Dialog „Datenspeicherort“ (gleicher Zeichenstil)
// ---------------------------------------------------------------------------
/** Filter mit eigenem Präfix – jede Grafik bringt ihre eigenen mit (auch wenn andere SVGs verborgen sind). */
function drawnDefs(f, seed = 7) {
  return `<defs>
    <filter id="${f}-ink" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="${f}-wash" x="-15%" y="-15%" width="130%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="${seed + 2}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed + 4}" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.25" result="ga"/>
      <feComposite in="d" in2="ga" operator="in" result="grainy"/>
      <feGaussianBlur in="grainy" stdDeviation="0.4"/>
    </filter>
    <filter id="${f}-paper" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="${seed}" stitchTiles="stitch" result="p"/>
      <feColorMatrix in="p" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 -0.7 0.42"/>
    </filter>
    <clipPath id="${f}-sheet"><rect x="4" y="4" width="232" height="312" rx="18"/></clipPath>
  </defs>`;
}

function sideSvg(f, title, tint, body, seed) {
  return `<svg class="side-art" viewBox="0 0 240 320" role="img" aria-label="${title}" xmlns="http://www.w3.org/2000/svg">
  ${drawnDefs(f, seed)}
  <g clip-path="url(#${f}-sheet)">
    <rect width="240" height="320" fill="#fbf6ec"/>
    <ellipse cx="120" cy="150" rx="150" ry="120" fill="${tint}" opacity=".55" filter="url(#${f}-wash)"/>
    <rect width="240" height="320" filter="url(#${f}-paper)"/>
  </g>
  <rect x="4" y="4" width="232" height="312" rx="18" fill="none" stroke="${INK}" stroke-width="1.4" opacity=".3" filter="url(#${f}-ink)"/>
  ${body}
</svg>`;
}

const lockShape = (x, y, s = 1, fill = '#ffe7a3') => [
  { t: 'path', a: { d: `M${x - 6 * s} ${y} v${-6 * s} a${6 * s} ${6 * s} 0 0 1 ${12 * s} 0 v${6 * s}` }, w: 2 * s },
  { t: 'rect', a: { x: x - 9 * s, y, width: 18 * s, height: 14 * s, rx: 3 * s }, fill, w: 2 * s },
  { t: 'circle', a: { cx: x, cy: y + 7 * s, r: 1.6 * s }, inkFill: INK, w: 1 },
];

/** Seite 1: Die Website liefert nur das Programm – nichts geht zurück. */
const privacyArt1 = (f = 'pv1') => sideSvg(f, 'Die Website liefert nur das Programm, deine Daten bleiben auf dem Laptop', '#d9f0e4', `
  ${unit([
    { t: 'path', a: { d: 'M64 70 C 58 50, 84 40, 96 50 C 104 30, 140 30, 146 50 C 166 44, 180 62, 172 76 Z' }, fill: '#ffffff', w: 2 },
    { t: 'path', a: { d: 'M100 66 h44 M108 58 h28' }, w: 1.6, op: 0.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M104 96 C 104 116, 104 128, 104 150', 'stroke-dasharray': '2 8' }, w: 2.4 },
    { t: 'path', a: { d: 'M96 140 L104 154 L112 140' }, w: 2.4 },
    { t: 'path', a: { d: 'M144 150 C 144 130, 144 118, 144 98', 'stroke-dasharray': '2 8' }, w: 2.4, op: 0.5 },
    { t: 'path', a: { d: 'M136 108 L144 94 L152 108' }, w: 2.4, op: 0.5 },
    { t: 'circle', a: { cx: 144, cy: 124, r: 13 }, fill: '#ffd3e0', w: 2 },
    { t: 'path', a: { d: 'M138 118 l12 12 M150 118 l-12 12' }, stroke: '#c0476b', w: 2.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M36 176 C 36 170, 40 166, 46 166 L 194 166 C 200 166, 204 170, 204 176 L 204 252 L 36 252 Z' }, fill: '#cdbdf3' },
    { t: 'rect', a: { x: 48, y: 178, width: 144, height: 64, rx: 6 }, fill: '#f4fbff', w: 1.8 },
    { t: 'path', a: { d: 'M20 252 L220 252 L210 268 L30 268 Z' }, fill: '#b9a8ec' },
    { t: 'path', a: { d: 'M104 258 h32' }, w: 1.8, op: 0.6 },
    { t: 'path', a: { d: 'M64 188 h36 l8 8 v38 h-44 Z' }, fill: '#fffdf6', w: 1.8 },
    { t: 'path', a: { d: 'M70 202 h24 M70 210 h30 M70 218 h20' }, w: 1.4, op: 0.6 },
    ...lockShape(150, 204, 1.6),
    hatch(178, 182, 10, 54, 5, 3),
  ], '', f)}
  ${unit([{ t: 'path', a: { d: 'M60 296 C 100 288, 150 288, 186 296' }, w: 1.6, op: 0.5 }], '', f)}
`, 7);

/** Seite 2: Notizbuch (localStorage) und Ablageschrank (IndexedDB) im Browser. */
const privacyArt2 = (f = 'pv2') => sideSvg(f, 'Ein Notizbuch und ein Ablageschrank im Browserfenster', '#ece6fb', `
  ${unit([
    { t: 'rect', a: { x: 18, y: 40, width: 204, height: 240, rx: 12 }, fill: '#ffffff' },
    { t: 'path', a: { d: 'M18 64 h204' }, w: 2 },
    { t: 'circle', a: { cx: 34, cy: 52, r: 4 }, fill: '#ffb3c4', w: 1.6 },
    { t: 'circle', a: { cx: 48, cy: 52, r: 4 }, fill: '#ffe7a3', w: 1.6 },
    { t: 'circle', a: { cx: 62, cy: 52, r: 4 }, fill: '#bfe8d3', w: 1.6 },
    { t: 'rect', a: { x: 80, y: 46, width: 126, height: 12, rx: 6 }, fill: '#f3f0fb', w: 1.4 },
  ], '', f)}
  ${unit([
    { t: 'rect', a: { x: 34, y: 96, width: 76, height: 104, rx: 6 }, fill: '#dcd4f7' },
    { t: 'path', a: { d: 'M46 96 v104' }, w: 1.8 },
    { t: 'path', a: { d: 'M40 108 h12 M40 124 h12 M40 140 h12 M40 156 h12 M40 172 h12 M40 188 h12' }, w: 2 },
    { t: 'path', a: { d: 'M58 116 h40 M58 128 h34 M58 140 h40 M58 152 h28' }, w: 1.4, op: 0.6 },
    hatch(96, 100, 10, 96, 5, 3),
  ], '', f)}
  ${unit([
    { t: 'rect', a: { x: 128, y: 84, width: 78, height: 120, rx: 6 }, fill: '#f6d4a8' },
    { t: 'path', a: { d: 'M128 144 h78' }, w: 2 },
    { t: 'rect', a: { x: 156, y: 110, width: 22, height: 8, rx: 4 }, fill: '#fff4e2', w: 1.6 },
    { t: 'rect', a: { x: 156, y: 170, width: 22, height: 8, rx: 4 }, fill: '#fff4e2', w: 1.6 },
    { t: 'path', a: { d: 'M138 92 l6 -16 h28 l4 10' }, fill: '#fffdf6', w: 1.8 },
    { t: 'path', a: { d: 'M178 90 l4 -18 h18 l2 16' }, fill: '#ffd3e0', w: 1.8 },
    { t: 'path', a: { d: 'M152 84 l2 -6 h12' }, w: 1.2, op: 0.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M40 232 h60' }, w: 1.6, op: 0.5 },
    { t: 'path', a: { d: 'M134 232 h66' }, w: 1.6, op: 0.5 },
    { t: 'path', a: { d: 'M50 248 h40 M144 248 h46' }, w: 1.2, op: 0.4 },
  ], '', f)}
`, 11);

/** Seite 3: Jede Website hat ihr eigenes verschlossenes Fach, nichts wird hochgeladen. */
const privacyArt3 = (f = 'pv3') => sideSvg(f, 'Verschlossene Fächer pro Website und ein durchgestrichener Upload', '#d9e9fb', `
  ${unit([
    { t: 'path', a: { d: 'M74 70 C 66 50, 92 38, 106 50 C 114 30, 148 30, 156 50 C 176 44, 188 64, 178 76 Z' }, fill: '#ffffff', w: 2 },
    { t: 'path', a: { d: 'M126 92 v-28 m-9 9 l9 -9 l9 9' }, w: 2.4 },
    { t: 'path', a: { d: 'M100 46 L 154 96' }, stroke: '#c0476b', w: 3.2 },
  ], '', f)}
  ${unit([
    { t: 'rect', a: { x: 22, y: 128, width: 196, height: 112, rx: 8 }, fill: '#f6f2ea' },
    { t: 'path', a: { d: 'M87 128 v112 M153 128 v112' }, w: 2 },
    { t: 'rect', a: { x: 30, y: 138, width: 49, height: 92, rx: 4 }, fill: '#dcd4f7', w: 1.8 },
    { t: 'rect', a: { x: 95, y: 138, width: 50, height: 92, rx: 4 }, fill: '#bfe6d3', w: 1.8 },
    { t: 'rect', a: { x: 161, y: 138, width: 49, height: 92, rx: 4 }, fill: '#c4dcf5', w: 1.8 },
    ...lockShape(54, 176, 1.1),
    ...lockShape(120, 176, 1.1, '#fff4c9'),
    ...lockShape(186, 176, 1.1),
    { t: 'path', a: { d: 'M108 150 h16 l6 6 v14 h-22 Z' }, fill: '#fffdf6', w: 1.4 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M150 268 C 150 262, 176 256, 176 256 C 176 256, 202 262, 202 268 C 202 290, 186 300, 176 304 C 166 300, 150 290, 150 268 Z' }, fill: '#bfe8d3', w: 2 },
    { t: 'path', a: { d: 'M165 278 l8 8 l14 -16' }, stroke: '#3f7d62', w: 2.6 },
    { t: 'path', a: { d: 'M40 270 h70 M40 284 h52' }, w: 1.4, op: 0.45 },
  ], '', f)}
`, 5);

/** Seite 4: Backup-Datei herunterladen und auf USB-Stick oder in die Cloud legen. */
const privacyArt4 = (f = 'pv4') => sideSvg(f, 'Backup-Datei wird auf einen USB-Stick und in einen Cloud-Ordner gelegt', '#fde6d2', `
  ${unit([
    { t: 'path', a: { d: 'M64 46 C 64 42, 67 40, 70 40 L 170 40 C 173 40, 176 42, 176 46 L 176 96 L 64 96 Z' }, fill: '#cdbdf3' },
    { t: 'rect', a: { x: 74, y: 48, width: 92, height: 40, rx: 4 }, fill: '#f4fbff', w: 1.6 },
    { t: 'path', a: { d: 'M52 96 L188 96 L180 106 L60 106 Z' }, fill: '#b9a8ec' },
    { t: 'path', a: { d: 'M86 60 h40 M86 70 h56 M86 78 h30' }, w: 1.4, op: 0.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M120 112 C 120 124, 120 132, 120 142', 'stroke-dasharray': '2 7' }, w: 2.4 },
    { t: 'path', a: { d: 'M112 134 L120 146 L128 134' }, w: 2.4 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M96 152 h36 l12 12 v52 h-48 Z' }, fill: '#fffdf6' },
    { t: 'path', a: { d: 'M132 152 v12 h12' }, fill: '#ece6fb', w: 1.8 },
    { t: 'rect', a: { x: 104, y: 194, width: 32, height: 14, rx: 4 }, fill: '#ffd3a8', w: 1.6 },
    { t: 'path', a: { d: 'M104 172 h26 M104 182 h32' }, w: 1.4, op: 0.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M104 222 C 90 236, 74 242, 62 252' }, w: 2.2, op: 0.7 },
    { t: 'path', a: { d: 'M136 222 C 150 236, 166 242, 178 252' }, w: 2.2, op: 0.7 },
  ], '', f)}
  ${unit([
    { t: 'rect', a: { x: 34, y: 258, width: 56, height: 28, rx: 6 }, fill: '#c4dcf5' },
    { t: 'rect', a: { x: 90, y: 264, width: 14, height: 16, rx: 2 }, fill: '#e8edf4', w: 1.8 },
    { t: 'path', a: { d: 'M44 272 h30' }, w: 1.4, op: 0.6 },
  ], '', f)}
  ${unit([
    { t: 'path', a: { d: 'M148 262 h18 l6 6 h30 v28 h-54 Z' }, fill: '#bfe6d3' },
    { t: 'path', a: { d: 'M160 282 C 156 274, 166 268, 172 274 C 176 266, 190 268, 190 278 C 196 278, 196 288, 188 288 L 164 288 C 156 288, 154 282, 160 282 Z' }, fill: '#ffffff', w: 1.6 },
  ], '', f)}
  ${sparkle(206, 160, 0.7, '#f7cf73', f)}
  ${sparkle(36, 150, 0.55, '#f4a9c0', f)}
`, 3);

export const privacyArt = [privacyArt1(), privacyArt2(), privacyArt3(), privacyArt4()];
