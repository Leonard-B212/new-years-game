// Gemeinsame Bauteile im Glamour-Look: Team-Chips, Ronny Rakete, Sprüche, Effekte.
import { esc } from '/shared/net.js';

// Pokerchip-Designs, zugeordnet über die Teamfarbe aus dem Server (game/engine.js, TEAM_COLORS)
const CHIPS = {
  '#7a1f2b': { base: '#7a1f2b', stripe: '#f5efe0', ink: '#f5efe0', accent: '#c4485a' },
  '#1d4e89': { base: '#1d4e89', stripe: '#f5efe0', ink: '#f5efe0', accent: '#5b8fd6' },
  '#0f5132': { base: '#0f5132', stripe: '#d4af37', ink: '#f5efe0', accent: '#3fae6f' },
  '#0b0b0d': { base: '#0b0b0d', stripe: '#d4af37', ink: '#d4af37', accent: '#d4af37' },
  '#f5efe0': { base: '#f5efe0', stripe: '#9e1b2a', ink: '#9e1b2a', accent: '#f5efe0' },
  '#4b2a6b': { base: '#4b2a6b', stripe: '#f5efe0', ink: '#f5efe0', accent: '#9b6fd0' },
};
const ORDER = Object.keys(CHIPS);
export const chipStyle = (team) => CHIPS[team.color] || CHIPS[ORDER[(team.id || 0) % ORDER.length]];
// Gut sichtbare Teamfarbe für Linien und Markierungen auf dunklem Grund
export const teamAccent = (team) => chipStyle(team).accent;

// Buchstaben auf den Chips: Anfangsbuchstabe des Teamnamens, bei Gleichheit die ersten zwei
export function initials(teams) {
  const first = (t) => (t.name.trim()[0] || '?').toUpperCase();
  const two = (t) => { const n = t.name.trim(); return (n[0] || '?').toUpperCase() + (n[1] || '').toLowerCase(); };
  const out = {};
  for (const t of teams) {
    const clash = teams.some((o) => o.id !== t.id && first(o) === first(t));
    out[t.id] = clash ? two(t) : first(t);
  }
  // falls auch zwei Buchstaben gleich sind: Nummer anhängen
  const seen = {};
  for (const t of teams) { const k = out[t.id]; seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) out[t.id] = k[0] + seen[k]; }
  return out;
}

export function chip(team, teams, size = 48, extraClass = '') {
  const s = chipStyle(team);
  const label = initials(teams)[team.id] || '?';
  const inner = Math.round(size * 0.74);
  const font = Math.round(size * (label.length > 1 ? 0.27 : 0.36));
  return `<span class="chip ${extraClass}" title="${esc(team.name)}" style="width:${size}px;height:${size}px;background:repeating-conic-gradient(${s.stripe} 0 15deg,${s.base} 15deg 45deg)">
    <span style="width:${inner}px;height:${inner}px;background:${s.base};color:${s.ink};font-size:${font}px">${esc(label)}</span></span>`;
}

// Ronny Rakete als Croupier. Spitze, Kragen und Smoking sind auf die Rumpfform zugeschnitten,
// die goldene Kontur hält ihn auf dem grünen Filz sichtbar.
// Optionen:
//   boss     rote Augen und böse Augenbrauen
//   dealer   Nicht-Ronny: Hut, Scherzbrille mit Nase, Riesenschnauzer
//   morph    Verwandlung: Brille weg, der Schnauzer wandert hoch und wird zu Augenbrauen (animiert)
//   damage   0–2: Rauch und schiefe Fliege, dann Schweiß und stotternde Flamme
//   sack     Jackpot-Sack auf dem Rücken
//   plaster  Pflaster nach dem Finale
let ronnyId = 0;
export function ronny(height = 240, extraClass = 'ronny-bob', { boss = false, dealer = false, morph = false, damage = 0, sack = false, plaster = false, disguiseOnly = false, shop = null } = {}) {
  const w = Math.round(height * 220 / 310);
  if (disguiseOnly) {
    // Nur Hut, Brille und Nase (fliegen bei der Enttarnung weg)
    return `<svg width="${w}" height="${height}" viewBox="0 0 220 310" style="overflow:visible;flex:none">
      <path d="M58 64 L162 64 L150 40 C140 24 80 24 70 40 Z" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/><rect x="40" y="60" width="140" height="10" rx="5" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/>
      <circle cx="92" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/><circle cx="128" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/>
      <path d="M109 124 L111 124" stroke="#0b0b0d" stroke-width="6"/><path d="M110 128 C102 146 104 150 112 150 C118 150 118 146 110 128Z" fill="#e0a98a" stroke="#8a5a40" stroke-width="2"/></svg>`;
  }
  const id = `ronnybody${++ronnyId}`;
  const body = 'M110 16 C150 50 166 110 162 196 L158 262 L62 262 L58 196 C54 110 70 50 110 16Z';
  const red = boss || morph;
  const bars = (list) => list.map(([x, y]) => `<g><rect x="${x}" y="${y}" width="60" height="20" rx="3" fill="#f5efe0" stroke="#d4af37" stroke-width="1.5"/>
    <rect x="${x + 6}" y="${y + 6}" width="8" height="8" rx="2" fill="#7a1f2b"/><rect x="${x + 18}" y="${y + 8}" width="22" height="4" rx="2" fill="#151519" opacity=".7"/>
    <rect x="${x + 46}" y="${y + 6}" width="9" height="8" rx="2" fill="#7a1f2b" opacity=".8"/></g>`).join('');
  const bigStache = 'M72 156 C84 144 100 150 110 156 C120 150 136 144 148 156 C140 172 122 166 110 162 C98 166 80 172 72 156Z';
  return `<svg class="${extraClass}" width="${w}" height="${height}" viewBox="0 0 220 310" role="img" aria-label="Ronny Rakete" style="overflow:visible;flex:none">
    <defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>
    ${sack ? `<!-- Jackpot-Geldsack über der Schulter: runder Bauch, Kordel, Schopf -->
      <g transform="translate(150 96)">
        <path d="M8 58 C-18 86 -12 138 34 140 C80 138 86 86 60 58 Z" fill="#8a6236" stroke="#d4af37" stroke-width="3"/>
        <path d="M18 66 C4 90 8 120 26 130" stroke="#6b4a26" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M14 58 L4 34 L22 44 L34 26 L46 44 L64 34 L54 58 Z" fill="#8a6236" stroke="#d4af37" stroke-width="3" stroke-linejoin="round"/>
        <rect x="8" y="52" width="52" height="10" rx="5" fill="#d4af37"/>
        <circle cx="36" cy="100" r="17" fill="#d4af37" stroke="#7a1f2b" stroke-width="3"/><circle cx="36" cy="100" r="9" fill="none" stroke="#7a1f2b" stroke-width="3" stroke-dasharray="4 3"/></g>` : ''}
    <g class="ronny-flame ${damage >= 2 ? 'sputter' : ''}" style="transform-origin:110px 268px">
      <path d="M86 266 C88 292 100 306 110 318 C120 306 132 292 134 266 Z" fill="#e8a33d"/>
      <path d="M98 266 C100 284 105 294 110 302 C115 294 120 284 122 266 Z" fill="#f5d76e"/></g>
    <path d="M80 266 L140 266 L134 280 L86 280 Z" fill="#5a5a60" stroke="#d4af37" stroke-width="2"/>
    ${shop ? '' : `<path d="M64 188 L24 258 C24 266 36 268 66 254 Z" fill="#d4af37" stroke="#8a6d1f" stroke-width="2"/>
    <path d="M156 188 L196 258 C196 266 184 268 154 254 Z" fill="#d4af37" stroke="#8a6d1f" stroke-width="2"/>`}
    ${shop ? `<!-- Bauchladen: Flügel ausgebreitet, Jackett hängt offen, innen drei Balken pro Seite.
         Jede Seite ist eine Gruppe, die sich um die Schulter dreht (Animation .shopopen) -->
      <g class="wingL" style="transform-origin:62px 150px">
      <path d="M62 150 L-46 120 C-54 122 -54 132 -46 136 L60 176 Z" fill="#d4af37" stroke="#8a6d1f" stroke-width="2"/>
      <path d="M62 150 L-40 140 L-26 262 L62 262 Z" fill="#23232a" stroke="#d4af37" stroke-width="2"/>
      <path d="M54 158 L-28 150 L-16 252 L54 252 Z" fill="#6c1b27"/>
      ${bars([[-20, 166], [-16, 192], [-12, 218]])}</g>
      <g class="wingR" style="transform-origin:158px 150px">
      <path d="M158 150 L266 120 C274 122 274 132 266 136 L160 176 Z" fill="#d4af37" stroke="#8a6d1f" stroke-width="2"/>
      <path d="M158 150 L260 140 L246 262 L158 262 Z" fill="#23232a" stroke="#d4af37" stroke-width="2"/>
      <path d="M166 158 L248 150 L236 252 L166 252 Z" fill="#6c1b27"/>
      ${bars([[172, 166], [176, 192], [180, 218]])}</g>
` : ''}
    <g clip-path="url(#${id})">
      <rect x="40" y="0" width="140" height="270" fill="#f5efe0"/>
      <rect x="40" y="0" width="140" height="78" fill="#7a1f2b"/>
      <rect x="40" y="78" width="140" height="14" fill="#d4af37"/>
      <path d="M40 176 L110 236 L180 176 L180 270 L40 270Z" fill="#151519"/>
      <path d="M86 176 L110 236 L134 176 Z" fill="#f5efe0"/>
      ${damage >= 1 ? '<path d="M120 30 L132 52 L124 60 L138 80" stroke="#3a2a20" stroke-width="3" fill="none"/><path d="M70 200 L84 214 L78 222" stroke="#3a2a20" stroke-width="3" fill="none"/>' : ''}
    </g>
    <path d="${body}" fill="none" stroke="#d4af37" stroke-width="3"/>
    <g class="${red || dealer ? '' : 'reyes'}"><!-- Augen: blinzeln und umschauen (Lebenszeichen auf dem Beamer) -->
    <ellipse cx="92" cy="124" rx="9" ry="11" fill="#0b0b0d"/><ellipse cx="128" cy="124" rx="9" ry="11" fill="#0b0b0d"/>
    ${red ? `<circle class="${morph ? 'morph-eyes' : ''}" cx="93" cy="126" r="4" fill="#e8402a"/><circle class="${morph ? 'morph-eyes' : ''}" cx="127" cy="126" r="4" fill="#e8402a"/>`
      : '<circle class="rglint" cx="95" cy="120" r="3" fill="#fff"/><circle class="rglint" cx="131" cy="120" r="3" fill="#fff"/>'}</g>
    ${boss && !morph ? `<!-- Böse Augenbrauen = der hochgewanderte Schnauzer (gleiche Form wie am Ende der Verwandlung) -->
      <g style="transform-origin:91px 156px;transform:translate(8px, -44px) rotate(24deg) scale(.95, .7)"><path d="M72 156 C84 144 100 150 110 156 C100 164 84 168 72 156Z" fill="#1a0f08"/></g>
      <g style="transform-origin:129px 156px;transform:translate(-8px, -44px) rotate(-24deg) scale(.95, .7)"><path d="M110 156 C120 150 136 144 148 156 C136 168 120 164 110 156Z" fill="#1a0f08"/></g>` : ''}
    ${!dealer && !boss && !morph ? '<path d="M90 148 Q110 136 130 148 Q118 156 110 148 Q102 156 90 148Z" fill="#4a2c17"/>' : ''}
    <g style="transform-origin:110px 182px;${damage >= 1 ? 'transform:rotate(22deg)' : ''}"><path d="M94 172 L110 182 L126 172 L126 192 L110 182 L94 192Z" fill="#7a1f2b"/></g>
    <circle cx="110" cy="206" r="3" fill="#d4af37"/><circle cx="110" cy="219" r="3" fill="#d4af37"/>
    ${dealer ? `<!-- Verkleidung: Hut, Scherzbrille mit Nase, Riesenschnauzer -->
      <path d="M58 64 L162 64 L150 40 C140 24 80 24 70 40 Z" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/><rect x="40" y="60" width="140" height="10" rx="5" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/>
      <circle cx="92" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/><circle cx="128" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/>
      <path d="M109 124 L111 124" stroke="#0b0b0d" stroke-width="6"/><path d="M110 128 C102 146 104 150 112 150 C118 150 118 146 110 128Z" fill="#e0a98a" stroke="#8a5a40" stroke-width="2"/>
      <path d="${bigStache}" fill="#3a2210"/>` : ''}
    ${morph ? `<!-- Verwandlung: Schnauzerhälften wandern hoch und werden zu Augenbrauen -->
      <g class="morph-left" style="transform-origin:91px 156px"><path d="M72 156 C84 144 100 150 110 156 C100 164 84 168 72 156Z" fill="#1a0f08"/></g>
      <g class="morph-right" style="transform-origin:129px 156px"><path d="M110 156 C120 150 136 144 148 156 C136 168 120 164 110 156Z" fill="#1a0f08"/></g>` : ''}
    ${damage >= 2 ? `<path class="sweat" d="M150 100 C146 110 146 116 150 118 C154 116 154 110 150 100Z" fill="#9fd3ff"/>
      <path class="sweat" style="animation-delay:.6s" d="M70 112 C66 122 66 128 70 130 C74 128 74 122 70 112Z" fill="#9fd3ff"/>` : ''}
    ${damage >= 1 ? `<g class="smoke"><circle cx="70" cy="40" r="10" fill="#8a8a8a" opacity=".6"/><circle cx="150" cy="60" r="8" fill="#8a8a8a" opacity=".5"/></g>` : ''}
    ${plaster ? '<g transform="rotate(-30 132 104)"><rect x="112" y="98" width="40" height="13" rx="4" fill="#e8c9a0" stroke="#a88050" stroke-width="1.5"/><path d="M128 100 L128 109 M136 100 L136 109" stroke="#a88050" stroke-width="1.5"/></g>' : ''}</svg>`;
}

// Ronnys Sprüche je Moment. Jeder Anlass (key) bekommt einen festen Spruch, der beim Neuzeichnen nicht springt.
// Innerhalb eines Moments wird erst wiederholt, wenn alle Sprüche einmal dran waren.
const LINES = {
  lobby: [
    'Meine Damen und Herren, willkommen im Raketen-Roulette. Ich bin Ronny, Ihr Croupier.',
    'Scannen Sie den Code. Das Haus wartet nicht ewig. Ich schon, ich bin eine Rakete.',
    'Bitte nehmen Sie Platz. Die Chips sind echt, die Gewinne leider nicht.',
    'Ein Handy pro Team, bitte. Ich kann nur eine Zündschnur gleichzeitig im Auge behalten.',
    'Willkommen! Smoking ist Pflicht. Für mich jedenfalls.',
  ],
  roundIntro: [
    'Die Einsätze bitte. Das Haus gewinnt immer. Fast immer.',
    'Neue Runde, neues Glück. Oder neues Unglück, wir werden sehen.',
    'Willkommen zurück am Tisch. Ich hoffe, Sie haben noch Chips.',
    'Runde läuft. Ich bin nervös. Das ist normal, ich bin voller Schwarzpulver.',
    'Frisch gemischt, frisch geputzt, frisch verzweifelt. Weiter geht’s!',
    'Auf eine Runde voller kluger Entscheidungen. Ich habe meine Zweifel.',
    'Noch ist alles möglich. Vor allem das Verlieren.',
  ],
  announce: [
    'Jetzt wird es interessant.',
    'Ich würde ja setzen. Aber ich bin nur eine Rakete.',
    'Mutig sein! Oder feige. Beides ist Unterhaltung.',
    'Diese Frage hat schon größere Teams ruiniert.',
    'Konzentration, meine Damen und Herren. Ich höre Ihr Gehirn knistern.',
    'Keine Panik. Panik ist mein Job.',
    'Raten ist erlaubt. Gewinnen auch, aber selten.',
    'Ich habe die Antwort. Ich verrate sie nur nicht. Professionelle Ehre.',
    'Wer jetzt zögert, zahlt später.',
    'Die Lösung ist näher, als Sie denken. Oder weiter. Eins von beiden.',
    'Atmen Sie durch. Ich kann das nicht, ich habe keine Lunge.',
    'Ich sehe Hoffnung in Ihren Augen. Wie niedlich.',
    'Das Haus ist gespannt. Das Haus bin ich.',
    'Ein kluger Kopf, ein ruhiges Händchen, und schon ist es zu spät.',
    'Bitte keine Absprachen mit dem Nachbartisch. Außer sie sind lustig.',
    'Ich habe heute schon drei Teams weinen sehen. Seien Sie das vierte!',
    'Glück ist, wenn Vorbereitung auf Zufall trifft. Sie haben sich nicht vorbereitet.',
    'Das war leicht, sagen nachher immer alle.',
    'Ich zähle bis drei. Dann zähle ich weiter, ich bin eine Silvesterrakete.',
    'Augen auf den Beamer, Finger aufs Handy, Herz in die Hose.',
  ],
  bet: [
    'Rien ne va plus … gleich.',
    'Alles auf eine Karte? Wie elegant.',
    'Ein kleiner Einsatz hat noch niemandem geschadet. Ein großer schon.',
    'Setzen Sie mit Stil. Verlieren können Sie dann immer noch.',
    'Ich sehe zitternde Finger. Das gefällt dem Jackpot.',
    'Wetten Sie auf die anderen. Die freuen sich bestimmt.',
    'Wer nichts setzt, verliert nichts. Und gewinnt auch nichts. Langweilig.',
    'Der Jackpot hat Hunger. Füttern Sie ihn.',
    'Bluffen am Handy bringt nichts, aber es sieht cool aus.',
    'Kalkuliertes Risiko, meine Damen und Herren. Oder einfach Risiko.',
    'Ihre Chips sehen einsam aus. Schicken Sie sie auf Reisen.',
    'Ich würde ja alles setzen. Deshalb bin ich Croupier und kein Spieler.',
  ],
  roundEnd: [
    'Der Jackpot wächst. Ich mag das.',
    'Zwischenstand! Manche sollten ihre Strategie überdenken.',
    'Applaus für die Führenden. Und Mitleid für den Rest.',
    'Kurze Pause. Holen Sie sich ein Getränk. Sie werden es brauchen.',
    'Die Tabelle lügt nicht. Sie ist nur gemein.',
    'Noch ist nichts entschieden. Außer bei manchen Teams.',
  ],
  end: [
    'Das war es, meine Damen und Herren. Prosit Neujahr!',
    'Ein Hoch auf die Sieger. Die Verlierer zahlen die nächste Runde.',
    'Danke fürs Spielen. Ich gehe jetzt in die Luft. Wörtlich.',
  ],
};
const lineMemo = new Map();
const lineNext = {};
export function ronnyLine(moment, key = 0) {
  const list = LINES[moment] || LINES.announce;
  const k = `${moment}/${key}`;
  if (!lineMemo.has(k)) {
    // Feste, gemischte Reihenfolge pro Moment (Schrittweite teilerfremd zur Länge)
    const n = list.length;
    const i = lineNext[moment] = (lineNext[moment] ?? Math.abs(Number(key) || 0)) + 1;
    let step = 7; while (n % step === 0) step += 1;
    lineMemo.set(k, list[(i * step) % n]);
  }
  return lineMemo.get(k);
}
export const ronnyLineCount = () => Object.values(LINES).reduce((s, l) => s + l.length, 0);

// Goldene Funken um ein Element (Container braucht position:relative)
export function sparks(n = 14, radius = 120) {
  let h = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = radius + (i % 3) * 30;
    h += `<span class="spark" aria-hidden="true" style="--dx:${Math.round(Math.cos(a) * r)}px;--dy:${Math.round(Math.sin(a) * r * 0.7)}px;background:${i % 3 ? '#d4af37' : '#f5efe0'};animation-delay:${(i % 4) * 0.05}s"></span>`;
  }
  return h;
}

// Animation nur beim ersten Zeichnen eines Moments abspielen (die Ansichten zeichnen bei jedem Update neu)
const played = new Set();
// Nach einem Sprung (Entwickler-Werkzeuge) sollen alle Animationen wieder abspielen
export function resetOnce() { played.clear(); since.clear(); }
// Wie once(), aber robust gegen Neuzeichnen: Kommt während der Animation ein neuer Zustand, läuft sie
// am neu gezeichneten Element an derselben Stelle weiter (negative animation-delay), statt abzubrechen.
// Gibt Klasse und Style-Attribut zurück, z. B. class="card ${a.cls}" ${a.style}.
const since = new Map();
export function onceAnim(key, cls, ms) {
  const now = performance.now();
  if (!since.has(key)) since.set(key, now);
  const t = now - since.get(key);
  return t < ms ? { cls, style: `style="animation-delay:-${Math.round(t)}ms"` } : { cls: '', style: '' };
}
export function once(key, cls) {
  if (played.has(key)) return '';
  played.add(key);
  return cls;
}

// Chipturm für Töpfe (Höher oder tiefer): wächst mit dem Topf, in den Farben des Team-Chips.
// pot 20 → 3 Chips, jede ×1,5 zwei Chips mehr. grown = Chips, die gerade neu dazukommen (fallen rein).
export function towerDiscs(pot) {
  if (!pot || pot <= 0) return 0;
  return Math.max(1, Math.min(16, Math.round(3 + 2 * Math.log(pot / 20) / Math.log(1.5))));
}
// falling: Turm fliegt auseinander (Topf verloren), empty: nur noch der leere Teller
// Wie der Turm eines Teams gerade aussehen soll (gleich auf Beamer und Handy)
export function towerFor(team, ch, slotKey, opts = {}) {
  const id = team.id;
  const s = ch.status[id];
  const pot = ch.pots[id];
  const last = ch.phase !== 'guess' ? ch.last : null;
  const key = `tower/${slotKey}/${ch.link}/${id}`;
  if (s === 'lost') {
    // Beim ersten Zeichnen nach dem Verlust fliegt der Turm auseinander, danach bleibt der leere Teller
    const falling = !!(last && last.correct[id] === false && once(key, 'x'));
    return chipTower(team, pot, { ...opts, falling, empty: !falling });
  }
  const grew = last && last.correct[id] === true && s !== 'cashed';
  const grown = grew && once(key, 'x') ? towerDiscs(pot) - towerDiscs(Math.round(pot / 1.5)) : 0;
  return chipTower(team, pot, { ...opts, grown, cls: s === 'cashed' ? 'cashed' : '' });
}

export function chipTower(team, pot, { width = 48, disc = 7, grown = 0, cls = '', falling = false, empty = false } = {}) {
  const s = chipStyle(team);
  const n = empty ? 0 : towerDiscs(pot);
  const H = 16 * disc + disc; // feste Höhe, damit nichts springt
  const ry = disc * 0.45;
  let g = '';
  for (let i = 0; i < n; i++) {
    const y = H - (i + 1) * disc - ry;
    const isNew = i >= n - grown;
    // Streifen am Rand wie beim Pokerchip
    const stripes = [0.12, 0.38, 0.62, 0.88].map((f) => `<rect x="${f * width - width * 0.05}" y="${ry}" width="${width * 0.1}" height="${disc - 1}" fill="${s.stripe}"/>`).join('');
    const anim = falling ? `tfly${i % 3}` : isNew ? 'tnew' : '';
    const delay = falling ? (n - i) * 0.05 : isNew ? (i - (n - grown)) * 0.12 : 0;
    g += `<g transform="translate(0 ${y})"><g class="${anim}" style="animation-delay:${delay}s">
      <rect x="0" y="${ry}" width="${width}" height="${disc - 1}" rx="2" fill="${s.base}"/>${stripes}
      <ellipse cx="${width / 2}" cy="${ry}" rx="${width / 2}" ry="${ry}" fill="${s.base}" stroke="${s.stripe}" stroke-width="1"/></g></g>`;
  }
  if (!n) g = `<ellipse cx="${width / 2}" cy="${H - ry - 1}" rx="${width / 2}" ry="${ry}" fill="none" stroke="${s.stripe}" stroke-opacity=".4" stroke-dasharray="3 3"/>`;
  return `<svg class="tower ${cls}" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" style="overflow:visible;flex:none" aria-hidden="true">${g}</svg>`;
}

// Böller für die Zündschnur. Die Lunte wird über data-fuse-start/-max in net.js heruntergebrannt.
export function boeller(size = 220, f = null) {
  const data = f ? `data-fuse-start="${f.startedAt}" data-fuse-end="${f.burnUntil}"` : '';
  return `<div ${data} style="width:${size}px;height:${size}px;flex:none;position:relative">
    <svg class="boeller-pulse" width="${size}" height="${size}" viewBox="0 0 200 200" role="img" aria-label="Böller" style="overflow:visible;transform-origin:50% 70%">
      <path class="lunte" style="visibility:hidden" d="M100 62 C100 40 116 30 132 30 C150 30 160 18 158 4" fill="none" stroke="#c9b48a" stroke-width="5" stroke-linecap="round"/>
      <g class="lunte-spark" style="visibility:hidden" transform="translate(158 4)"><g class="fuse-spark"><circle r="9" fill="#f5c542"/><circle r="4" fill="#fff"/>
        <path d="M0 -18 L1 -8 M17 -2 L8 -1 M12 13 L5 6 M-14 -12 L-6 -5 M-14 9 L-6 4" stroke="#f5c542" stroke-width="3" stroke-linecap="round"/></g></g>
      <rect x="62" y="60" width="76" height="132" rx="8" fill="#9e1b2a" stroke="#d4af37" stroke-width="3"/>
      <rect x="62" y="60" width="76" height="14" rx="6" fill="#d4af37"/>
      <rect x="62" y="178" width="76" height="14" rx="6" fill="#d4af37"/>
      <rect x="62" y="104" width="76" height="44" fill="#f5efe0"/>
      <text x="100" y="134" text-anchor="middle" font-family="Limelight, serif" font-size="22" fill="#9e1b2a">BUMM</text>
      <rect x="72" y="80" width="8" height="92" rx="4" fill="#f5efe0" opacity=".18"/></svg></div>`;
}

// Feuerwerk beim Knall (statische Strahlen, Animation über .anim-burst)
export function firework(size = 260, colors = ['#d4af37', '#e8a33d', '#f5efe0', '#c4485a']) {
  let rays = '';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r1 = 30, r2 = 90 + (i % 3) * 14;
    rays += `<line x1="${100 + r1 * Math.cos(a)}" y1="${100 + r1 * Math.sin(a)}" x2="${100 + r2 * Math.cos(a)}" y2="${100 + r2 * Math.sin(a)}" stroke="${colors[i % colors.length]}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${100 + (r2 + 10) * Math.cos(a)}" cy="${100 + (r2 + 10) * Math.sin(a)}" r="5" fill="${colors[(i + 1) % colors.length]}"/>`;
  }
  return `<svg class="anim-burst" width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true" style="overflow:visible;position:absolute;left:50%;top:50%;margin:-${size / 2}px 0 0 -${size / 2}px;pointer-events:none">${rays}</svg>`;
}

// ---------- Raketen-Roulette ----------
const R_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const R_WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const rColor = (n) => (n === 0 ? 'green' : R_RED.has(n) ? 'red' : 'black');
export const R_FILL = { red: '#9e1b2a', black: '#151519', green: '#0f5132' };
const R_LABELS = { red: 'Rot', black: 'Schwarz', even: 'Gerade', odd: 'Ungerade', low: '1–18', high: '19–36', d1: '1–12', d2: '13–24', d3: '25–36' };
export const rLabel = (key) => (key.startsWith('n:') ? key.slice(2) : R_LABELS[key] || key);
export const rDescribe = (n) => (n === 0 ? 'Null' : `${rColor(n) === 'red' ? 'Rot' : 'Schwarz'} · ${n % 2 ? 'Ungerade' : 'Gerade'}`);

// Rad mit Raketen-Zeiger. angle = aktuelle Drehung; spinFrom gesetzt → dreht animiert von dort
export function wheelAngle(index) {
  const step = 360 / 37;
  return -(index * step + step / 2);
}
export function rouletteWheel(size, angle, { spin = false, seconds = 7 } = {}) {
  const step = 360 / 37;
  const c = 200, R = 190, r = 140;
  const pt = (rad, a) => { const t = (a - 90) * Math.PI / 180; return `${(c + rad * Math.cos(t)).toFixed(2)} ${(c + rad * Math.sin(t)).toFixed(2)}`; };
  const segs = R_WHEEL.map((n, i) => {
    const a0 = i * step, a1 = (i + 1) * step, am = a0 + step / 2;
    const tp = pt(165, am).split(' ');
    return `<path d="M ${pt(r, a0)} L ${pt(R, a0)} A ${R} ${R} 0 0 1 ${pt(R, a1)} L ${pt(r, a1)} A ${r} ${r} 0 0 0 ${pt(r, a0)} Z" fill="${R_FILL[rColor(n)]}" stroke="#d4af37" stroke-width="1"/>
      <text x="${tp[0]}" y="${tp[1]}" transform="rotate(${am} ${tp[0]} ${tp[1]})" fill="#f5efe0" font-size="15" font-weight="700" text-anchor="middle" dominant-baseline="central" font-family="Josefin Sans, sans-serif">${n}</text>`;
  }).join('');
  const style = `transform:rotate(${angle}deg);` + (spin ? `--to:${angle}deg;animation:wheelspin ${seconds - 0.5}s cubic-bezier(.12,.6,.18,1) both` : '');
  return `<div style="position:relative;width:${size}px;height:${size}px;flex:none">
    <svg width="${size}" height="${size}" viewBox="0 0 400 400" style="position:absolute;inset:0"><circle cx="200" cy="200" r="198" fill="#2a1d0e" stroke="#d4af37" stroke-width="4"/>
      <g class="wheel" style="transform-origin:200px 200px;${style}">${segs}
        <circle cx="200" cy="200" r="138" fill="#0f5132" stroke="#d4af37" stroke-width="3"/>
        <circle cx="200" cy="200" r="100" fill="none" stroke="#d4af37" stroke-opacity=".5" stroke-width="2"/>
        ${[0, 45, 90, 135].map((a) => `<rect x="196" y="70" width="8" height="260" rx="4" fill="#d4af37" transform="rotate(${a} 200 200)"/>`).join('')}
        <circle cx="200" cy="200" r="24" fill="#d4af37"/></g></svg>
    <svg width="${size * 0.09}" height="${size * 0.135}" viewBox="0 0 40 60" style="position:absolute;left:50%;top:${-size * 0.115}px;transform:translateX(-50%);filter:drop-shadow(0 3px 3px rgba(0,0,0,.5))">
      <path d="M20 58 L8 30 C6 16 12 6 20 2 C28 6 34 16 32 30 Z" fill="#f5efe0" stroke="#d4af37" stroke-width="2"/>
      <path d="M20 2 C25 6 28 10 29 15 L11 15 C12 10 15 6 20 2Z" fill="#7a1f2b"/><circle cx="20" cy="26" r="4" fill="#1d4e89"/></svg></div>`;
}

// ---------- Schwarzmarkt ----------
export const ITEM_INFO = {
  spy: { icon: '🕵️', label: 'Spion', kind: 'Info', text: 'Seht die eingeloggte Antwort oder den Einsatz eines Teams.', target: true },
  fifty: { icon: '½', label: '50:50', kind: 'Hilfe', text: 'Zwei falsche Antworten verschwinden.' },
  plus: { icon: '⏱️', label: 'Zeitplus', kind: 'Hilfe', text: '+10 Sekunden für euch.' },
  second: { icon: '🔁', label: 'Zweite Chance', kind: 'Hilfe', text: 'Speed-Trivia-Antwort nach der Abgabe nochmal ändern.' },
  angel: { icon: '😇', label: 'Schutzengel', kind: 'Abwehr', text: 'Der nächste verlorene Einsatz kommt zurück.', passive: true },
  // Spiegel-Emoji fehlt auf manchen Systemen (z. B. Windows 10), deshalb gezeichnet
  mirror: { icon: '<svg width="1em" height="1em" viewBox="0 0 40 40" style="vertical-align:middle"><ellipse cx="20" cy="15" rx="12" ry="13" fill="#bcd7e6" stroke="#d4af37" stroke-width="4"/><path d="M14 9 Q17 5 22 6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="17" y="27" width="6" height="12" rx="3" fill="#d4af37"/></svg>', label: 'Spiegel', kind: 'Abwehr', text: 'Die nächste Sabotage gegen euch trifft den Absender.', passive: true },
  timeThief: { icon: '⌛', label: 'Zeitdieb', kind: 'Sabotage', text: 'Ziel hat bei der nächsten Frage 10 s weniger.', target: true },
  fog: { icon: '💨', label: 'Nebelbombe', kind: 'Sabotage', text: 'Beim Ziel ist die nächste Frage 5 s verschwommen.', target: true },
  jelly: { icon: '🍮', label: 'Wackelpudding', kind: 'Sabotage', text: 'Beim Ziel springen die Antwortknöpfe herum.', target: true },
  scratch: { icon: '🎟️', label: 'Rubbellos', kind: 'Sabotage', text: 'Beim Ziel muss die nächste Frage freigerubbelt werden.', target: true },
  pickpocket: { icon: '🧤', label: 'Taschendieb', kind: 'Sabotage', text: 'Klaut sofort 10 % der Chips eines Teams.', target: true },
};

// Mörser: Rohr aus dunklem Metall mit Goldringen auf einem Holzbock, Teamband mit Chip-Wappen
export function mortarSvg(t, size = 96) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">
    <path d="M14 96 L26 70 L74 70 L86 96 Z" fill="#5a3d20" stroke="#d4af37" stroke-width="2"/><rect x="10" y="92" width="80" height="6" rx="2" fill="#3a2612"/>
    <g transform="rotate(-8 50 60)">
      <path d="M32 74 L36 14 L64 14 L68 74 Z" fill="#2c2f38" stroke="#0b0b0d" stroke-width="2"/>
      <path d="M38 18 L40 70" stroke="#4a4f5c" stroke-width="4"/>
      <rect x="31" y="10" width="38" height="8" rx="3" fill="#d4af37"/><ellipse cx="50" cy="10" rx="17" ry="4" fill="#0b0b0d" stroke="#d4af37" stroke-width="2"/>
      <rect x="33" y="34" width="34" height="16" fill="${t.color}" stroke="#d4af37" stroke-width="2"/>
      <circle cx="50" cy="42" r="6" fill="#f5efe0" stroke="#d4af37" stroke-width="1.5"/>
      <rect x="32" y="64" width="36" height="6" rx="2" fill="#d4af37"/></g></svg>`;
}

