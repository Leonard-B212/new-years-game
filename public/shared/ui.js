// Gemeinsame Bauteile: Team-Chips, Sprüche, Effekte, Roulette-Rad, Items.
// Figur und thematische Bilder kommen aus dem Theme (/theme/host.js).
import { esc } from '/shared/net.js';
import { LINES, wheelPointer } from '/theme/host.js';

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

// Sprüche der Figur je Moment (LINES aus dem Theme). Jeder Anlass (key) bekommt einen festen Spruch, der beim Neuzeichnen nicht springt.
// Innerhalb eines Moments wird erst wiederholt, wenn alle Sprüche einmal dran waren.
const lineMemo = new Map();
const lineNext = {};
export function hostLine(moment, key = 0) {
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
export const hostLineCount = () => Object.values(LINES).reduce((s, l) => s + l.length, 0);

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

// ---------- Roulette (Pause) ----------
const R_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const R_WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const rColor = (n) => (n === 0 ? 'green' : R_RED.has(n) ? 'red' : 'black');
export const R_FILL = { red: '#9e1b2a', black: '#151519', green: '#0f5132' };
const R_LABELS = { red: 'Rot', black: 'Schwarz', even: 'Gerade', odd: 'Ungerade', low: '1–18', high: '19–36', d1: '1–12', d2: '13–24', d3: '25–36' };
export const rLabel = (key) => (key.startsWith('n:') ? key.slice(2) : R_LABELS[key] || key);
export const rDescribe = (n) => (n === 0 ? 'Null' : `${rColor(n) === 'red' ? 'Rot' : 'Schwarz'} · ${n % 2 ? 'Ungerade' : 'Gerade'}`);

// Rad mit Zeiger aus dem Theme. angle = aktuelle Drehung; spinFrom gesetzt → dreht animiert von dort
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
    ${wheelPointer(size)}</div>`;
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
