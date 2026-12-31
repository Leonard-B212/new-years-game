// WebSocket-Verbindung mit automatischem Wiederverbinden.
// Jede Ansicht bekommt nach jeder Änderung den kompletten Zustand und zeichnet daraus neu.
export function connect(role, { onOpen, onMessage, onStatus } = {}) {
  let ws = null;
  let delay = 500;
  const queue = [];

  function open() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws?role=${role}`);
    ws.onopen = () => {
      delay = 500;
      onStatus && onStatus(true);
      onOpen && onOpen();
      while (queue.length) ws.send(queue.shift());
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.t === 'state') {
        pausedAt = (msg.state && msg.state.game && msg.state.game.paused) || null;
        document.body.classList.toggle('paused', !!pausedAt);
      }
      onMessage && onMessage(msg);
    };
    ws.onclose = () => {
      onStatus && onStatus(false);
      setTimeout(open, delay);
      delay = Math.min(delay * 2, 5000);
    };
  }

  // Handy aus dem Standby zurück: sofort neu verbinden statt auf den Backoff zu warten.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws && ws.readyState > 1) { delay = 0; open(); }
  });

  open();
  return {
    send(msg) {
      const s = JSON.stringify(msg);
      if (ws && ws.readyState === 1) ws.send(s); else queue.push(s);
    },
  };
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Uhr und Countdowns ----------
// Der Server schickt seine Uhrzeit mit, damit Countdowns auf allen Geräten gleich laufen.
let clockOffset = 0;
export function syncClock(serverNow) { if (serverNow) clockOffset = serverNow - Date.now(); }
export const serverNow = () => Date.now() + clockOffset;
// Pause: alle Countdowns bleiben auf dem Stand des Pausenbeginns stehen
let pausedAt = null;
export const isPaused = () => !!pausedAt;
const clockNow = () => pausedAt || serverNow();
export function secondsLeft(deadline) {
  return deadline ? Math.max(0, Math.ceil((deadline - clockNow()) / 1000)) : null;
}
// Alle Elemente mit data-deadline zeigen die Restsekunden
setInterval(() => {
  document.querySelectorAll('[data-deadline]').forEach((el) => {
    const s = secondsLeft(Number(el.dataset.deadline));
    el.textContent = s;
    el.classList.toggle('hot', s <= 5);
  });
  updateFuses();
}, 250);

// Zündschnur: Lunte brennt herunter, Böller pulsiert in Stufen schneller (nur ungefähr, der Knall bleibt geheim).
// Wird auch direkt nach jedem Neuzeichnen aufgerufen, damit die Lunte nie kurz in voller Länge auftaucht.
export function updateFuses(root = document) {
  root.querySelectorAll('[data-fuse-start]').forEach((el) => {
    const start = Number(el.dataset.fuseStart);
    const end = Number(el.dataset.fuseEnd);
    const p = Math.min(1, Math.max(0, (clockNow() - start) / Math.max(1, end - start)));
    const lunte = el.querySelector('.lunte');
    const spark = el.querySelector('.lunte-spark');
    if (lunte && spark) {
      const len = lunte.getTotalLength();
      const left = Math.max(2, len * (1 - p));
      lunte.style.strokeDasharray = `${left} ${len}`;
      const pt = lunte.getPointAtLength(left);
      spark.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
      lunte.style.visibility = spark.style.visibility = 'visible';
    }
    // Stufen statt fließend: eine laufende Animation wird so nur selten umgestellt
    const stage = p < 0.5 ? 0 : p < 0.72 ? 1 : p < 0.86 ? 2 : 3;
    const pulse = el.querySelector('.boeller-pulse');
    if (pulse && pulse.dataset.stage !== String(stage)) {
      pulse.dataset.stage = String(stage);
      pulse.style.animationDuration = ['0.9s', '0.6s', '0.4s', '0.22s'][stage];
    }
  });
}

// ---------- Formatierung ----------
export const fmt = (n) => Number(n).toLocaleString('de-DE');
// Jahreszahlen ohne Tausenderpunkt (2014 statt 2.014)
export const fmtNum = (n, year) => (year ? String(n) : fmt(n));
export const signed = (n) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Antwort eines Teams lesbar machen (für Auflösung)
export function formatAnswer(game, value) {
  if (value === null || value === undefined) return '–';
  const q = game.question || {};
  switch (game.type) {
    case 'trivia': return `${LETTERS[value]}: ${q.options ? q.options[value] : ''}`;
    case 'estimate': return `${fmtNum(value, q.year)} ${q.unit || ''}`.trim();
    case 'timeline': return q.months ? q.months[value - 1] : value;
    case 'sort': {
      const sol = game.result && game.result.solution;
      return sol ? value.map((i) => sol.items[i]).join(' → ') : '';
    }
    default: return String(value);
  }
}

// Aufschlüsselung eines Ergebnisses als Plus/Minus-Zeilen.
// Die Summe aller Zeilen ist delta (Kontostand nachher minus vorher).
export function breakdown(r) {
  const lines = [];
  const add = (label, value, short) => { if (value) lines.push({ label, short: short || label, value, text: signed(value), tone: value > 0 ? 'plus' : 'minus' }); };
  add('Antwort', r.base || 0);
  if (r.angel) add('Schutzengel', r.angel);
  if (r.house) add('Aufs Haus', r.house);
  const stake = r.folded || r.bet || 0;
  add('Einsatz', -stake);
  if (r.insured) add('Versicherung', r.insured);
  if (r.folded) add('Ausgestiegen, Hälfte zurück', Math.floor(r.folded / 2), 'Ausgestiegen');
  else add('Gewinn aus Wette', r.returned || 0, 'Gewinn');
  if (r.side) {
    add('Seitenwette Einsatz', -r.side.amount, 'Seitenwette');
    add('Seitenwette gewonnen', r.side.payout, 'Seitenwette Gewinn');
    if (r.side.insured) add('Versicherung', r.side.insured);
  }
  return { lines };
}
