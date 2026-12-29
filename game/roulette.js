'use strict';
// Raketen-Roulette (Pause zwischen den Runden). Europäisches Roulette, 0–36.
//
// Schritt 'roulette' mit Unterphasen, beliebig viele Drehungen (open end):
//   bet     Teams legen Chips auf Felder (offen, wie am echten Tisch). Moderator: „Rien ne va plus“
//   spin    Rad dreht sich, Raketen-Zeiger zeigt die Zahl (feste Animationsdauer)
//   result  Auszahlung. Moderator: nochmal drehen oder nächste Runde
// Verlorene Einsätze wandern in den Jackpot.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
// Reihenfolge der Zahlen auf dem europäischen Rad (für die Animation)
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const SPIN_SECONDS = 7;

const colorOf = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');

// Feld → { wins(n), factor } (factor = Auszahlung inkl. Einsatz)
function field(key) {
  const m = /^n:(\d{1,2})$/.exec(key);
  if (m) {
    const v = Number(m[1]);
    if (v > 36) return null;
    return { wins: (n) => n === v, factor: 36 };
  }
  const outside = {
    red: (n) => colorOf(n) === 'red', black: (n) => colorOf(n) === 'black',
    even: (n) => n > 0 && n % 2 === 0, odd: (n) => n % 2 === 1,
    low: (n) => n >= 1 && n <= 18, high: (n) => n >= 19,
    d1: (n) => n >= 1 && n <= 12, d2: (n) => n >= 13 && n <= 24, d3: (n) => n >= 25,
  };
  if (!outside[key]) return null;
  return { wins: outside[key], factor: key[0] === 'd' ? 3 : 2 };
}

const rouletteMethods = {
  rouletteStart() {
    const g = this.state.game;
    g.roulette = { spin: 0, phase: 'bet', bets: {}, result: null, history: (g.roulette && g.roulette.history) || [] };
    g.deadline = null;
  },

  rouletteRequireBet(teamId) {
    const g = this.requireStep('roulette');
    if (g.roulette.phase !== 'bet') throw this.err('Rien ne va plus! Warte auf die nächste Drehung.');
    if (!this.team(teamId)) throw this.err('Unbekanntes Team.');
    return g.roulette;
  },

  rouletteStake(teamId) {
    return Object.values(this.state.game.roulette.bets[teamId] || {}).reduce((s, a) => s + a, 0);
  },

  // Chips auf ein Feld legen (mehrfach möglich, addiert sich)
  rouletteBet(teamId, key, amount) {
    const r = this.rouletteRequireBet(teamId);
    if (!field(String(key))) throw this.err('Ungültiges Feld.');
    const a = Math.floor(Number(amount));
    if (!(a > 0)) throw this.err('Ungültiger Einsatz.');
    const t = this.team(teamId);
    if (this.rouletteStake(teamId) + a > t.chips) throw this.err('So viele Chips habt ihr nicht.');
    const mine = r.bets[teamId] = r.bets[teamId] || {};
    mine[key] = (mine[key] || 0) + a;
    this.commit();
  },

  rouletteClear(teamId) {
    const r = this.rouletteRequireBet(teamId);
    delete r.bets[teamId];
    this.commit();
  },

  // Weiter im Schritt 'roulette'. Gibt false zurück, wenn die Pause vorbei ist.
  rouletteAdvance() {
    const g = this.state.game;
    const r = g.roulette;
    if (r.phase === 'bet') {
      // Einsätze einziehen (falls jemand inzwischen Chips verloren hat: kürzen)
      for (const [id, mine] of Object.entries(r.bets)) {
        const t = this.team(Number(id));
        if (!t) { delete r.bets[id]; continue; }
        let left = t.chips;
        for (const k of Object.keys(mine)) { mine[k] = Math.min(mine[k], left); left -= mine[k]; if (!mine[k]) delete mine[k]; }
        t.chips = left;
      }
      const number = Math.floor(Math.random() * 37);
      r.spin += 1;
      r.phase = 'spin';
      r.result = { number, color: colorOf(number), wheelIndex: WHEEL.indexOf(number), payouts: {} };
      g.deadline = Date.now() + SPIN_SECONDS * 1000;
      return true;
    }
    if (r.phase === 'spin') {
      const n = r.result.number;
      for (const [id, mine] of Object.entries(r.bets)) {
        const t = this.team(Number(id));
        let won = 0, staked = 0;
        for (const [k, a] of Object.entries(mine)) {
          staked += a;
          const f = field(k);
          if (f.wins(n)) won += a * f.factor; else g.jackpot += a;
        }
        if (t) t.chips += won;
        r.result.payouts[id] = { staked, won, delta: won - staked };
      }
      r.history = [n, ...r.history].slice(0, 12);
      r.phase = 'result';
      g.deadline = null;
      return true;
    }
    return false; // result → Pause vorbei
  },

  // Moderator: nach dem Ergebnis noch eine Runde am Tisch
  rouletteAgain() {
    const g = this.requireStep('roulette');
    if (g.roulette.phase !== 'result') throw this.err('Erst fertig drehen.');
    const r = g.roulette;
    r.phase = 'bet';
    r.bets = {};
    r.result = null;
    this.resumeTimers();
    this.commit();
  },

  roulettePublic() {
    const r = this.state.game.roulette;
    if (!r) return null;
    return { spin: r.spin, phase: r.phase, bets: r.bets, result: r.result, history: r.history, spinSeconds: SPIN_SECONDS };
  },

  rouletteBot(teamId) {
    const r = this.state.game.roulette;
    const t = this.team(teamId);
    if (!r || r.phase !== 'bet' || r.bets[teamId] || !t || t.chips < 5 || Math.random() < 0.3) return;
    const keys = ['red', 'black', 'even', 'odd', 'low', 'high', 'd1', 'd2', 'd3', `n:${Math.floor(Math.random() * 37)}`];
    this.rouletteBet(teamId, keys[Math.floor(Math.random() * keys.length)], Math.min(t.chips, [5, 10, 20][Math.floor(Math.random() * 3)]));
  },
};

module.exports = { rouletteMethods, WHEEL, RED, colorOf, field, SPIN_SECONDS };
