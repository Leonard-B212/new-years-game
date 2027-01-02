// Theme „Raketen-Roulette“: Figur und thematische Bilder. Alles hier kann ein anderes Theme ersetzen.
// Exporte (von den Ansichten genutzt): host, LINES, fuseItem, wheelPointer, launcher, projectile, backdrop.
import { t as txt } from '/shared/text.js';
import { firework } from '/shared/ui.js';

// Die Figur: Ronny Rakete als Croupier. Spitze, Kragen und Smoking sind auf die Rumpfform zugeschnitten,
// die goldene Kontur hält ihn auf dem grünen Filz sichtbar.
// Optionen:
//   boss     rote Augen und böse Augenbrauen
//   dealer   Nicht-Ronny: Hut, Scherzbrille mit Nase, Riesenschnauzer
//   morph    Verwandlung: Brille weg, der Schnauzer wandert hoch und wird zu Augenbrauen (animiert)
//   damage   0–2: Rauch und schiefe Fliege, dann Schweiß und stotternde Flamme
//   sack     Jackpot-Sack auf dem Rücken
//   plaster  Pflaster nach dem Finale
let hostId = 0;
export function host(height = 240, extraClass = 'host-bob', { boss = false, dealer = false, morph = false, damage = 0, sack = false, plaster = false, disguiseOnly = false, shop = null } = {}) {
  const w = Math.round(height * 220 / 310);
  if (disguiseOnly) {
    // Nur Hut, Brille und Nase (fliegen bei der Enttarnung weg)
    return `<svg width="${w}" height="${height}" viewBox="0 0 220 310" style="overflow:visible;flex:none">
      <path d="M58 64 L162 64 L150 40 C140 24 80 24 70 40 Z" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/><rect x="40" y="60" width="140" height="10" rx="5" fill="#2a2a30" stroke="#d4af37" stroke-width="2"/>
      <circle cx="92" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/><circle cx="128" cy="124" r="17" fill="none" stroke="#0b0b0d" stroke-width="6"/>
      <path d="M109 124 L111 124" stroke="#0b0b0d" stroke-width="6"/><path d="M110 128 C102 146 104 150 112 150 C118 150 118 146 110 128Z" fill="#e0a98a" stroke="#8a5a40" stroke-width="2"/></svg>`;
  }
  const id = `hostbody${++hostId}`;
  const body = 'M110 16 C150 50 166 110 162 196 L158 262 L62 262 L58 196 C54 110 70 50 110 16Z';
  const red = boss || morph;
  const bars = (list) => list.map(([x, y]) => `<g><rect x="${x}" y="${y}" width="60" height="20" rx="3" fill="#f5efe0" stroke="#d4af37" stroke-width="1.5"/>
    <rect x="${x + 6}" y="${y + 6}" width="8" height="8" rx="2" fill="#7a1f2b"/><rect x="${x + 18}" y="${y + 8}" width="22" height="4" rx="2" fill="#151519" opacity=".7"/>
    <rect x="${x + 46}" y="${y + 6}" width="9" height="8" rx="2" fill="#7a1f2b" opacity=".8"/></g>`).join('');
  const bigStache = 'M72 156 C84 144 100 150 110 156 C120 150 136 144 148 156 C140 172 122 166 110 162 C98 166 80 172 72 156Z';
  return `<svg class="${extraClass}" width="${w}" height="${height}" viewBox="0 0 220 310" role="img" aria-label="${txt('host.fullName')}" style="overflow:visible;flex:none">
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
    <g class="${red || dealer ? '' : 'host-eyes'}"><!-- Augen: blinzeln und umschauen (Lebenszeichen auf dem Beamer) -->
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

// Sprüche der Figur je Moment (shared/ui.js hostLine wählt daraus)
export const LINES = {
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

// Gegenstand der Zündschnur: der Böller. Vertrag mit net.js (updateFuses): data-fuse-start/-end am äußeren Element,
// darin .lunte (Pfad, brennt herunter), .lunte-spark (Funke am Ende der Lunte) und .fuse-pulse (tickt schneller).
export function fuseItem(size = 220, f = null) {
  const data = f ? `data-fuse-start="${f.startedAt}" data-fuse-end="${f.burnUntil}"` : '';
  return `<div ${data} style="width:${size}px;height:${size}px;flex:none;position:relative">
    <svg class="fuse-pulse" width="${size}" height="${size}" viewBox="0 0 200 200" role="img" aria-label="${txt('fuse.item')}" style="overflow:visible;transform-origin:50% 70%">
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

// Zeiger am Roulette-Rad: eine kleine Rakete
export function wheelPointer(size) {
  return `<svg width="${size * 0.09}" height="${size * 0.135}" viewBox="0 0 40 60" style="position:absolute;left:50%;top:${-size * 0.115}px;transform:translateX(-50%);filter:drop-shadow(0 3px 3px rgba(0,0,0,.5))">
      <path d="M20 58 L8 30 C6 16 12 6 20 2 C28 6 34 16 32 30 Z" fill="#f5efe0" stroke="#d4af37" stroke-width="2"/>
      <path d="M20 2 C25 6 28 10 29 15 L11 15 C12 10 15 6 20 2Z" fill="#7a1f2b"/><circle cx="20" cy="26" r="4" fill="#1d4e89"/></svg>`;
}

// Abschussgerät im Finale (ein Team): Mörser, Rohr aus dunklem Metall mit Goldringen auf einem Holzbock, Teamband mit Chip-Wappen
export function launcher(team, size = 96) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">
    <path d="M14 96 L26 70 L74 70 L86 96 Z" fill="#5a3d20" stroke="#d4af37" stroke-width="2"/><rect x="10" y="92" width="80" height="6" rx="2" fill="#3a2612"/>
    <g transform="rotate(-8 50 60)">
      <path d="M32 74 L36 14 L64 14 L68 74 Z" fill="#2c2f38" stroke="#0b0b0d" stroke-width="2"/>
      <path d="M38 18 L40 70" stroke="#4a4f5c" stroke-width="4"/>
      <rect x="31" y="10" width="38" height="8" rx="3" fill="#d4af37"/><ellipse cx="50" cy="10" rx="17" ry="4" fill="#0b0b0d" stroke="#d4af37" stroke-width="2"/>
      <rect x="33" y="34" width="34" height="16" fill="${team.color}" stroke="#d4af37" stroke-width="2"/>
      <circle cx="50" cy="42" r="6" fill="#f5efe0" stroke="#d4af37" stroke-width="1.5"/>
      <rect x="32" y="64" width="36" height="6" rx="2" fill="#d4af37"/></g></svg>`;
}

// Geschoss im Finale: Rakete
export const projectile = (c = '#f5efe0') => `<svg width="30" height="48" viewBox="0 0 40 60"><path d="M20 2 C28 8 32 20 30 40 L10 40 C8 20 12 8 20 2Z" fill="${c}" stroke="#d4af37" stroke-width="2"/>
  <path d="M20 2 C25 6 28 10 29 15 L11 15 C12 10 15 6 20 2Z" fill="#7a1f2b"/><path d="M10 34 L3 46 L11 42Z M30 34 L37 46 L29 42Z" fill="#d4af37"/><path d="M14 42 L20 58 L26 42Z" fill="#e8a33d"/></svg>`;

function seeded(n) { let s = n * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }

// Hintergrund von Vorhang, Finale und Siegerehrung: Nachthimmel mit Mond, Stadt und Feuerwerk
export function backdrop(withFireworks = true, moonX = 640, NW = 1488, NH = 828) {
  const r = seeded(7);
  const stars = Array.from({ length: 70 }, () => `<circle cx="${(r() * NW).toFixed(0)}" cy="${(r() * NH * 0.7).toFixed(0)}" r="${(0.8 + r() * 1.8).toFixed(1)}" fill="#f5efe0" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`).join('');
  let x = 0; let city = ''; let windows = '';
  while (x < NW) {
    const w = 50 + r() * 90, hh = 60 + r() * 150;
    city += `<rect x="${x.toFixed(0)}" y="${(NH - hh).toFixed(0)}" width="${w.toFixed(0)}" height="${hh.toFixed(0)}" fill="#0a0e1c"/>`;
    for (let i = 0; i < 4; i++) if (r() < 0.6) windows += `<rect x="${(x + 8 + r() * (w - 20)).toFixed(0)}" y="${(NH - hh + 12 + r() * (hh - 40)).toFixed(0)}" width="6" height="8" fill="#e8c86a" opacity=".55"/>`;
    x += w + 4;
  }
  const fw = withFireworks ? [[0.62, 0.18, 0, '#c4485a'], [0.85, 0.3, 1.6, '#5b8fd6'], [0.06, 0.5, 3.1, '#d4af37']]
    .map(([fx, fy, d, c]) => `<div class="bgfw" style="left:${fx * NW}px;top:${fy * NH}px;animation-delay:${(d - ((performance.now() / 1000) % 4.8)).toFixed(2)}s">${firework(120, [c, '#f5efe0'])}</div>`).join('') : '';
  return `<svg class="sky" width="${NW}" height="${NH}" viewBox="0 0 ${NW} ${NH}"><defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060f"/><stop offset="1" stop-color="#16244f"/></linearGradient></defs>
    <rect width="${NW}" height="${NH}" fill="url(#skyg)"/>${stars}<circle cx="${moonX}" cy="122" r="34" fill="#f3ead2"/><circle cx="${moonX + 13}" cy="113" r="32" fill="#0b1124"/>${city}${windows}</svg>${fw}`;
}
