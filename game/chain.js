'use strict';
// Höher oder tiefer (Kette). Alle Teams spielen dieselbe Kette gleichzeitig.
//
// Ablauf im Schritt 'chain', pro Glied drei Unterphasen:
//   guess   Teams tippen höher/tiefer (auswählen, einloggen, wieder lösen)
//   flip    Karte wird aufgedeckt: richtig → Topf × 1,5, falsch → Topf in den Jackpot
//   decide  Wer noch drin ist: kassieren (Topf aufs Konto) oder weiter
// Nach dem letzten Glied kassieren alle, die noch drin sind, automatisch.
// Ohne Tipp bei Zeitablauf ist man raus, ohne Entscheidung wird kassiert.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const START_POT = 20;
const GROWTH = 1.5;
const PICKS = { guess: ['higher', 'lower'], decide: ['cash', 'go'] };

const chainMethods = {
  chainStart() {
    const g = this.state.game;
    const q = this.slot();
    const pot = (q.pot || START_POT) * (this.hasRule('double') ? 2 : 1); // Rundenregel: doppelte Gewinne
    const c = { link: 0, phase: 'guess', pots: {}, status: {}, locked: {}, drafts: {}, history: [], payouts: {} };
    for (const t of this.state.teams) { c.pots[t.id] = pot; c.status[t.id] = 'in'; }
    g.cur.chain = c;
    this.chainEnterPhase('guess');
  },

  chainEnterPhase(phase) {
    const g = this.state.game;
    const c = g.cur.chain;
    const st = this.content.settings;
    c.phase = phase;
    c.locked = {};
    c.drafts = {};
    const secs = phase === 'guess' ? st.chainGuessSeconds || 25 : phase === 'flip' ? st.chainFlipSeconds || 4 : st.chainDecideSeconds || 20;
    g.deadline = Date.now() + secs * 1000;
  },

  // Teams, die noch in der Kette sind (tippen bzw. entscheiden müssen)
  chainActive() {
    const c = this.state.game.cur.chain;
    return Object.keys(c.status).filter((id) => c.status[id] === 'in').map(Number);
  },

  chainRequire(teamId) {
    const g = this.requireStep('chain');
    const c = g.cur.chain;
    if (c.phase === 'flip') throw this.err('Die Karte wird gerade aufgedeckt.');
    if (c.status[teamId] !== 'in') throw this.err(c.status[teamId] === 'cashed' ? 'Ihr habt schon kassiert.' : 'Ihr seid raus.');
    return c;
  },

  chainCheck(c, value) {
    if (!PICKS[c.phase].includes(value)) throw this.err('Ungültige Wahl.');
    return value;
  },

  // Auswahl ohne Einloggen: zählt bei Zeitablauf
  chainSelect(teamId, value) {
    let c;
    try { c = this.chainRequire(teamId); this.chainCheck(c, value); } catch { return; }
    if (c.locked[teamId]) return;
    c.drafts[teamId] = value;
    this.store.save(this.state);
  },

  chainLock(teamId, value) {
    const c = this.chainRequire(teamId);
    c.locked[teamId] = this.chainCheck(c, value);
    delete c.drafts[teamId];
    this.commit();
    this.maybeAdvanceEarly();
  },

  chainUnlock(teamId) {
    const c = this.chainRequire(teamId);
    if (!c.locked[teamId]) return;
    c.drafts[teamId] = c.locked[teamId];
    delete c.locked[teamId];
    this.commit();
  },

  // Weiter: nächste Unterphase. Gibt false zurück, wenn die Kette vorbei ist.
  chainAdvance() {
    const g = this.state.game;
    const c = g.cur.chain;
    const q = this.slot();
    const pick = (id) => c.locked[id] || c.drafts[id] || null;

    if (c.phase === 'guess') {
      const prev = c.link === 0 ? q.start.value : q.steps[c.link - 1].value;
      const next = q.steps[c.link].value;
      const entry = { link: c.link, picks: {}, correct: {} };
      for (const id of this.chainActive()) {
        const p = pick(id);
        // Gleicher Wert zählt für beide Tipps als richtig
        const ok = !!p && (next === prev || (p === 'higher') === (next > prev));
        entry.picks[id] = p;
        entry.correct[id] = ok;
        if (ok) c.pots[id] = Math.round(c.pots[id] * GROWTH);
        else { c.status[id] = 'lost'; g.jackpot += c.pots[id]; }
      }
      c.history.push(entry);
      this.chainEnterPhase('flip');
      return true;
    }

    if (c.phase === 'flip') {
      const last = c.link >= q.steps.length - 1;
      if (last) { for (const id of this.chainActive()) this.chainCash(id, true); }
      if (!this.chainActive().length) return false;
      this.chainEnterPhase('decide');
      return true;
    }

    // decide
    for (const id of this.chainActive()) {
      if (pick(id) !== 'go') this.chainCash(id, false); // ohne Entscheidung wird kassiert
    }
    if (!this.chainActive().length) return false;
    c.link += 1;
    this.chainEnterPhase('guess');
    return true;
  },

  chainCash(id, end) {
    const c = this.state.game.cur.chain;
    const t = this.team(id);
    c.status[id] = 'cashed';
    c.payouts[id] = { amount: c.pots[id], link: c.link + 1, end };
    if (t) t.chips += c.pots[id];
  },

  // Auflösung: Kassiertes wurde schon gutgeschrieben, hier nur die Übersicht
  chainResolve() {
    const g = this.state.game;
    const c = g.cur.chain;
    const q = this.slot();
    const teams = {};
    for (const t of this.state.teams) {
      const p = c.payouts[t.id];
      const amount = p ? p.amount : 0;
      teams[t.id] = {
        answer: null, correct: amount > 0, base: amount, bet: 0, returned: 0, folded: 0, delta: amount,
        detail: { status: c.status[t.id] || 'lost', pot: c.pots[t.id] || 0, link: p ? p.link : null },
      };
    }
    g.cur.result = { solution: { start: q.start, steps: q.steps, unit: q.unit || '' }, teams };
  },

  chainPublic() {
    const g = this.state.game;
    const c = g.cur.chain;
    if (!c) return null;
    const q = this.slot();
    const shown = c.phase === 'guess' ? c.link : c.link + 1; // aufgedeckte Glieder
    const cards = [q.start, ...q.steps.slice(0, shown)].map((s) => ({ label: s.label, value: s.value }));
    return {
      link: c.link + 1, links: q.steps.length, phase: c.phase, unit: q.unit || '', text: q.text,
      cards, next: c.phase === 'guess' ? { label: q.steps[c.link].label } : null,
      pots: c.pots, status: c.status, payouts: c.payouts,
      // Tipps erst nach dem Aufdecken öffentlich
      last: c.phase === 'guess' ? null : c.history[c.history.length - 1] || null,
      final: c.link >= q.steps.length - 1,
    };
  },

  chainPrivate(teamId) {
    const c = this.state.game.cur.chain;
    if (!c) return null;
    return { selection: c.locked[teamId] || c.drafts[teamId] || null, locked: !!c.locked[teamId] };
  },

  chainBot(teamId) {
    const c = this.state.game.cur.chain;
    if (c.phase === 'flip' || c.status[teamId] !== 'in' || c.locked[teamId]) return;
    const q = this.slot();
    if (c.phase === 'guess') {
      const prev = c.link === 0 ? q.start.value : q.steps[c.link - 1].value;
      const right = q.steps[c.link].value >= prev ? 'higher' : 'lower';
      this.chainLock(teamId, Math.random() < 0.65 ? right : right === 'higher' ? 'lower' : 'higher');
    } else {
      this.chainLock(teamId, Math.random() < 0.55 ? 'go' : 'cash');
    }
  },
};

module.exports = { chainMethods, START_POT, GROWTH };
