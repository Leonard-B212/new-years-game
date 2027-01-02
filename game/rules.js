'use strict';
// Rundenregel. Zu Beginn jeder Runde zieht die Figur eine Regel, die für die ganze Runde gilt.
// Jede Regel kommt pro Spiel höchstens einmal, bis alle einmal dran waren.
// Eine Runde in content/leicht.json kann die Regel fest vorgeben: "rule": "high" (oder "none").
// Steuerrunde und Robin Hood sind nach dem Testabend (30.12.) rausgeflogen: Den Führenden einfach zu bestrafen fanden alle blöd.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const { t } = require('./theme');

const RULES = {
  double: { label: 'Doppelte Gewinne', text: 'Alle Grundgewinne zählen doppelt, auch der Starttopf bei Höher oder tiefer.' },
  side3: { label: 'Seitenwetten-Rausch', text: 'Wetten auf andere Teams zahlen eine ganze Quote mehr.' },
  noFold: { label: 'Kein Zurück', text: 'Aussteigen ist verboten. Wer setzt, zieht durch.' },
  minBet: { label: 'Pflichteinsatz', text: 'Bei jeder Wettfrage müsst ihr mindestens 10 Chips setzen.' },
  insure: { label: 'Versicherung', text: 'Verlorene Einsätze kommen diese Runde zur Hälfte zurück.' },
  high: { label: 'High Roller', text: 'Selbstwetten zahlen anderthalbmal so viel: ×3 statt ×2.' },
  house: { label: 'Aufs Haus', get text() { return t('rule.house.text'); } },
};
const MIN_BET = 10;
const HOUSE_CHIPS = 10; // Aufs Haus: Gratis-Chips pro Wettfrage, landen immer auf der Wette

const ruleMethods = {
  rule() {
    const g = this.state.game;
    return g && g.rule ? g.rule.id : null;
  },
  hasRule(id) { return this.rule() === id; },

  // Beim Rundenstart: Regel festlegen (fest aus dem Inhalt oder zufällig ohne Wiederholung)
  drawRule() {
    const g = this.state.game;
    const fixed = (this.content.rounds[g.round] || {}).rule;
    if (this.content.settings.rules === false || fixed === 'none') { g.rule = { id: null, round: g.round }; return; }
    let id = fixed && RULES[fixed] ? fixed : null;
    if (!id) {
      const used = g.rulesUsed || [];
      let pool = Object.keys(RULES).filter((k) => !used.includes(k));
      if (!pool.length) { g.rulesUsed = []; pool = Object.keys(RULES); }
      id = pool[Math.floor(Math.random() * pool.length)];
    }
    g.rulesUsed = [...(g.rulesUsed || []).filter((k) => k !== id), id];
    g.rule = { id, ...RULES[id], round: g.round, effects: null };
  },

  minBet(teamId) {
    if (!this.hasRule('minBet')) return 0;
    const t = this.team(teamId);
    return t ? Math.min(MIN_BET, t.chips) : 0;
  },
};

module.exports = { ruleMethods, RULES, MIN_BET, HOUSE_CHIPS };
