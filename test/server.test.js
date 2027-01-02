'use strict';
// Integrationstest: echter Server, echte WebSocket-Clients.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');

const PORT = 3999;
const DATA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nyg-')), 'state.json');
let proc;

function startServer() {
  return new Promise((resolve) => {
    proc = spawn(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT, DATA_FILE: DATA, CONTROL_PIN: '4711', NO_EVENTS: '1', PUBLIC_URL: `http://localhost:${PORT}` },
    });
    proc.stdout.on('data', (d) => { if (String(d).includes('läuft')) resolve(); });
  });
}
function stopServer() { return new Promise((r) => { proc.once('exit', r); proc.kill('SIGTERM'); }); }

// Client, der Nachrichten sammelt und auf bestimmte warten kann
function client(role) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws?role=${role}`);
  const msgs = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    msgs.push(m);
    waiters.slice().forEach((w) => { if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); } });
  });
  return {
    ready: new Promise((r) => ws.once('open', r)),
    send: (m) => ws.send(JSON.stringify(m)),
    wait: (pred, ms = 2000) => new Promise((resolve, reject) => {
      const hit = msgs.slice().reverse().find(pred);
      if (hit) return resolve(hit);
      const w = { pred, resolve };
      waiters.push(w);
      setTimeout(() => reject(new Error('Timeout')), ms);
    }),
    clear: () => { msgs.length = 0; },
    close: () => ws.close(),
  };
}

before(startServer);
after(stopServer);

test('Teams treten bei und kommen mit Token zurück', async () => {
  const a = client('play'); await a.ready;
  a.send({ t: 'hello', token: null });
  a.send({ t: 'join', name: 'Die Böller' });
  const { token } = await a.wait((m) => m.t === 'joined');
  const st = await a.wait((m) => m.t === 'state' && m.me);
  assert.equal(st.me.team.name, 'Die Böller');
  assert.equal(st.me.team.chips, 100);
  a.close();

  const a2 = client('play'); await a2.ready;
  a2.send({ t: 'hello', token });
  const hello = await a2.wait((m) => m.t === 'hello');
  assert.equal(hello.known, true);
  const st2 = await a2.wait((m) => m.t === 'state' && m.me);
  assert.equal(st2.me.team.name, 'Die Böller');
  a2.close();
});

test('Doppelter Name wird abgelehnt', async () => {
  const b = client('play'); await b.ready;
  b.send({ t: 'join', name: 'die böller' });
  const err = await b.wait((m) => m.t === 'error');
  assert.match(err.message, /vergeben/);
  b.close();
});

test('Moderation braucht die richtige PIN', async () => {
  const c = client('control'); await c.ready;
  c.send({ t: 'auth', pin: '0000' });
  assert.equal((await c.wait((m) => m.t === 'auth')).ok, false);
  c.clear();
  c.send({ t: 'auth', pin: '4711' });
  assert.equal((await c.wait((m) => m.t === 'auth')).ok, true);
  c.close();
});

test('Start braucht 2 Teams, Bots zählen mit', async () => {
  const c = client('control'); await c.ready;
  c.send({ t: 'auth', pin: '4711' });
  await c.wait((m) => m.t === 'auth' && m.ok);
  const s0 = await c.wait((m) => m.t === 'state');
  if (s0.state.teams.length < 2) {
    c.send({ t: 'action', action: 'start' });
    assert.match((await c.wait((m) => m.t === 'error')).message, /2 Teams/);
  }
  c.clear();
  c.send({ t: 'action', action: 'addBot' });
  await c.wait((m) => m.t === 'state' && m.state.teams.some((t) => t.isBot));
  c.clear();
  c.send({ t: 'action', action: 'start' });
  const s = await c.wait((m) => m.t === 'state' && m.state.phase === 'playing');
  assert.equal(s.state.phase, 'playing');
  c.close();
});

test('Spielstand überlebt einen Neustart', async () => {
  await stopServer();
  await startServer();
  const s = client('screen'); await s.ready;
  s.send({ t: 'hello' });
  const st = await s.wait((m) => m.t === 'state');
  assert.equal(st.state.phase, 'playing');
  assert.ok(st.state.teams.some((t) => t.name === 'Die Böller'));
  s.close();
});

test('Theme: Texte, Manifest und Seitentitel kommen aus themes/rakete', async () => {
  const get = async (p) => { const r = await fetch(`http://localhost:${PORT}${p}`); return { status: r.status, type: r.headers.get('content-type'), body: await r.text() }; };
  const texts = await get('/theme/texts.js');
  assert.match(texts.type, /javascript/);
  assert.match(texts.body, /"name":"Raketen-Roulette"/);
  const man = JSON.parse((await get('/manifest.webmanifest')).body);
  assert.equal(man.short_name, 'R-Roulette');
  assert.equal(man.icons[0].src, '/theme/icons/icon-192.png');
  assert.equal((await get('/theme/icons/icon-180.png')).status, 200);
  assert.match((await get('/play')).body, /<title>Raketen-Roulette<\/title>/);
  assert.equal((await get('/theme/%2e%2e/%2e%2e/server.js')).status, 404);
});

test('Theme wechseln: nur in der Lobby, überlebt einen Neustart', async () => {
  const get = async (p) => (await fetch(`http://localhost:${PORT}${p}`)).text();
  const c = client('control'); await c.ready;
  c.send({ t: 'auth', pin: '4711' });
  const s0 = await c.wait((m) => m.t === 'state' && m.themes);
  assert.deepStrictEqual(s0.themes.map((x) => x.id).slice(0, 1), ['rakete']);
  assert.ok(s0.themes.some((x) => x.id === 'pizza'));
  assert.equal(s0.state.theme, 'rakete');
  // Spiel läuft noch (aus dem Test davor): Wechsel verboten
  assert.equal(s0.state.phase, 'playing');
  c.send({ t: 'action', action: 'theme', args: { id: 'pizza' } });
  assert.match((await c.wait((m) => m.t === 'error')).message, /Lobby/);
  c.clear();
  c.send({ t: 'action', action: 'backToLobby' });
  await c.wait((m) => m.t === 'state' && m.state.phase === 'lobby');
  c.clear();
  c.send({ t: 'action', action: 'theme', args: { id: 'gibtsnicht' } });
  assert.match((await c.wait((m) => m.t === 'error')).message, /nicht gefunden/);
  c.clear();
  c.send({ t: 'action', action: 'theme', args: { id: 'pizza' } });
  await c.wait((m) => m.t === 'state' && m.state.theme === 'pizza');
  assert.match(await get('/theme/texts.js'), /"name":"Pizza-Party"/);
  assert.match(await get('/screen'), /<title>Pizza-Party · Beamer<\/title>/);
  c.close();
  await stopServer();
  await startServer();
  assert.match(await get('/theme/texts.js'), /"name":"Pizza-Party"/);
  const c2 = client('control'); await c2.ready;
  c2.send({ t: 'auth', pin: '4711' });
  await c2.wait((m) => m.t === 'auth' && m.ok);
  c2.clear();
  c2.send({ t: 'action', action: 'theme', args: { id: 'rakete' } });
  await c2.wait((m) => m.t === 'state' && m.state.theme === 'rakete');
  c2.close();
});
