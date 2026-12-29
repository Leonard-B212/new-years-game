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
