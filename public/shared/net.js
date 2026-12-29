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
export function secondsLeft(deadline) {
  return deadline ? Math.max(0, Math.ceil((deadline - (Date.now() + clockOffset)) / 1000)) : null;
}
// Alle Elemente mit data-deadline zeigen die Restsekunden
setInterval(() => {
  document.querySelectorAll('[data-deadline]').forEach((el) => {
    const s = secondsLeft(Number(el.dataset.deadline));
    el.textContent = s;
    el.classList.toggle('hot', s <= 5);
  });
}, 250);

// ---------- Formatierung ----------
export const fmt = (n) => Number(n).toLocaleString('de-DE');
export const signed = (n) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Antwort eines Teams lesbar machen (für Auflösung)
export function formatAnswer(game, value) {
  if (value === null || value === undefined) return '–';
  const q = game.question || {};
  switch (game.type) {
    case 'trivia': return `${LETTERS[value]}: ${q.options ? q.options[value] : ''}`;
    case 'estimate': return `${fmt(value)} ${q.unit || ''}`.trim();
    case 'timeline': return q.months ? q.months[value - 1] : value;
    case 'sort': {
      const sol = game.result && game.result.solution;
      return sol ? value.map((i) => sol.items[i]).join(' → ') : '';
    }
    default: return String(value);
  }
}

// Aufschlüsselung eines Ergebnisses: was gesetzt war, was zurückkam.
// delta ist immer netto (Kontostand nachher minus vorher), payout ist das,
// was bei der Auflösung aufs Konto fließt (Einsätze wurden vorher schon abgezogen).
export function breakdown(r) {
  const lines = [];
  if (r.base > 0) lines.push({ label: 'Antwort', value: `+${fmt(r.base)}`, tone: 'plus' });
  if (r.folded) {
    const back = Math.floor(r.folded / 2);
    lines.push({ label: `Ausgestiegen: ${fmt(r.folded)} gesetzt, ${fmt(back)} zurück`, value: signed(back - r.folded), tone: 'minus' });
  } else if (r.bet > 0) {
    const net = r.returned - r.bet;
    const label = r.returned > 0 ? `Einsatz ${fmt(r.bet)} → ${fmt(r.returned)} zurück` : `Einsatz ${fmt(r.bet)} verloren`;
    lines.push({ label, value: signed(net), tone: net > 0 ? 'plus' : net < 0 ? 'minus' : '' });
  }
  if (r.side) {
    const net = r.side.payout - r.side.amount;
    const label = r.side.win ? `Seitenwette ${fmt(r.side.amount)} → ${fmt(r.side.payout)} zurück` : `Seitenwette ${fmt(r.side.amount)} verloren`;
    lines.push({ label, value: signed(net), tone: net > 0 ? 'plus' : 'minus' });
  }
  const payout = (r.base || 0) + (r.folded ? 0 : r.returned || 0) + (r.side ? r.side.payout : 0);
  return { lines, payout };
}
