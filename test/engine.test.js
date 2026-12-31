'use strict';
// Unit-Tests der Spiellogik ohne Server: Ablauf, Wetten, Auszahlungen, Jackpot.
const { test } = require('node:test');
const assert = require('node:assert');
const { Engine, GameError } = require('../game/engine');

const store = { load: () => null, save() {} };
const content = {
  title: 'Test',
  settings: { events: false, betSeconds: 60, raiseSeconds: 60, rules: false },
  rounds: [{
    slots: [
      { type: 'trivia', text: 'T?', options: ['a', 'b', 'c', 'd'], correct: 1 },
      { type: 'estimate', text: 'E?', answer: 1000, unit: 'km' },
      { type: 'sort', text: 'S?', items: ['w', 'x', 'y', 'z'] },
      { type: 'timeline', text: 'Z?', month: 6 },
    ],
  }],
};

function setup() {
  const e = new Engine(store, content);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  return { e, a, b, g: () => e.state.game };
}

test('Speed-Trivia: schnellste richtige Antwort bekommt 30', () => {
  const { e, a, b, g } = setup();
  e.control('next'); // roundIntro → trivia
  assert.equal(g().step, 'question');
  e.answer(a.id, 1);
  assert.throws(() => e.answer(a.id, 2), GameError); // Speed: nicht änderbar
  e.answer(b.id, 0); // alle geantwortet → Auflösung
  assert.equal(g().step, 'reveal');
  assert.equal(e.team(a.id).chips, 130);
  assert.equal(e.team(b.id).chips, 100);
  e.clearTimers();
});

test('Zahlenstrahl: Seitenwette statt Selbstwette, Verdoppeln, Auszahlung', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 1); e.answer(b.id, 0); // Trivia: Alpha 130
  e.control('next'); // → estimate announce
  assert.equal(g().step, 'announce');
  assert.equal(e.publicState().game.question, undefined); // Frage noch geheim
  e.control('next'); // → bet
  // Eine Wette: entweder auf sich oder auf ein anderes Team
  assert.throws(() => e.placeBet(a.id, { amount: 20, side: { target: b.id, pick: 'wrong', amount: 10 } }), GameError);
  e.placeBet(a.id, { amount: 0, side: { target: b.id, pick: 'wrong', amount: 20 } });
  e.placeBet(b.id, { amount: 0 });
  assert.equal(g().step, 'question');
  assert.equal(e.team(a.id).chips, 110); // 130 - 20
  assert.equal(e.publicState().game.question.text, 'E?');
  e.answer(a.id, '1.200'); // Tausenderpunkt wird verstanden
  e.answer(b.id, 500);
  assert.equal(g().step, 'raise'); // Nachlegen gilt auch für die Seitenwette
  assert.deepEqual(e.publicState().game.raiseInfo.answers, [500, 1200]);
  assert.deepEqual(e.publicState().game.raiseInfo.betting, [a.id]);
  e.raise(a.id, 'double');
  assert.equal(g().step, 'reveal');
  // 2 Teams, Beta ist Letzter: „falsch“ zahlt ×1,8. Alpha: 110 - 20 (Verdoppeln) + 20 Basis + 72 (40 × 1,8) = 182
  assert.equal(g().cur.lockedSide[a.id].odds, 1.8);
  assert.equal(e.team(a.id).chips, 182);
  assert.equal(e.team(b.id).chips, 110); // Platz 2: +10 Basis
  assert.equal(g().jackpot, 0);
  const r = g().cur.result.teams[a.id];
  assert.equal(r.delta, 52); // 130 → 182
  assert.equal(r.side.win, true);
  assert.equal(r.side.amount, 40);
  e.clearTimers();
});

test('Quoten: Start nach Chipstand, dann nach Trefferquote', () => {
  const e = new Engine(store, content);
  const ts = ['A', 'B', 'C', 'D'].map((n) => e.join(n));
  e.control('start');
  ts.forEach((t, i) => { e.team(t.id).chips = 200 - i * 30; });
  let o = e.computeOdds('place');
  assert.deepEqual(o[ts[0].id], { right: 2.5, wrong: 1.4 }); // Erster
  assert.deepEqual(o[ts[3].id], { right: 3.6, wrong: 1.2 }); // Letzter
  // Nach 6 Wettfragen: A lag 5× richtig, D nie
  e.state.game.oddsStats = { place: { qs: 6, hits: { [ts[0].id]: 5 } } };
  o = e.computeOdds('place');
  assert.ok(o[ts[0].id].right <= 1.5, `A richtig ${o[ts[0].id].right}`);
  assert.ok(o[ts[0].id].wrong >= 2.5, `A falsch ${o[ts[0].id].wrong}`);
  assert.equal(o[ts[3].id].right, 5); // Obergrenze
  assert.equal(o[ts[3].id].wrong, 1.1);
  e.clearTimers();
});

test('Seitenwette aussteigen: Hälfte zurück, Wette weg', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 3); e.answer(b.id, 3);
  e.control('next'); e.control('next'); // → bet
  e.placeBet(a.id, { amount: 0, side: { target: b.id, pick: 'right', amount: 30 } });
  e.placeBet(b.id, { amount: 0 });
  e.answer(a.id, 1000); e.answer(b.id, 900);
  e.raise(a.id, 'fold');
  assert.equal(g().step, 'reveal');
  assert.equal(g().jackpot, 15);
  assert.equal(e.team(a.id).chips, 100 - 30 + 15 + 20);
  assert.equal(g().cur.result.teams[a.id].side, undefined);
  assert.equal(g().cur.result.teams[a.id].delta, 5); // +20 Basis, -15 Aussteigen
  e.clearTimers();
});

test('Aussteigen: Hälfte zurück, Rest in den Jackpot', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 3); e.answer(b.id, 3); // niemand richtig
  e.control('next'); e.control('next'); // → bet
  e.placeBet(a.id, { amount: 30 });
  e.placeBet(b.id, { amount: 0 });
  e.answer(a.id, 1000); e.answer(b.id, 900);
  e.raise(a.id, 'fold');
  assert.equal(g().step, 'reveal');
  assert.equal(g().jackpot, 15);
  assert.equal(e.team(a.id).chips, 100 - 30 + 15 + 20); // Basis für Platz 1 gibt es trotzdem
  e.clearTimers();
});

test('Sortieren: prozentuale Auszahlung, Seitenwette nur bei 4/4', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 3); e.answer(b.id, 3);
  e.control('next'); e.control('next'); e.placeBet(a.id, { amount: 0 }); e.placeBet(b.id, { amount: 0 });
  e.answer(a.id, 1000); e.answer(b.id, 1000); // beide gleich nah
  e.control('next'); // reveal → sort
  assert.equal(g().step, 'announce');
  e.control('next');
  const before = e.team(a.id).chips;
  e.placeBet(a.id, { amount: 0, side: { target: b.id, pick: 'right', amount: 10 } });
  e.placeBet(b.id, { amount: 0 });
  e.answer(a.id, [0, 1, 3, 2]); // 2 von 4
  e.answer(b.id, [0, 1, 2, 3]); // 4 von 4
  e.raise(a.id, 'stay');
  // Alpha: -10 + 10 Basis + Seitenwette gewonnen (Beta 4/4)
  const odds = g().cur.lockedSide[a.id].odds;
  assert.equal(e.team(a.id).chips, before - 10 + 10 + Math.round(10 * odds));
  assert.equal(g().cur.result.teams[b.id].correct, true);
  e.clearTimers();
});

test('Ablauf bis zum Ende', () => {
  const { e, a, b, g } = setup();
  let guard = 0;
  while (e.state.phase === 'playing' && guard++ < 50) {
    const step = g().step;
    if (step === 'bet') { e.placeBet(a.id, { amount: 0 }); e.placeBet(b.id, { amount: 0 }); continue; }
    if (step === 'question') {
      const q = e.slot();
      const ans = q.type === 'sort' ? [0, 1, 2, 3] : q.type === 'timeline' ? 6 : q.type === 'trivia' ? 1 : 1000;
      e.answer(a.id, ans); e.answer(b.id, ans); continue;
    }
    e.control('next');
  }
  assert.equal(e.state.phase, 'end');
  e.clearTimers();
});

test('Auswahl ohne Abgeben zählt bei Zeitablauf, aber als langsamste', () => {
  const { e, a, b, g } = setup();
  e.control('next'); // Trivia
  e.select(a.id, 1); // richtig, aber nicht abgegeben
  e.answer(b.id, 1); // richtig und abgegeben
  assert.equal(g().step, 'question'); // Alpha hat noch nicht abgegeben
  e.control('next'); // Zeit vorbei
  assert.equal(g().step, 'reveal');
  assert.equal(e.team(b.id).chips, 130); // Beta war schneller
  assert.equal(e.team(a.id).chips, 120); // Alphas Auswahl zählt als Platz 2
  e.clearTimers();
});

test('Wett-Entwurf gilt, wenn nicht bestätigt wurde', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 3); e.answer(b.id, 3);
  e.control('next'); e.control('next'); // → bet
  e.draftBet(a.id, { amount: 15 });
  e.placeBet(b.id, { amount: 0 });
  e.control('next'); // Zeit vorbei
  assert.equal(g().cur.lockedBets[a.id], 15);
  assert.equal(e.team(a.id).chips, 85);
  e.clearTimers();
});

test('Einloggen und wieder lösen: Einsatz und Antwort', () => {
  const { e, a, b, g } = setup();
  e.control('next'); e.answer(a.id, 1);
  assert.throws(() => e.unanswer(a.id), GameError); // Speed-Trivia bleibt endgültig
  e.answer(b.id, 0);
  e.control('next'); e.control('next'); // → bet
  e.placeBet(a.id, { amount: 20 });
  e.unbet(a.id); // gelöst, bleibt als Entwurf
  assert.equal(g().cur.bets[a.id], undefined);
  e.placeBet(b.id, { amount: 0 });
  assert.equal(g().step, 'bet'); // Alpha hat nicht mehr eingeloggt
  e.control('next'); // Zeit vorbei: Entwurf zählt
  assert.equal(g().cur.lockedBets[a.id], 20);
  e.answer(a.id, 900);
  e.unanswer(a.id);
  assert.equal(g().cur.selections[a.id], 900);
  e.answer(b.id, 1000);
  assert.equal(g().step, 'question'); // Alpha nicht abgegeben
  e.control('next'); // Zeit vorbei: Auswahl zählt
  assert.equal(g().cur.answers[a.id].value, 900);
  e.clearTimers();
});

test('Höher oder tiefer: Topf wächst, kassieren, verlieren, Jackpot', () => {
  const chainContent = {
    title: 'Test', settings: { events: false, rules: false, betSeconds: 60, raiseSeconds: 60, chainGuessSeconds: 60, chainFlipSeconds: 60, chainDecideSeconds: 60 },
    rounds: [{ slots: [{ type: 'chain', text: 'Mehr oder weniger?', start: { label: 'S', value: 10 },
      steps: [{ label: 'a', value: 20 }, { label: 'b', value: 5 }, { label: 'c', value: 5 }, { label: 'd', value: 30 }] }] }],
  };
  const e = new Engine(store, chainContent);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  const c = () => g().cur.chain;
  e.control('next'); // → announce
  e.control('next'); // → chain
  assert.equal(g().step, 'chain');
  assert.equal(c().phase, 'guess');
  // Tipp ist vor dem Aufdecken nicht öffentlich
  e.chainLock(a.id, 'higher');
  assert.equal(e.publicState().game.chain.last, null);
  e.chainUnlock(a.id);
  e.chainLock(a.id, 'higher');
  e.chainLock(b.id, 'higher'); // alle eingeloggt → aufdecken
  assert.equal(c().phase, 'flip');
  assert.deepEqual(c().pots, { [a.id]: 30, [b.id]: 30 });
  e.control('next'); // → decide
  assert.equal(c().phase, 'decide');
  e.chainLock(a.id, 'cash');
  e.chainSelect(b.id, 'go'); // nur ausgewählt, zählt bei Weiter
  e.control('next');
  assert.equal(e.team(a.id).chips, 130);
  assert.equal(c().status[a.id], 'cashed');
  assert.throws(() => e.chainLock(a.id, 'higher'), GameError);
  assert.equal(c().phase, 'guess');
  e.chainLock(b.id, 'lower'); // 20 → 5 richtig
  assert.equal(c().pots[b.id], 45);
  e.control('next'); e.chainLock(b.id, 'go');
  e.chainLock(b.id, 'higher'); // 5 → 5 gleich zählt als richtig
  assert.equal(c().pots[b.id], 68);
  e.control('next'); e.chainLock(b.id, 'go');
  e.chainLock(b.id, 'lower'); // 5 → 30 falsch, letztes Glied
  assert.equal(c().status[b.id], 'lost');
  assert.equal(g().jackpot, 68);
  e.control('next'); // niemand mehr drin → Auflösung
  assert.equal(g().step, 'reveal');
  assert.equal(g().cur.result.teams[a.id].delta, 30);
  assert.equal(g().cur.result.teams[b.id].delta, 0);
  assert.equal(e.team(b.id).chips, 100);
  e.clearTimers();
});

test('Höher oder tiefer: ohne Tipp raus, ohne Entscheidung kassiert, letztes Glied zahlt aus', () => {
  const chainContent = {
    title: 'Test', settings: { events: false, betSeconds: 60, raiseSeconds: 60, rules: false },
    rounds: [{ slots: [{ type: 'chain', text: '?', start: { label: 'S', value: 10 }, steps: [{ label: 'a', value: 20 }, { label: 'b', value: 40 }] }] }],
  };
  const e = new Engine(store, chainContent);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  const d = e.join('Gamma');
  e.control('start');
  e.control('next'); e.control('next');
  const c = () => e.state.game.cur.chain;
  e.chainLock(a.id, 'higher'); e.chainSelect(b.id, 'higher'); // Gamma tippt nicht
  e.control('next'); // Zeit abgelaufen
  assert.equal(c().status[d.id], 'lost');
  assert.equal(c().status[b.id], 'in');
  e.control('next'); // → decide, niemand entscheidet
  e.chainLock(a.id, 'go');
  e.control('next'); // Beta kassiert automatisch
  assert.equal(c().status[b.id], 'cashed');
  assert.equal(e.team(b.id).chips, 130); // Starttopf 20 × 1,5
  e.chainLock(a.id, 'higher'); // letztes Glied richtig
  e.control('next'); // → automatisch kassiert, Kette vorbei
  assert.equal(e.state.game.step, 'reveal');
  assert.equal(e.team(a.id).chips, 145); // 20 → 30 → 45
  e.clearTimers();
});

test('Höher oder tiefer: Bot-Teams spielen die Kette allein durch', async () => {
  const chainContent = {
    title: 'Test', settings: { events: false, rules: false, betSeconds: 60, raiseSeconds: 60, chainGuessSeconds: 60, chainFlipSeconds: 0.05, chainDecideSeconds: 60 },
    rounds: [{ slots: [{ type: 'chain', text: '?', start: { label: 'S', value: 10 },
      steps: [{ label: 'a', value: 20 }, { label: 'b', value: 5 }, { label: 'c', value: 8 }] }] }],
  };
  const e = new Engine(store, chainContent, () => {}, { botDelay: [5, 15] });
  e.control('addBot'); e.control('addBot'); e.control('addBot');
  e.control('start');
  e.control('next'); e.control('next');
  for (let i = 0; i < 100 && e.state.game.step === 'chain'; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(e.state.game.step, 'reveal');
  const total = e.state.teams.reduce((s, t) => s + t.chips, 0) + e.state.game.jackpot;
  assert.ok(total >= 300); // Töpfe kommen aus der Bank, nichts geht verloren
  e.clearTimers();
});

test('Zündschnur: weitergeben, zurückholen, Knall kostet den Halter', () => {
  const fuseContent = {
    title: 'Test', settings: { events: false, rules: false },
    rounds: [{ slots: [{ type: 'fuse', category: 'Automarken', minSeconds: 60, maxSeconds: 60, penalty: 30 }] }],
  };
  const e = new Engine(store, fuseContent);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  const c = e.join('Gamma');
  e.control('start');
  e.control('next'); e.control('next'); // → announce → fuse
  const f = () => e.state.game.cur.fuse;
  assert.equal(e.state.game.step, 'fuse');
  // Knall-Zeitpunkt ist nirgends öffentlich
  assert.ok(!JSON.stringify(e.publicState()).includes(String(f().explodeAt)));
  assert.equal(e.state.game.deadline, null);
  const first = f().holder;
  const other = [a, b, c].find((t) => t.id !== first);
  assert.throws(() => e.fusePass(other.id), GameError);
  e.fusePass(first);
  const second = f().holder;
  assert.notEqual(second, first);
  e.control('fuseBack'); // ungültig → zurück
  assert.equal(f().holder, first);
  e.control('fusePass');
  assert.equal(f().holder, second);
  e.control('next'); // Knall (Moderator oder Timer)
  assert.equal(e.state.game.step, 'reveal');
  assert.equal(e.team(second).chips, 70);
  assert.equal(e.state.game.jackpot, 30);
  assert.equal(e.state.game.cur.result.teams[second].delta, -30);
  e.clearTimers();
});

test('Zündschnur: Bots geben weiter, der Timer lässt es knallen', async () => {
  const fuseContent = { title: 'Test', settings: { events: false, rules: false }, rounds: [{ slots: [{ type: 'fuse', category: 'X', minSeconds: 0.3, maxSeconds: 0.3 }] }] };
  const e = new Engine(store, fuseContent, () => {}, { botDelay: [20, 40] });
  e.control('addBot'); e.control('addBot');
  e.control('start');
  e.control('next'); e.control('next');
  for (let i = 0; i < 50 && e.state.game.step === 'fuse'; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(e.state.game.step, 'reveal');
  assert.ok(e.state.game.cur.fuse.passes > 0);
  assert.equal(e.state.game.jackpot, 30);
  e.clearTimers();
});

test('Raketen-Roulette: Pause zwischen den Runden, Auszahlung, Verluste in den Jackpot', () => {
  const rc = { title: 'Test', settings: { events: false, rules: false, market: false }, rounds: [
    { slots: [{ type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 }] },
    { slots: [{ type: 'trivia', text: 'U?', options: ['a', 'b'], correct: 0 }] }] };
  const e = new Engine(store, rc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  e.control('next'); e.control('next'); e.control('next'); // Intro → Frage → Auflösung → Zwischenstand
  assert.equal(g().step, 'roundEnd');
  e.control('next');
  assert.equal(g().step, 'roulette');
  assert.equal(g().roulette.phase, 'bet');
  e.rouletteBet(a.id, 'red', 10);
  e.rouletteBet(a.id, 'n:7', 5);
  e.rouletteBet(a.id, 'n:7', 5); // addiert sich
  assert.throws(() => e.rouletteBet(b.id, 'red', 500), GameError);
  assert.throws(() => e.rouletteBet(b.id, 'n:37', 5), GameError);
  e.rouletteBet(b.id, 'black', 20);
  const rnd = Math.random;
  Math.random = () => 7.5 / 37; // → 7 (rot, ungerade)
  e.control('next'); // Rien ne va plus
  Math.random = rnd;
  assert.equal(g().roulette.phase, 'spin');
  assert.equal(e.team(a.id).chips, 80);
  assert.throws(() => e.rouletteBet(a.id, 'red', 5), GameError);
  e.control('next'); // Kugel liegt
  assert.equal(g().roulette.result.number, 7);
  assert.equal(e.team(a.id).chips, 80 + 20 + 360);
  assert.equal(e.team(b.id).chips, 80);
  assert.equal(g().jackpot, 20);
  e.control('rouletteAgain');
  assert.equal(g().roulette.phase, 'bet');
  e.control('next'); e.control('next'); // ohne Einsätze drehen
  assert.deepEqual(g().roulette.history.length, 2);
  e.control('next'); // Pause vorbei
  assert.equal(g().step, 'roundIntro');
  assert.equal(g().round, 1);
  e.clearTimers();
});

test('Raketen-Roulette: Bots setzen, Drehung endet von selbst', async () => {
  const rc = { title: 'Test', settings: { events: false, rules: false, market: false }, rounds: [{ slots: [{ type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 }] }, { slots: [{ type: 'trivia', text: 'U?', options: ['a', 'b'], correct: 0 }] }] };
  const e = new Engine(store, rc, () => {}, { botDelay: [5, 10] });
  e.control('addBot'); e.control('addBot'); e.control('addBot'); e.control('addBot');
  e.control('start');
  e.control('next'); e.control('next'); e.control('next'); e.control('next');
  await new Promise((r) => setTimeout(r, 60));
  const r = e.state.game.roulette;
  assert.ok(Object.keys(r.bets).length >= 1);
  const before = e.state.teams.reduce((s, t) => s + t.chips, 0) + e.state.game.jackpot;
  e.control('next');
  r.result && (e.state.game.deadline = Date.now()); // Animation nicht abwarten
  e.control('next');
  assert.equal(r.phase, 'result');
  const after = e.state.teams.reduce((s, t) => s + t.chips, 0) + e.state.game.jackpot;
  assert.ok(after >= before - 0); // nichts geht verloren außer an den Jackpot, Gewinne kommen von der Bank
  e.clearTimers();
});

test('Entwickler-Werkzeuge: springen und zurück, nur wenn eingeschaltet', () => {
  const e = new Engine(store, content);
  e.join('Alpha'); e.join('Beta');
  assert.throws(() => e.control('jump', { round: 0, slot: 2 }), GameError);
  e.control('setDevTools', { value: true });
  e.control('jump', { round: 0, slot: 2 }); // startet das Spiel und springt zu Sortieren
  assert.equal(e.state.phase, 'playing');
  assert.equal(e.slot().type, 'sort');
  assert.equal(e.state.game.step, 'announce');
  e.control('back');
  assert.equal(e.slot().type, 'estimate');
  e.control('back'); e.control('back');
  assert.equal(e.state.game.step, 'roundIntro');
  e.control('jump', { round: 0, target: 'end' });
  assert.equal(e.state.phase, 'end');
  e.control('back');
  assert.equal(e.slot().type, 'timeline');
  assert.ok(e.publicState().dev.rounds[0].length === 4);
  e.clearTimers();
});

test('Rundenregeln: doppelte Gewinne, Pflichteinsatz, Kein Zurück, Quote +1', () => {
  const T = (rule, slots) => ({ rule, slots });
  const rc = { title: 'Test', settings: { events: false, betSeconds: 60, raiseSeconds: 60, roulette: false, market: false }, rounds: [
    T('double', [{ type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 }]),
    T('minBet', [{ type: 'estimate', text: 'E?', answer: 10 }]),
    T('noFold', [{ type: 'estimate', text: 'E?', answer: 10 }]),
    T('side3', [{ type: 'estimate', text: 'E?', answer: 10 }]),
  ] };
  const e = new Engine(store, rc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  const next = (n = 1) => { for (let i = 0; i < n; i++) e.control('next'); };
  // Runde 1: doppelte Gewinne → schnellste richtige Antwort 60 statt 30
  assert.equal(g().rule.id, 'double');
  next(); e.answer(a.id, 0); e.answer(b.id, 1);
  assert.equal(e.team(a.id).chips, 160);
  next(2); // Auflösung → Zwischenstand → Runde 2
  // Runde 2: Pflichteinsatz 10
  assert.equal(g().rule.id, 'minBet');
  next(2); // Intro → Ansage → Wetten
  assert.throws(() => e.placeBet(b.id, { amount: 5 }), GameError);
  next(); // niemand bestätigt → beide setzen automatisch 10
  assert.equal(e.team(b.id).chips, 90);
  e.answer(a.id, 10); e.answer(b.id, 50);
  next(); next(2); // Nachlegen → Auflösung → Zwischenstand → Runde 3
  // Runde 3: Kein Zurück
  assert.equal(g().rule.id, 'noFold');
  next(2); e.placeBet(a.id, { amount: 10 }); e.placeBet(b.id, { amount: 10 });
  e.answer(a.id, 10); e.answer(b.id, 50);
  assert.equal(g().step, 'raise');
  assert.throws(() => e.raise(b.id, 'fold'), GameError);
  next(); next(2);
  // Runde 4: Seitenwetten eine Quote mehr
  assert.equal(g().rule.id, 'side3');
  next(2);
  assert.ok(Object.values(g().cur.oddsPreview).every((o) => o.right >= 2.2 && o.wrong >= 2.1)); // +1 auf die Untergrenzen ×1,2 / ×1,1
  e.clearTimers();
});

test('Rundenregeln: zufällig ohne Wiederholung', () => {
  const rc = { title: 'Test', settings: { events: false, roulette: false, market: false }, rounds: Array.from({ length: 6 }, () => ({ slots: [{ type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 }] })) };
  const e = new Engine(store, rc);
  e.join('Alpha'); e.join('Beta');
  e.control('start');
  const seen = [];
  for (let r = 0; r < 6; r++) { seen.push(e.state.game.rule.id); e.control('next'); e.control('next'); e.control('next'); e.control('next'); }
  assert.equal(new Set(seen).size, 6);
  e.clearTimers();
});

test('Finale: Raketen laden, Treffer mit Bonus, Ausweichen, Absturz verteilt den Schatz, All-In', () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b', 'c'], correct });
  const fc = { title: 'Test', settings: { events: false, betSeconds: 60, rules: false, finaleCutscene: false, finaleAutoShotSeconds: 600, finaleAutoEndSeconds: 600 }, rounds: [{ slots: [Q(0)] }],
    finale: { boss: [Q(0), Q(1), Q(2), Q(0)], allIn: Q(1) } };
  const e = new Engine(store, fc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  const f = () => g().finale;
  e.control('next'); e.control('next'); e.control('next'); // Runde → Zwischenstand
  e.control('next'); // → Finale
  assert.equal(g().step, 'finale');
  assert.equal(f().phase, 'intro');
  assert.equal(f().hp, 150); // Jackpot 0 → Mindestleben
  e.control('next'); // → Raketen laden
  e.finaleStake(a.id, 60);
  e.finaleUnstake(a.id);
  e.finaleStake(a.id, 80);
  e.finaleStake(b.id, 40); // alle geladen → Frage
  assert.equal(f().phase, 'question');
  assert.equal(e.team(a.id).chips, 20);
  e.finaleAnswer(b.id, 0); // Beta schneller und richtig → ×1,5
  f().answers[b.id].at -= 1000; // gleiche Millisekunde vermeiden
  e.finaleAnswer(a.id, 0);
  assert.equal(f().phase, 'shot');
  assert.equal(f().shot.hits[b.id].dmg, 60);
  assert.equal(f().shot.hits[a.id].dmg, 80);
  assert.equal(f().hp, 10);
  assert.equal(e.team(a.id).chips, 100);
  e.control('next'); // → zweite Boss-Frage
  e.finaleStake(a.id, 30); e.finaleStake(b.id, 50);
  e.finaleAnswer(a.id, 2); e.finaleAnswer(b.id, 1); // Alpha daneben, Beta trifft
  assert.equal(g().jackpot, 30); // Alphas Raketen im Schatz
  assert.equal(f().hp, 0);
  e.control('next'); // Ronny fällt → Schatz verteilen
  assert.equal(f().phase, 'bossEnd');
  assert.equal(f().result.fallen, true);
  // Schaden: Alpha 80, Beta 60 + 75 = 135 → Schatz 30 im Verhältnis 80:135
  assert.equal(f().result.payouts[a.id] + f().result.payouts[b.id], 30);
  assert.equal(g().jackpot, 0);
  const ca = e.team(a.id).chips;
  const cb = e.team(b.id).chips;
  e.control('next'); // → All-In
  e.finaleStake(a.id, ca); e.finaleStake(b.id, 10);
  e.finaleAnswer(a.id, 1); e.finaleAnswer(b.id, 0);
  assert.equal(f().phase, 'allInReveal');
  assert.equal(e.team(a.id).chips, ca * 2);
  assert.equal(e.team(b.id).chips, cb - 10);
  e.control('next');
  assert.equal(e.state.phase, 'end');
  e.clearTimers();
});

test('Finale: Ronny überlebt und haut mit dem Schatz ab', () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b'], correct });
  const fc = { title: 'Test', settings: { events: false, betSeconds: 60, rules: false, finaleCutscene: false, finaleAutoShotSeconds: 600, finaleAutoEndSeconds: 600 }, rounds: [{ slots: [Q(0)] }], finale: { boss: [Q(0)] } };
  const e = new Engine(store, fc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  e.control('next'); e.control('next'); e.control('next'); e.control('next'); e.control('next');
  e.finaleStake(a.id, 20); e.finaleStake(b.id, 0);
  e.finaleAnswer(a.id, 1); e.finaleAnswer(b.id, 1);
  e.control('next');
  const f = e.state.game.finale;
  assert.equal(f.result.fallen, false);
  assert.equal(f.result.treasure, 20);
  assert.equal(e.state.game.jackpot, 0);
  e.control('next'); // kein All-In → Ende
  assert.equal(e.state.phase, 'end');
  e.clearTimers();
});

test('Finale: Bots spielen mit', async () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b'], correct });
  const fc = { title: 'Test', settings: { events: false, betSeconds: 60, rules: false, finaleCutscene: false, finaleAutoShotSeconds: 600, finaleAutoEndSeconds: 600 }, rounds: [{ slots: [Q(0)] }], finale: { boss: [Q(0), Q(1)], allIn: Q(0) } };
  const e = new Engine(store, fc, () => {}, { botDelay: [5, 10] });
  e.control('addBot'); e.control('addBot'); e.control('addBot');
  e.control('start');
  for (let i = 0; i < 40 && e.state.phase !== 'end'; i++) {
    const ph = e.state.game.finale && e.state.game.finale.phase;
    if (!ph || ['intro', 'shot', 'bossEnd', 'allInReveal'].includes(ph) || !e.state.game.deadline) e.control('next');
    await new Promise((r) => setTimeout(r, 30));
  }
  assert.equal(e.state.phase, 'end');
  e.clearTimers();
});

test('Schwarzmarkt: kaufen (wer zuerst kommt), Grenzen, Preise steigen, geheim', () => {
  const T = { type: 'trivia', text: 'T?', options: ['a', 'b', 'c', 'd'], correct: 0 };
  const mc = { title: 'Test', settings: { events: false, rules: false, roulette: false }, rounds: [{ slots: [T] }, { slots: [T] }, { slots: [T] }] };
  const e = new Engine(store, mc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  e.control('next'); e.control('next'); e.control('next'); // Runde 1 → Zwischenstand
  e.control('next');
  assert.equal(g().step, 'market');
  const offer = g().market.offer;
  assert.equal(offer.length, 6);
  e.buyItem(a.id, offer[0].id);
  assert.throws(() => e.buyItem(b.id, offer[0].id), GameError); // schon verkauft
  e.buyItem(a.id, offer[1].id);
  assert.throws(() => e.buyItem(a.id, offer[2].id), GameError); // max. 2 pro Pause
  assert.equal(e.team(a.id).chips, 100 - offer[0].price - offer[1].price);
  // Geheim: Inventar nur privat, öffentlich nur „verkauft“
  const pub = JSON.stringify(e.publicState());
  assert.ok(!pub.includes('"inv"'));
  assert.equal(e.privateState(a.id).market.inv.length, 2);
  assert.equal(e.privateState(b.id).market.inv.length, 0);
  e.control('next'); // Markt zu → (Roulette aus) Runde 2
  assert.equal(g().step, 'roundIntro');
  e.control('next'); e.control('next'); e.control('next'); e.control('next');
  assert.equal(g().step, 'market');
  const pricey = g().market.offer[0];
  const { ITEMS } = require('../game/market');
  assert.equal(pricey.price, Math.round(ITEMS[pricey.item].price * 1.2)); // nach Runde 2: +20 %
  e.clearTimers();
});

test('Schwarzmarkt: Items wirken (Sabotage, Spiegel, Schutzengel, Zeitplus, 50:50, Spion, Zweite Chance)', () => {
  const T = { type: 'trivia', text: 'T?', options: ['a', 'b', 'c', 'd'], correct: 0 };
  const E = { type: 'estimate', text: 'E?', answer: 10 };
  const mc = { title: 'Test', settings: { events: false, rules: false, roulette: false, betSeconds: 60, raiseSeconds: 60 }, rounds: [{ slots: [T, E, T] }] };
  const e = new Engine(store, mc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  const c = e.join('Gamma');
  e.control('start');
  const g = () => e.state.game;
  const give = (t, item) => { e.inv(t.id).push({ uid: `${item}-${t.id}-${Math.random()}`, item }); return e.inv(t.id).at(-1).uid; };
  // Sabotagen vor der ersten Frage
  e.useItem(a.id, give(a, 'fog'), b.id);
  assert.ok(g().announce.text.includes('Beta'));
  assert.ok(!g().announce.text.includes('Alpha')); // Absender bleibt geheim
  give(c, 'mirror');
  e.useItem(a.id, give(a, 'scratch'), c.id); // prallt zurück
  assert.ok(g().announce.text.includes('Spiegel') && g().announce.text.includes('Alpha'));
  e.useItem(b.id, give(b, 'timeThief'), c.id);
  e.useItem(c.id, give(c, 'jelly'), a.id);
  e.control('next'); // → Frage 1 (Trivia)
  assert.equal(g().step, 'question');
  assert.ok(e.privateState(b.id).market.fx.fogUntil > Date.now());
  assert.ok(e.privateState(a.id).market.fx.scratch); // Spiegel: Alpha trifft sich selbst
  assert.ok(e.privateState(a.id).market.fx.jelly);
  assert.equal(e.privateState(c.id).market.deadline, g().deadline - 10000);
  // 50:50, Zeitplus, Spion, Zweite Chance
  e.useItem(b.id, give(b, 'fifty'));
  const hidden = e.privateState(b.id).market.fifty;
  assert.equal(hidden.length, 2);
  assert.ok(!hidden.includes(0));
  e.useItem(b.id, give(b, 'plus'));
  assert.equal(e.privateState(b.id).market.deadline, g().deadline + 10000);
  e.answer(a.id, 2);
  e.useItem(c.id, give(c, 'spy'), a.id);
  assert.equal(e.privateState(c.id).market.spy.info.answer, 2);
  e.useItem(a.id, give(a, 'second'));
  assert.equal(g().cur.answers[a.id], undefined);
  e.answer(a.id, 0);
  e.answer(b.id, 0); e.answer(c.id, 1);
  assert.equal(g().step, 'reveal'); // alle abgegeben
  e.control('next'); // → Frage 2 (Zahlenstrahl): Ansage
  e.control('next'); // → Wetten
  give(b, 'angel');
  e.placeBet(a.id, { amount: 10 }); e.placeBet(b.id, { amount: 20 }); e.placeBet(c.id, { amount: 10 });
  const bBefore = e.team(b.id).chips;
  e.answer(a.id, 10); e.answer(b.id, 99); e.answer(c.id, 12); // Beta letzter Platz → Einsatz verloren
  e.control('next'); // Nachlegen → Auflösung
  const rb = g().cur.result.teams[b.id];
  assert.equal(rb.angel, 20); // Schutzengel
  assert.equal(e.team(b.id).chips, bBefore + 20); // bBefore war nach dem Einziehen des Einsatzes
  // Taschendieb
  const before = e.team(c.id).chips;
  e.useItem(a.id, give(a, 'pickpocket'), c.id);
  assert.equal(e.team(c.id).chips, before - Math.floor(before * 0.1));
  e.clearTimers();
});

test('Finale: Zwischensequenz läuft vor dem Intro', () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b'], correct });
  const fc = { title: 'Test', settings: { events: false, rules: false }, rounds: [{ slots: [Q(0)] }], finale: { boss: [Q(0)] } };
  const e = new Engine(store, fc);
  e.join('Alpha'); e.join('Beta');
  e.control('start');
  e.control('next'); e.control('next'); e.control('next'); e.control('next');
  const seen = [];
  for (let i = 0; i < 5; i++) { seen.push(e.state.game.finale.phase); e.control('next'); }
  assert.deepEqual(seen, ['cut1', 'cut2', 'cut3', 'cut4', 'intro']);
  assert.equal(e.state.game.finale.phase, 'load');
  e.clearTimers();
});

test('Finale: nach dem letzten Abschuss und dem Ergebnis geht es von selbst weiter', async () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b'], correct });
  const fc = { title: 'Test', settings: { events: false, betSeconds: 60, rules: false, finaleCutscene: false, finaleAutoShotSeconds: 0.05, finaleAutoEndSeconds: 0.05 },
    rounds: [{ slots: [Q(0)] }], finale: { boss: [Q(0), Q(0)], allIn: Q(0) } };
  const e = new Engine(store, fc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  e.control('next'); e.control('next'); e.control('next'); e.control('next'); e.control('next');
  e.finaleStake(a.id, 100); e.finaleStake(b.id, 100);
  e.finaleAnswer(a.id, 0); e.finaleAnswer(b.id, 0); // 200 Schaden → Ronny fällt sofort
  assert.equal(e.state.game.finale.phase, 'shot');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(e.state.game.finale.phase, 'allInBet');
  e.clearTimers();
});

test('Entwickler-Werkzeuge: +100 Chips für alle', () => {
  const e = new Engine(store, content);
  const a = e.join('Alpha'); const b = e.join('Beta');
  assert.throws(() => e.control('devChips'), GameError);
  e.control('setDevTools', { value: true });
  e.control('devChips');
  assert.equal(e.team(a.id).chips, 200);
  assert.equal(e.team(b.id).chips, 200);
  e.clearTimers();
});

test('Ereignisse: Sofort-Ereignisse, Münzwurf, Zahl, Raketenstart, Challenge', () => {
  const T = { type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 };
  const ec = { title: 'Test', settings: { rules: false, eventChance: 0 }, rounds: [{ slots: [T, T, T, T, T, T, T, T] }] };
  const e = new Engine(store, ec);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  const toReveal = () => { e.control('next'); if (g().step === 'roundIntro') e.control('next'); e.answer(a.id, 0); e.answer(b.id, 1); };
  e.control('next'); e.answer(a.id, 0); e.answer(b.id, 1); // Frage 1 → Auflösung
  assert.equal(g().step, 'reveal');
  // Spendierlaune
  const ca = e.team(a.id).chips;
  e.control('triggerEvent', { id: 'treat' });
  assert.equal(g().step, 'event');
  assert.equal(g().event.phase, 'intro');
  assert.equal(e.team(a.id).chips, ca, 'erst nach dem Aufdecken');
  assert.equal(e.publicState().game.event.result, null);
  e.control('next'); // Karte aufgedeckt → Ergebnis
  assert.equal(g().event.phase, 'result');
  assert.equal(e.team(a.id).chips, ca + 15);
  e.control('next'); // → Frage 2
  assert.equal(g().step, 'question');
  assert.equal(g().slot, 1);
  e.answer(a.id, 0); e.answer(b.id, 1);
  // Münzwurf
  e.control('triggerEvent', { id: 'coin' });
  e.control('next'); // Intro → Mitmachen
  assert.throws(() => e.eventInput(a.id, { side: 'heads', amount: 999 }), GameError);
  e.eventInput(a.id, { side: 'heads', amount: 20 });
  assert.equal(e.publicState().game.event.inputs, null); // geheim bis zum Ergebnis
  const before = e.team(a.id).chips;
  e.eventInput(b.id, { side: 'tails', amount: 0 }); // alle haben gesetzt → Ergebnis
  assert.equal(g().event.phase, 'result');
  const side = g().event.data.side;
  assert.equal(e.team(a.id).chips, before + (side === 'heads' ? 20 : -20));
  e.control('next');
  e.answer(a.id, 0); e.answer(b.id, 1);
  // Ronnys Zahl
  const rnd = Math.random;
  e.control('triggerEvent', { id: 'number' });
  e.control('next');
  e.eventInput(a.id, { value: 4 });
  Math.random = () => 0.35; // → 4
  e.eventInput(b.id, { value: 9 });
  Math.random = rnd;
  assert.equal(g().event.data.secret, 4);
  assert.equal(g().event.result.deltas[a.id], 30);
  assert.equal(g().event.result.deltas[b.id], undefined);
  e.control('next');
  e.answer(a.id, 0); e.answer(b.id, 1);
  // Raketenstart: Frühstart zahlt, Schnellster gewinnt
  e.control('triggerEvent', { id: 'reaction' });
  e.control('next');
  e.eventInput(b.id, { early: true });
  g().event.data.goAt = Date.now() - 100; // „JETZT!“ ist erschienen
  const cb = e.team(b.id).chips;
  e.eventInput(a.id, { ms: 250 });
  assert.equal(g().event.phase, 'result');
  assert.equal(g().event.result.deltas[a.id], 40);
  assert.equal(e.team(b.id).chips, cb - 20);
  e.control('next');
  e.answer(a.id, 0); e.answer(b.id, 1);
  // Challenge: Moderator kürt den Sieger
  e.control('triggerEvent', { id: 'challenge' });
  assert.ok(g().event.data.task);
  e.control('next');
  const cbb = e.team(b.id).chips;
  e.control('eventWinner', { team: b.id });
  assert.equal(e.team(b.id).chips, cbb + 40);
  e.control('next');
  assert.equal(g().step, 'question');
  e.clearTimers();
});

test('Ereignisse: höchstens eins pro Runde, nicht nach der letzten Frage', () => {
  const T = { type: 'trivia', text: 'T?', options: ['a', 'b'], correct: 0 };
  const ec = { title: 'Test', settings: { rules: false, eventChance: 1, market: false, roulette: false }, rounds: [{ slots: [T, T, T] }, { slots: [T] }] };
  const e = new Engine(store, ec);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  e.control('next'); e.answer(a.id, 0); e.answer(b.id, 0);
  e.control('next'); // Chance 100 % → Ereignis
  assert.equal(g().step, 'event');
  while (g().step === 'event') e.control('next');
  e.answer(a.id, 0); e.answer(b.id, 0);
  e.control('next'); // schon eins in dieser Runde → nächste Frage
  assert.equal(g().step, 'question');
  e.answer(a.id, 0); e.answer(b.id, 0);
  e.control('next'); // letzte Frage → Zwischenstand, kein Ereignis
  assert.equal(g().step, 'roundEnd');
  e.clearTimers();
});

test('Geheimaufträge: geheim bis zum Aufdecken, erfüllt +60, enttarnt +30, zurücknehmen, Siegerehrung', () => {
  const { e, a, b } = setup();
  const ma = e.privateState(a.id).mission;
  const mb = e.privateState(b.id).mission;
  assert.ok(ma.text && mb.text && ma.text !== mb.text, 'jedes Team hat einen eigenen Auftrag');
  assert.equal(ma.seen, false);
  const pub = () => e.publicState().missions;
  assert.ok(pub().teams.every((m) => m.text === null), 'öffentlich kein Text, solange offen');
  assert.ok(!JSON.stringify(e.publicState()).includes(ma.text), 'Text nirgends im öffentlichen Zustand');
  e.missionSeen(a.id);
  assert.equal(e.privateState(a.id).mission.seen, true);

  const ca = e.team(a.id).chips;
  e.control('missionDone', { team: a.id });
  assert.equal(e.team(a.id).chips, ca + 60);
  assert.equal(pub().teams.find((m) => m.team === a.id).text, ma.text);
  assert.equal(pub().reveal.team, a.id);
  assert.throws(() => e.control('missionDone', { team: a.id }), GameError, 'nur einmal');
  e.control('missionUndo', { team: a.id });
  assert.equal(e.team(a.id).chips, ca);
  assert.equal(pub().teams.find((m) => m.team === a.id).text, null);
  assert.equal(pub().reveal, null);

  // B wird von A enttarnt
  const ca2 = e.team(a.id).chips;
  const cb = e.team(b.id).chips;
  assert.throws(() => e.control('missionBusted', { team: b.id, by: b.id }), GameError, 'nicht sich selbst');
  e.control('missionBusted', { team: b.id, by: a.id });
  assert.equal(e.team(a.id).chips, ca2 + 30);
  assert.equal(e.team(b.id).chips, cb);
  const pb = pub().teams.find((m) => m.team === b.id);
  assert.deepEqual([pb.status, pb.by, pb.text], ['busted', a.id, mb.text]);
  assert.throws(() => e.control('missionDone', { team: b.id }), GameError, 'verbrannt ist verbrannt');

  // Siegerehrung: alle Texte sichtbar
  e.state.phase = 'end';
  assert.ok(pub().teams.every((m) => m.text));
});

test('Geheimaufträge: abschaltbar und eigene Liste', () => {
  const off = new Engine(store, { ...content, settings: { ...content.settings, missions: false } });
  off.join('A'); off.join('B'); off.control('start');
  assert.equal(off.publicState().missions, null);
  const own = new Engine(store, { ...content, missions: ['Nur dieser eine.'] });
  const x = own.join('A'); const y = own.join('B'); own.control('start');
  assert.equal(own.privateState(x.id).mission.text, 'Nur dieser eine.');
  assert.equal(own.privateState(y.id).mission.text, 'Nur dieser eine.');
});

test('Pause: Uhren stehen, kein vorzeitiges Weiter, Fortsetzen verschiebt die Fristen', async () => {
  const { e, a, b, g } = setup();
  e.control('next'); // Speed-Trivia
  assert.equal(g().step, 'question');
  const dl = g().deadline;
  e.control('pause');
  assert.ok(e.publicState().game.paused);
  e.answer(a.id, 1); e.answer(b.id, 0);
  assert.equal(g().step, 'question', 'in der Pause geht es nicht von selbst weiter');
  await new Promise((r) => setTimeout(r, 120));
  e.control('resume');
  assert.equal(e.publicState().game.paused, null);
  assert.ok(g().deadline >= dl + 100, 'Frist um die Pausendauer verschoben');
  e.control('pause');
  e.control('next'); // Weiter beendet die Pause
  assert.equal(g().paused, null);
  assert.equal(g().step, 'reveal');
});

test('Geheimaufträge: erst zum Spielstart, Zurücksetzen lost neu', () => {
  const e = new Engine(store, content);
  const a = e.join('Alpha');
  e.control('addBot');
  assert.equal(e.privateState(a.id).mission, undefined, 'in der Lobby noch kein Auftrag');
  e.control('start');
  const m = e.privateState(a.id).mission;
  const bot = e.state.teams.find((t) => t.isBot);
  assert.ok(m.text && e.privateState(bot.id).mission.text);
  assert.notEqual(e.privateState(bot.id).mission.text, m.text, 'verschiedene Aufträge');
  e.missionSeen(a.id);
  e.control('backToLobby');
  e.control('start');
  assert.equal(e.privateState(a.id).mission.text, m.text, 'zurück zur Lobby behält den Auftrag');
  e.control('reset');
  e.control('start');
  assert.equal(e.privateState(a.id).mission.seen, false, 'neues Spiel, neue Akte');
});

test('Proberunde: Handy-Tipps pro Team gemerkt, nur in der Proberunde, Zurücksetzen leert', () => {
  const e = new Engine(store, { ...content, settings: { ...content.settings, tutorial: true } });
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  assert.deepEqual(e.privateState(a.id).tips, []);
  e.tipSeen(a.id, 'bet');
  e.tipSeen(a.id, 'bet');
  e.tipSeen(a.id, '<script>');
  assert.deepEqual(e.privateState(a.id).tips, ['bet']);
  assert.deepEqual(e.privateState(b.id).tips, [], 'anderes Team unberührt');
  assert.ok(!JSON.stringify(e.publicState()).includes('"tips"'), 'nicht im öffentlichen Zustand');
  e.control('reset');
  e.control('start');
  assert.deepEqual(e.privateState(a.id).tips, []);
  e.clearTimers();

  const { e: e2, a: a2 } = setup();
  assert.equal(e2.privateState(a2.id).tips, undefined, 'im echten Spiel keine Tipps');
  e2.clearTimers();
});

test('Boss-Leben: 75 % aller Team-Chips (mind. Jackpot und 150), Stufe nur vor dem Finale änderbar', () => {
  const Q = (correct) => ({ type: 'trivia', text: 'B?', options: ['a', 'b', 'c'], correct });
  const fc = { title: 'Test', settings: { events: false, rules: false, finaleCutscene: false }, rounds: [{ slots: [Q(0)] }],
    finale: { boss: [Q(0), Q(1)], allIn: Q(1) } };
  const run = (level, chips, jackpot) => {
    const e = new Engine(store, fc);
    const ts = chips.map((c, i) => e.join('T' + i));
    if (level) e.control('bossLevel', { value: level });
    e.control('start');
    ts.forEach((t, i) => { e.team(t.id).chips = chips[i]; });
    e.state.game.jackpot = jackpot;
    e.finaleStart();
    const hp = e.state.game.finale.hp;
    assert.throws(() => e.control('bossLevel', { value: 0.6 }), GameError); // im Finale gesperrt
    e.clearTimers();
    return hp;
  };
  assert.equal(run(null, [600, 500, 600, 500], 400), 1650); // Standard 75 % von 2200
  assert.equal(run(0.6, [600, 500, 600, 500], 400), 1320);
  assert.equal(run(0.9, [600, 500, 600, 500], 400), 1980);
  assert.equal(run(null, [300, 200], 900), 900); // Jackpot größer → Jackpot
  assert.equal(run(null, [50, 50], 0), 150); // Mindestleben
  const e = new Engine(store, fc);
  assert.throws(() => e.control('bossLevel', { value: 5 }), GameError);
});

test('Rundenregeln: Versicherung, High Roller, Aufs Haus', () => {
  const E = { type: 'estimate', text: 'E?', answer: 100 };
  const rc = { title: 'Test', settings: { events: false, betSeconds: 60, raiseSeconds: 60, roulette: false, market: false }, rounds: [
    { rule: 'insure', slots: [E] }, { rule: 'high', slots: [E] }, { rule: 'house', slots: [E] }] };
  const e = new Engine(store, rc);
  const [A, B, C, D] = ['A', 'B', 'C', 'D'].map((n) => e.join(n));
  e.control('start');
  const g = () => e.state.game;
  const next = (n = 1) => { for (let i = 0; i < n; i++) e.control('next'); };
  const answerAll = (vals) => [A, B, C, D].forEach((t, i) => e.answer(t.id, vals[i]));
  const stayAll = () => [A, B, C, D].forEach((t) => { if (e.stakeOf(t.id) > 0) e.raise(t.id, 'stay'); });
  const chips = () => [A, B, C, D].map((t) => e.team(t.id).chips);

  // Runde 1: Versicherung – verlorene Selbst- und Seitenwette kommen zur Hälfte zurück
  assert.equal(g().rule.id, 'insure');
  next(2);
  e.placeBet(A.id, { amount: 20 }); e.placeBet(B.id, { amount: 20 }); e.placeBet(C.id, { amount: 20 });
  e.placeBet(D.id, { amount: 0, side: { target: A.id, pick: 'wrong', amount: 20 } });
  answerAll([100, 110, 200, 300]); stayAll();
  assert.equal(g().step, 'reveal');
  // A Platz 1: +20 Basis +40 · B Platz 2: +10, Einsatz zurück · C Platz 3: -20, +10 Versicherung · D: Seitenwette verloren, +10 zurück
  assert.deepEqual(chips(), [140, 110, 90, 90]);
  assert.equal(g().jackpot, 20);
  assert.equal(g().cur.result.teams[C.id].insured, 10);
  assert.equal(g().cur.result.teams[D.id].side.insured, 10);
  assert.equal(g().cur.result.teams[D.id].delta, -10);
  next(2);

  // Runde 2: High Roller – Selbstwette auf Platz 1 zahlt ×3
  assert.equal(g().rule.id, 'high');
  next(2);
  e.placeBet(A.id, { amount: 20 }); e.placeBet(B.id, { amount: 0 }); e.placeBet(C.id, { amount: 0 }); e.placeBet(D.id, { amount: 0 });
  answerAll([100, 110, 200, 300]); stayAll();
  assert.equal(e.team(A.id).chips, 140 - 20 + 20 + 60);
  next(2);

  // Runde 3: Aufs Haus – 10 Gratis-Chips liegen auf jeder Wette
  assert.equal(g().rule.id, 'house');
  next(2);
  const before = chips();
  e.placeBet(A.id, { amount: 0 });
  e.placeBet(B.id, { amount: 0, side: { target: A.id, pick: 'right', amount: 10 } });
  e.placeBet(C.id, { amount: 0 }); e.placeBet(D.id, { amount: 0 });
  assert.equal(g().cur.lockedBets[A.id], 10);
  assert.equal(g().cur.lockedSide[B.id].amount, 20);
  assert.equal(e.team(A.id).chips, before[0]); // Gratis-Chips kosten nichts
  answerAll([100, 110, 200, 300]); stayAll();
  const r = g().cur.result.teams;
  assert.equal(e.team(A.id).chips, before[0] + 20 + 20); // Basis + 10 × 2
  assert.equal(r[A.id].delta, 40);
  const odds = g().cur.lockedSide[B.id].odds;
  assert.equal(e.team(B.id).chips, before[1] - 10 + 10 + Math.round(20 * odds));
  assert.equal(e.team(C.id).chips, before[2]); // Platz 3: nur die Gratis-Chips verloren
  assert.equal(r[C.id].delta, 0);
  e.clearTimers();
});

test('Speed-Trivia mit Wette: Ansage, Wetten, Frage, Nachlegen, richtig ×2 plus Tempo-Bonus', () => {
  const tc = { title: 'Test', settings: { events: false, rules: false, triviaBets: true, betSeconds: 60, raiseSeconds: 60 },
    rounds: [{ slots: [{ type: 'trivia', text: 'T?', options: ['a', 'b', 'c', 'd'], correct: 1 }] }] };
  const e = new Engine(store, tc);
  const a = e.join('Alpha');
  const b = e.join('Beta');
  e.control('start');
  const g = () => e.state.game;
  e.control('next');
  assert.equal(g().step, 'announce');
  assert.equal(e.publicState().game.withBets, true);
  e.control('next');
  assert.equal(g().step, 'bet');
  e.placeBet(a.id, { amount: 20 });
  e.placeBet(b.id, { amount: 0, side: { target: a.id, pick: 'right', amount: 10 } });
  assert.equal(g().step, 'question');
  e.answer(a.id, 1); e.answer(b.id, 0);
  assert.equal(g().step, 'raise');
  e.raise(a.id, 'stay'); e.raise(b.id, 'stay');
  assert.equal(g().step, 'reveal');
  assert.equal(e.team(a.id).chips, 100 - 20 + 30 + 40); // Tempo-Bonus 30, Einsatz ×2
  const odds = g().cur.lockedSide[b.id].odds;
  assert.equal(e.team(b.id).chips, 100 - 10 + Math.round(10 * odds));
  assert.ok(odds < 2, `Trivia-Quote „richtig“ niedrig (häufig richtig): ${odds}`);
  e.clearTimers();
});
