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

// Ronny Rakete als Croupier
export function ronny(height = 240, extraClass = 'ronny-bob') {
  const w = Math.round(height * 220 / 310);
  return `<svg class="${extraClass}" width="${w}" height="${height}" viewBox="0 0 220 310" role="img" aria-label="Ronny Rakete" style="overflow:visible;flex:none">
    <path class="ronny-flame" d="M92 272 Q110 318 128 272 Q120 292 110 298 Q100 292 92 272Z" fill="#e8a33d"/>
    <path d="M62 196 L28 262 L72 250Z" fill="#d4af37"/><path d="M158 196 L192 262 L148 250Z" fill="#d4af37"/>
    <path d="M110 18 C152 58 166 122 160 200 L156 262 L64 262 L60 200 C54 122 68 58 110 18Z" fill="#f5efe0"/>
    <path d="M110 18 C130 38 142 58 148 80 L72 80 C78 58 90 38 110 18Z" fill="#7a1f2b"/>
    <path d="M66 82 L154 82 L170 98 L50 98Z" fill="#0f5132"/>
    <ellipse cx="92" cy="124" rx="9" ry="11" fill="#0b0b0d"/><ellipse cx="128" cy="124" rx="9" ry="11" fill="#0b0b0d"/>
    <circle cx="95" cy="120" r="3" fill="#fff"/><circle cx="131" cy="120" r="3" fill="#fff"/>
    <path d="M90 148 Q110 136 130 148 Q118 156 110 148 Q102 156 90 148Z" fill="#4a2c17"/>
    <path d="M61 180 L110 232 L159 180 L156 262 L64 262Z" fill="#151519"/>
    <path d="M90 180 L110 232 L130 180Z" fill="#f5efe0"/>
    <path d="M94 176 L110 186 L126 176 L126 196 L110 186 L94 196Z" fill="#7a1f2b"/>
    <circle cx="110" cy="208" r="3" fill="#d4af37"/><circle cx="110" cy="221" r="3" fill="#d4af37"/>
    <rect x="80" y="262" width="60" height="14" rx="3" fill="#8a8a8a"/></svg>`;
}

// Ronnys Sprüche je Moment. Auswahl ist pro Runde/Frage fest, damit sie beim Neuzeichnen nicht springt.
const LINES = {
  lobby: ['Meine Damen und Herren, willkommen im Raketen-Roulette. Ich bin Ronny, Ihr Croupier.', 'Scannen Sie den Code. Das Haus wartet nicht ewig. Ich schon, ich bin eine Rakete.'],
  roundIntro: ['Die Einsätze bitte. Das Haus gewinnt immer. Fast immer.', 'Neue Runde, neues Glück. Oder neues Unglück, wir werden sehen.', 'Willkommen zurück am Tisch. Ich hoffe, Sie haben noch Chips.'],
  announce: ['Jetzt wird es interessant.', 'Ich würde ja setzen. Aber ich bin nur eine Rakete.', 'Mutig sein! Oder feige. Beides ist Unterhaltung.'],
  bet: ['Rien ne va plus … gleich.', 'Alles auf eine Karte? Wie elegant.', 'Ein kleiner Einsatz hat noch niemandem geschadet. Ein großer schon.'],
  roundEnd: ['Der Jackpot wächst. Ich mag das.', 'Zwischenstand! Manche sollten ihre Strategie überdenken.', 'Applaus für die Führenden. Und Mitleid für den Rest.'],
  end: ['Das war es, meine Damen und Herren. Prosit Neujahr!', 'Ein Hoch auf die Sieger. Die Verlierer zahlen die nächste Runde.'],
};
export function ronnyLine(moment, seed = 0) {
  const list = LINES[moment] || LINES.announce;
  return list[Math.abs(seed) % list.length];
}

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

// Bombe für die Zündschnur, Lunte mit Funken
export function bomb(size = 220, extraClass = 'bomb-tick') {
  return `<svg class="${extraClass}" width="${size}" height="${size}" viewBox="0 0 200 200" role="img" aria-label="Bombe" style="overflow:visible;flex:none">
    <path d="M128 52 Q150 20 176 26" fill="none" stroke="#c9b48a" stroke-width="6" stroke-linecap="round"/>
    <g class="fuse-spark"><circle cx="178" cy="25" r="9" fill="#f5c542"/><circle cx="178" cy="25" r="4" fill="#fff"/>
      <path d="M178 6 L180 18 M196 24 L186 25 M190 40 L183 31 M164 12 L172 19" stroke="#f5c542" stroke-width="3" stroke-linecap="round"/></g>
    <rect x="104" y="44" width="34" height="24" rx="4" transform="rotate(35 121 56)" fill="#3a3a40" stroke="#d4af37" stroke-width="2"/>
    <circle cx="92" cy="118" r="70" fill="#151519" stroke="#d4af37" stroke-width="3"/>
    <ellipse cx="66" cy="90" rx="18" ry="11" transform="rotate(-35 66 90)" fill="#f5efe0" opacity=".18"/></svg>`;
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
