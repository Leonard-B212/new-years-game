'use strict';
// Zündschnur (Rundenfinale). Party-Runde ohne Einsätze:
//   Der Böller liegt bei einem Team. Es nennt laut einen Begriff zur Kategorie und gibt weiter
//   (am eigenen Handy oder der Moderator gibt weiter). Ungültig? Moderator holt den Böller zurück.
//   Die Lunte brennt zufällig minSeconds–maxSeconds. Die Zeit kennt nur der Server, niemand sonst.
//   Wer den Böller hält, wenn es knallt, zahlt die Strafe in den Jackpot.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const { t } = require('./theme');
const PENALTY = 30;

const fuseMethods = {
  fuseStart() {
    const g = this.state.game;
    const q = this.slot();
    const lo = q.minSeconds || 30;
    const hi = Math.max(lo, q.maxSeconds || 60);
    const order = this.teamIds();
    g.cur.fuse = {
      order,
      holder: order[Math.floor(Math.random() * order.length)],
      passes: 0,
      log: [], // bisherige Halter, damit „ungültig“ zurückgeben kann
      startedAt: Date.now(),
      maxSeconds: hi,
      explodeAt: 0,
      burnUntil: 0,
      exploded: null,
    };
    const f = g.cur.fuse;
    const dur = Math.round((lo + Math.random() * (hi - lo)) * 1000);
    f.explodeAt = f.startedAt + dur;
    // Die Lunte brennt sichtbar bis burnUntil herunter. Das liegt zufällig 4–12 % hinter dem Knall:
    // Kurz vor knapp ist die Lunte fast am Böller, der genaue Zeitpunkt lässt sich aber nicht ablesen.
    f.burnUntil = f.explodeAt + Math.round(dur * (0.04 + Math.random() * 0.08));
  },

  fuseNext(id) {
    const order = this.state.game.cur.fuse.order.filter((x) => this.team(x));
    return order[(order.indexOf(id) + 1) % order.length];
  },

  // Begriff genannt: an das nächste Team weitergeben
  fusePass(teamId = null) {
    const g = this.requireStep('fuse');
    const f = g.cur.fuse;
    if (teamId !== null && f.holder !== teamId) throw this.err(t('fuse.notHolder'));
    f.log.push(f.holder);
    f.holder = this.fuseNext(f.holder);
    f.passes += 1;
    this.resumeTimers();
    this.commit();
  },

  // Moderator: Begriff war ungültig, Böller geht zurück
  fuseBack() {
    const g = this.requireStep('fuse');
    const f = g.cur.fuse;
    if (!f.log.length) return;
    f.holder = f.log.pop();
    f.passes += 1;
    this.resumeTimers();
    this.commit();
  },

  fuseResolve() {
    const g = this.state.game;
    const f = g.cur.fuse;
    const q = this.slot();
    const loser = this.team(f.holder);
    const penalty = loser ? Math.min(loser.chips, q.penalty || PENALTY) : 0;
    if (loser) loser.chips -= penalty;
    g.jackpot += penalty;
    f.exploded = { holder: f.holder, penalty, at: Date.now() };
    const teams = {};
    for (const t of this.state.teams) {
      const hit = t.id === f.holder;
      teams[t.id] = { answer: null, correct: !hit, base: 0, bet: 0, returned: 0, folded: 0, delta: hit ? -penalty : 0, detail: { boom: hit } };
    }
    g.cur.result = { solution: { holder: f.holder, penalty, passes: f.passes }, teams };
  },

  fusePublic() {
    const f = this.state.game.cur.fuse;
    if (!f) return null;
    // explodeAt bleibt geheim. Start und Höchstdauer sind öffentlich (Lunte brennt nur ungefähr herunter)
    return { holder: f.holder, passes: f.passes, startedAt: f.startedAt, burnUntil: f.burnUntil, canBack: f.log.length > 0, exploded: f.exploded, next: this.fuseNext(f.holder) };
  },

  fuseBot(teamId) {
    const f = this.state.game.cur.fuse;
    if (f && f.holder === teamId) this.fusePass(teamId);
  },
};

module.exports = { fuseMethods, PENALTY };
