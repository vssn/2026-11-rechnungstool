// Illustration für die Titelseite: glückliche Person, glücklicher Computer und
// eine Rechnung mit Flügeln, die in die Wolken fliegt. Reines SVG, Pastellfarben.
const cloud = (x, y, s = 1, cls = '') => `
  <g class="cloud ${cls}" transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="12" rx="46" ry="16" fill="#ffffff"/>
    <circle cx="-18" cy="4" r="18" fill="#ffffff"/>
    <circle cx="8" cy="-4" r="24" fill="#ffffff"/>
    <circle cx="30" cy="6" r="15" fill="#ffffff"/>
  </g>`;

const sparkle = (x, y, s = 1, color = '#f7c873') => `
  <path class="sparkle" transform="translate(${x} ${y}) scale(${s})"
    d="M0 -9 C1.5 -2 2 -1.5 9 0 C2 1.5 1.5 2 0 9 C-1.5 2 -2 1.5 -9 0 C-2 -1.5 -1.5 -2 0 -9Z" fill="${color}"/>`;

export const heroIllustration = `
<svg class="hero-svg" viewBox="0 0 520 420" role="img" aria-labelledby="hero-title" xmlns="http://www.w3.org/2000/svg">
  <title id="hero-title">Eine fröhliche Person und ein lächelnder Computer schauen einer Rechnung mit Flügeln nach, die in die Wolken fliegt.</title>
  <defs>
    <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dcecff"/>
      <stop offset="0.6" stop-color="#f3e9ff"/>
      <stop offset="1" stop-color="#ffeef4"/>
    </linearGradient>
  </defs>

  <rect x="0" y="0" width="520" height="420" rx="28" fill="url(#hero-sky)"/>
  <circle cx="455" cy="70" r="30" fill="#fff4c9"/>
  <circle cx="455" cy="70" r="42" fill="#fff4c9" opacity=".45"/>

  ${cloud(110, 70, 1.05, 'c1')}
  ${cloud(400, 140, 0.8, 'c2')}
  ${cloud(270, 40, 0.65, 'c3')}

  <!-- Flugspur -->
  <path d="M232 196 C 250 160, 290 170, 300 140" fill="none" stroke="#c9b8f0" stroke-width="3"
        stroke-linecap="round" stroke-dasharray="2 9"/>

  <!-- Rechnung mit Flügeln -->
  <g class="flying-invoice">
    <g transform="translate(318 104) rotate(-10)">
      <path class="wing wing-l" d="M-30 -6 C -62 -34, -88 -18, -84 -2 C -96 2, -88 18, -72 14 C -74 26, -52 28, -30 12 Z"
            fill="#ffdbe6" stroke="#f2b3c7" stroke-width="2.5" stroke-linejoin="round"/>
      <path class="wing wing-l" d="M-36 0 C -54 -10, -66 -6, -70 2 M-36 6 C -50 6, -60 12, -62 16" fill="none" stroke="#f2b3c7" stroke-width="2" stroke-linecap="round"/>
      <path class="wing wing-r" d="M30 -6 C 62 -34, 88 -18, 84 -2 C 96 2, 88 18, 72 14 C 74 26, 52 28, 30 12 Z"
            fill="#ffdbe6" stroke="#f2b3c7" stroke-width="2.5" stroke-linejoin="round"/>
      <path class="wing wing-r" d="M36 0 C 54 -10, 66 -6, 70 2 M36 6 C 50 6, 60 12, 62 16" fill="none" stroke="#f2b3c7" stroke-width="2" stroke-linecap="round"/>
      <rect x="-30" y="-40" width="60" height="78" rx="6" fill="#fffdf7" stroke="#d9d2ee" stroke-width="2.5"/>
      <path d="M18 -40 L30 -28 L18 -28 Z" fill="#ece6fb"/>
      <rect x="-20" y="-30" width="26" height="5" rx="2.5" fill="#b9a8ec"/>
      <rect x="-20" y="-16" width="40" height="3.5" rx="1.75" fill="#d5dcef"/>
      <rect x="-20" y="-8" width="34" height="3.5" rx="1.75" fill="#d5dcef"/>
      <rect x="-20" y="0" width="40" height="3.5" rx="1.75" fill="#d5dcef"/>
      <rect x="-20" y="8" width="22" height="3.5" rx="1.75" fill="#d5dcef"/>
      <circle cx="12" cy="24" r="9" fill="#bfe8d3"/>
      <text x="12" y="28" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#4c9a76">€</text>
    </g>
  </g>
  ${sparkle(250, 120, 1.1)}
  ${sparkle(392, 78, 0.8, '#f4a9c0')}
  ${sparkle(360, 170, 0.6, '#a9c8f4')}

  <!-- Boden -->
  <ellipse cx="260" cy="392" rx="230" ry="20" fill="#dff3e6"/>

  <!-- Schreibtisch -->
  <rect x="96" y="300" width="250" height="12" rx="6" fill="#f6d5ac"/>
  <rect x="112" y="312" width="10" height="78" rx="4" fill="#efc694"/>
  <rect x="320" y="312" width="10" height="78" rx="4" fill="#efc694"/>

  <!-- Computer -->
  <g class="computer">
    <path d="M206 284 h28 l6 16 h-40 Z" fill="#b9a8ec"/>
    <rect x="140" y="190" width="160" height="96" rx="14" fill="#cdbdf3"/>
    <rect x="152" y="202" width="136" height="72" rx="8" fill="#f4fbff"/>
    <path d="M196 230 q7 -9 14 0" fill="none" stroke="#5e5486" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M230 230 q7 -9 14 0" fill="none" stroke="#5e5486" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="190" cy="244" r="6" fill="#ffc9d8"/>
    <circle cx="250" cy="244" r="6" fill="#ffc9d8"/>
    <path d="M206 244 q14 16 28 0" fill="#ff9fb8" stroke="#5e5486" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <rect x="150" y="294" width="64" height="6" rx="3" fill="#e4dcfa"/>
  </g>

  <!-- Person -->
  <g class="person">
    <rect x="378" y="330" width="16" height="56" rx="8" fill="#9fb6e6"/>
    <rect x="404" y="330" width="16" height="56" rx="8" fill="#9fb6e6"/>
    <ellipse cx="386" cy="388" rx="13" ry="6" fill="#7d8fb8"/>
    <ellipse cx="412" cy="388" rx="13" ry="6" fill="#7d8fb8"/>
    <path class="arm arm-l" d="M378 268 C 360 250, 350 230, 346 208" fill="none" stroke="#f6cfb3" stroke-width="13" stroke-linecap="round"/>
    <path class="arm arm-r" d="M420 268 C 438 250, 448 230, 452 208" fill="none" stroke="#f6cfb3" stroke-width="13" stroke-linecap="round"/>
    <circle cx="346" cy="205" r="8" fill="#f9d8bf"/>
    <circle cx="452" cy="205" r="8" fill="#f9d8bf"/>
    <path d="M370 268 C 370 252, 382 246, 399 246 C 416 246, 428 252, 428 268 L 426 340 L 372 340 Z" fill="#aee3c9"/>
    <path d="M386 248 L399 262 L412 248" fill="none" stroke="#8ccfb0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="392" y="230" width="14" height="18" rx="6" fill="#f6cfb3"/>
    <circle cx="399" cy="212" r="27" fill="#f9d8bf"/>
    <path d="M372 210 C 368 182, 394 174, 410 182 C 426 186, 430 200, 427 210 C 420 196, 404 192, 392 196 C 384 198, 376 204, 372 210 Z" fill="#9a7563"/>
    <path d="M386 210 q5 -6 10 0" fill="none" stroke="#5a4a44" stroke-width="3" stroke-linecap="round"/>
    <path d="M404 210 q5 -6 10 0" fill="none" stroke="#5a4a44" stroke-width="3" stroke-linecap="round"/>
    <circle cx="383" cy="221" r="4.5" fill="#ffc2cf"/>
    <circle cx="417" cy="221" r="4.5" fill="#ffc2cf"/>
    <path d="M391 222 q9 11 18 0" fill="#ff9fb8" stroke="#5a4a44" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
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
  <text x="179" y="129" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8" fill="#6aa58a">Stundenzettel</text>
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
