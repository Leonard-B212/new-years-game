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
