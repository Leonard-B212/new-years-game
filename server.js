'use strict';
// HTTP + WebSocket-Server. Figur, Texte und Look kommen aus dem aktiven Theme (themes/<id>, game/theme.js).
// Ansichten: /screen (Beamer), /play (Team-Handys), /control (Moderator, PIN-geschützt).
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Store } = require('./game/store');
const { Engine, GameError } = require('./game/engine');
const { loadContent } = require('./game/content');
const { theme, listThemes, setTheme } = require('./game/theme');

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'state.json');
const CONTROL_PIN = process.env.CONTROL_PIN || '3040';
const PUBLIC_DIR = path.join(__dirname, 'public');
const CONTENT_FILE = process.env.CONTENT_FILE || path.join(__dirname, 'content', 'leicht.json');

if (!process.env.CONTROL_PIN) console.warn('[server] CONTROL_PIN nicht gesetzt, Standard-PIN ist 3040.');

// ---------- Beitritts-URL ----------
// PUBLIC_URL überschreibt alles (z. B. http://192.168.178.20:3000). Sonst die LAN-IP raten.
function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal);
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('100.') ? 3 : 2);
  all.sort((a, b) => rank(a.address) - rank(b.address));
  return all[0] ? all[0].address : 'localhost';
}
const BASE_URL = (process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}`).replace(/\/$/, '');
const JOIN_URL = `${BASE_URL}/play`;

// ---------- Statische Dateien ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};
const ROUTES = { '/screen': 'screen/index.html', '/play': 'play/index.html', '/control': 'control/index.html' };

function sendFile(res, rel, base = PUBLIC_DIR) {
  const file = path.join(base, rel);
  if (!file.startsWith(base + path.sep)) return notFound(res);
  fs.readFile(file, (err, buf) => {
    if (err) return notFound(res);
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    // Seiten tragen den App-Namen des Themes (Tab-Titel, Name auf dem Home-Bildschirm)
    res.end(ext === '.html' ? themeHtml(buf.toString('utf8')) : buf);
  });
}
function sendText(res, type, body) { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(body); }
function notFound(res) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Nicht gefunden'); }

// ---------- Theme ----------
// /theme/… liefert Dateien aus themes/<aktiv>/, /theme/texts.js die Texte als ES-Modul.
const themeHtml = (html) => { const th = theme(); return html.replaceAll('%APP_NAME%', th.name).replaceAll('%APP_SHORT%', th.shortName).replaceAll('%APP_SCREEN%', th.screenName || th.shortName).replaceAll('%APP_COLOR%', th.appColor || '#000000'); };
function manifest(screen) {
  const th = theme();
  const icons = [192, 512].map((n) => ({ src: `/theme/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' }));
  return JSON.stringify(screen
    ? { name: `${th.name} · Beamer`, short_name: th.screenName || th.shortName, start_url: '/screen', scope: '/screen', display: 'fullscreen', orientation: 'landscape', background_color: '#000000', theme_color: '#000000', icons }
    : { name: th.name, short_name: th.shortName, start_url: '/play', scope: '/', display: 'standalone', orientation: 'portrait', background_color: th.appColor || '#000000', theme_color: th.appColor || '#000000', icons }, null, 2);
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/$/, '') || '/';
  if (p === '/') { res.writeHead(302, { Location: '/screen' }); return res.end(); }
  if (ROUTES[p]) return sendFile(res, ROUTES[p]);
  if (p === '/qr.svg') {
    const svg = await QRCode.toString(JOIN_URL, { type: 'svg', margin: 1, color: { dark: '#0b0614', light: '#ffffff' } });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
    return res.end(svg);
  }
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (p === '/manifest.webmanifest' || p === '/screen.webmanifest') return sendText(res, TYPES['.webmanifest'], manifest(p === '/screen.webmanifest'));
  if (p === '/theme/texts.js') {
    const th = theme();
    return sendText(res, TYPES['.js'], `export const THEME = ${JSON.stringify({ id: th.id, name: th.name, shortName: th.shortName })};\nexport const TEXTS = ${JSON.stringify(th.texts)};\n`);
  }
  if (p.startsWith('/theme/')) return sendFile(res, decodeURIComponent(p.slice('/theme/'.length)), theme().dir);
  return sendFile(res, decodeURIComponent(p.slice(1)));
});

// ---------- WebSocket ----------
const clients = new Set(); // { ws, role, teamId, authed }
const store = new Store(DATA_FILE);
// Fragen-Kataloge: alle .json im Ordner der Startdatei, in der Lobby umschaltbar (z. B. leicht.json ↔ schwer.json).
// tutorial.json ist fest verdrahtet: Sie läuft nur über „Probe starten“ und steht nicht in der Katalog-Liste.
const CONTENT_DIR = path.dirname(CONTENT_FILE);
const TUTORIAL = 'tutorial.json';
const allJson = () => fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.json')).sort();
// Reihenfolge in der Lobby: nach Schwierigkeit, unbekannte Kataloge alphabetisch dahinter
const LEVELS = ['leicht', 'mittel-leicht', 'mittel', 'mittel-schwer', 'schwer'].map((n) => `${n}.json`);
const rankOf = (f) => (LEVELS.includes(f) ? LEVELS.indexOf(f) : LEVELS.length);
const contentFiles = () => allJson().filter((f) => f !== TUTORIAL).sort((a, b) => rankOf(a) - rankOf(b) || a.localeCompare(b));
function readContent(file) {
  const c = loadContent(path.join(CONTENT_DIR, file));
  if (process.env.NO_EVENTS) c.settings.events = false; // für automatische Tests: keine Zufallsereignisse
  return c;
}
const startFile = path.basename(CONTENT_FILE);
const engine = new Engine(store, readContent(startFile), () => broadcast());
let currentFile = startFile;
// Zuletzt gewählte Datei wieder laden (überlebt Neustarts)
const saved = engine.state.settings.contentFile;
if (saved && saved !== startFile && contentFiles().includes(saved)) {
  try { engine.content = readContent(saved); currentFile = saved; } catch (e) { console.error('[server] Gespeicherte Fragen-Datei fehlerhaft:', e.message); }
}
// Neustart mitten in der Probe: die Probe weiterspielen, danach zurück zum Katalog
if (engine.state.settings.tutorialRun && allJson().includes(TUTORIAL)) engine.content = readContent(TUTORIAL);
// Zuletzt gewähltes Theme wieder laden
const savedTheme = engine.state.settings.theme;
if (savedTheme && savedTheme !== theme().id && listThemes().some((x) => x.id === savedTheme)) {
  try { setTheme(savedTheme); } catch (e) { console.error('[server] Gespeichertes Theme fehlerhaft:', e.message); }
}
console.log(`[server] Theme: ${theme().id}`);
console.log(`[server] Fragen geladen: ${engine.content.rounds.length} Runden aus ${engine.state.settings.tutorialRun ? TUTORIAL : currentFile}`);

// Probe starten: tutorial.json laden und los. Nach „Spiel zurücksetzen“ (o. ä.) ist wieder der gewählte Katalog aktiv.
function startTutorial() {
  if (engine.state.phase !== 'lobby') throw new GameError('Die Probe startet aus der Lobby.');
  if (!allJson().includes(TUTORIAL)) throw new GameError('tutorial.json fehlt.');
  engine.content = readContent(TUTORIAL);
  engine.state.settings.tutorialRun = true;
  try { engine.control('start'); } catch (e) { endTutorial(); throw e; }
}
function endTutorial() {
  engine.content = readContent(currentFile);
  delete engine.state.settings.tutorialRun;
  engine.commit();
}

// Theme wechseln (nur in der Lobby). Alle Ansichten laden danach neu (publicState.theme).
function switchTheme(id) {
  if (engine.state.phase !== 'lobby') throw new GameError('Theme nur in der Lobby wechseln.');
  if (!listThemes().some((x) => x.id === id)) throw new GameError('Theme nicht gefunden.');
  setTheme(id);
  engine.state.settings.theme = id;
  engine.commit();
}

function switchContent(file) {
  if (engine.state.phase !== 'lobby') throw new GameError('Fragen nur in der Lobby wechseln.');
  if (!contentFiles().includes(file)) throw new GameError('Datei nicht gefunden.');
  engine.content = readContent(file);
  currentFile = file;
  engine.state.settings.contentFile = file;
  engine.commit();
}

function send(c, msg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }

function broadcast() {
  const pub = engine.publicState();
  for (const c of clients) {
    if (c.role === 'control' && !c.authed) continue;
    const msg = { t: 'state', state: pub, now: Date.now() };
    if (c.role === 'play') {
      if (c.teamId && !engine.team(c.teamId)) c.teamId = null; // gekickt oder zurückgesetzt
      msg.me = c.teamId ? engine.privateState(c.teamId) : null;
    }
    if (c.role === 'control' || c.role === 'screen') msg.joinUrl = JOIN_URL;
    if (c.role === 'control') { msg.contentFile = currentFile; msg.contentFiles = contentFiles(); msg.hasTutorial = allJson().includes(TUTORIAL); msg.themes = listThemes(); }
    send(c, msg);
  }
}

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  const role = new URL(req.url, 'http://x').searchParams.get('role');
  if (!['screen', 'play', 'control'].includes(role)) return ws.close();
  const c = { ws, role, teamId: null, authed: false };
  clients.add(c);

  const bindTeam = (team) => {
    if (c.teamId) engine.setPresence(c.teamId, -1);
    c.teamId = team.id;
    engine.setPresence(team.id, +1);
  };

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try {
      if (role === 'play') {
        if (msg.t === 'hello') {
          const team = engine.teamByToken(msg.token);
          if (team) bindTeam(team);
          send(c, { t: 'hello', known: !!team });
          broadcast();
        } else if (msg.t === 'bet' && c.teamId) {
          engine.placeBet(c.teamId, msg);
        } else if (msg.t === 'unbet' && c.teamId) {
          engine.unbet(c.teamId);
        } else if (msg.t === 'unanswer' && c.teamId) {
          engine.unanswer(c.teamId);
        } else if (msg.t === 'eventInput' && c.teamId) {
          engine.eventInput(c.teamId, msg.value || {});
        } else if (msg.t === 'tipSeen' && c.teamId) {
          engine.tipSeen(c.teamId, msg.key);
        } else if (msg.t === 'missionSeen' && c.teamId) {
          engine.missionSeen(c.teamId);
        } else if (msg.t === 'buyItem' && c.teamId) {
          engine.buyItem(c.teamId, msg.offer);
        } else if (msg.t === 'useItem' && c.teamId) {
          engine.useItem(c.teamId, msg.uid, msg.target);
        } else if (msg.t === 'finaleStake' && c.teamId) {
          engine.finaleStake(c.teamId, msg.amount);
        } else if (msg.t === 'finaleUnstake' && c.teamId) {
          engine.finaleUnstake(c.teamId);
        } else if (msg.t === 'finaleDraft' && c.teamId) {
          engine.finaleDraft(c.teamId, msg.amount);
        } else if (msg.t === 'finaleAnswer' && c.teamId) {
          engine.finaleAnswer(c.teamId, msg.value);
        } else if (msg.t === 'finaleSelect' && c.teamId) {
          engine.finaleSelect(c.teamId, msg.value);
        } else if (msg.t === 'rouletteBet' && c.teamId) {
          engine.rouletteBet(c.teamId, msg.field, msg.amount);
        } else if (msg.t === 'rouletteClear' && c.teamId) {
          engine.rouletteClear(c.teamId);
        } else if (msg.t === 'fusePass' && c.teamId) {
          engine.fusePass(c.teamId);
        } else if (msg.t === 'chainSelect' && c.teamId) {
          engine.chainSelect(c.teamId, msg.value);
        } else if (msg.t === 'chainLock' && c.teamId) {
          engine.chainLock(c.teamId, msg.value);
        } else if (msg.t === 'chainUnlock' && c.teamId) {
          engine.chainUnlock(c.teamId);
        } else if (msg.t === 'betDraft' && c.teamId) {
          engine.draftBet(c.teamId, msg);
        } else if (msg.t === 'select' && c.teamId) {
          engine.select(c.teamId, msg.value);
        } else if (msg.t === 'answer' && c.teamId) {
          engine.answer(c.teamId, msg.value);
        } else if (msg.t === 'raise' && c.teamId) {
          engine.raise(c.teamId, msg.choice);
        } else if (msg.t === 'join') {
          const team = engine.join(msg.name);
          bindTeam(team);
          send(c, { t: 'joined', token: team.token });
          broadcast();
        }
      } else if (role === 'control') {
        if (msg.t === 'auth') {
          c.authed = String(msg.pin) === CONTROL_PIN;
          send(c, { t: 'auth', ok: c.authed });
          if (c.authed) broadcast();
        } else if (msg.t === 'action' && c.authed && msg.action === 'content') {
          switchContent(String((msg.args || {}).file || ''));
        } else if (msg.t === 'action' && c.authed && msg.action === 'theme') {
          switchTheme(String((msg.args || {}).id || ''));
        } else if (msg.t === 'action' && c.authed && msg.action === 'startTutorial') {
          startTutorial();
        } else if (msg.t === 'action' && c.authed) {
          const wasTutorial = !!engine.state.settings.tutorialRun;
          engine.control(msg.action, msg.args);
          if (wasTutorial && ['reset', 'backToLobby', 'resetAll'].includes(msg.action)) endTutorial();
        }
      } else if (role === 'screen' && msg.t === 'hello') {
        broadcast();
      }
    } catch (err) {
      if (err instanceof GameError) send(c, { t: 'error', message: err.message });
      else { console.error(err); send(c, { t: 'error', message: 'Interner Fehler' }); }
    }
  });

  ws.on('close', () => {
    clients.delete(c);
    if (c.teamId) engine.setPresence(c.teamId, -1);
  });
});

// Verbindungen frisch halten (Handys im Standby werden so erkannt).
setInterval(() => { for (const c of clients) if (c.ws.readyState === 1) c.ws.ping(); }, 15000);

function shutdown() { store.flush(); process.exit(0); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`[server] läuft auf Port ${PORT}`);
  console.log(`[server] Beamer:     ${BASE_URL}/screen`);
  console.log(`[server] Handys:     ${JOIN_URL}`);
  console.log(`[server] Moderation: ${BASE_URL}/control`);
});

module.exports = { server, engine };
