'use strict';
// Ronnys Rundenregel. Zu Beginn jeder Runde zieht Ronny eine Regel, die für die ganze Runde gilt.
// Jede Regel kommt pro Spiel höchstens einmal, bis alle einmal dran waren.
// Eine Runde in content/game.json kann die Regel fest vorgeben: "rule": "tax" (oder "none").
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const RULES = {
  double: { label: 'Doppelte Gewinne', text: 'Alle Grundgewinne zählen doppelt, auch der Starttopf bei Höher oder tiefer.' },
  side3: { label: 'Seitenwetten-Rausch', text: 'Seitenwetten zahlen eine Quote mehr: ×3 statt ×2.' },
  tax: { label: 'Steuerrunde', text: 'Am Ende der Runde zahlt der Führende 10 % seiner Chips in den Jackpot.' },
  noFold: { label: 'Kein Zurück', text: 'Aussteigen ist verboten. Wer setzt, zieht durch.' },
  minBet: { label: 'Pflichteinsatz', text: 'Bei jeder Wettfrage müsst ihr mindestens 10 Chips auf euch setzen.' },
  robin: { label: 'Robin Hood', text: 'Am Ende der Runde gibt der Führende 10 % seiner Chips an den Letzten.' },
};
const MIN_BET = 10;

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

  // Beim Rundenende: Steuer bzw. Robin Hood anwenden, Ergebnis für die Anzeige merken
  applyRoundEndRule() {
    const g = this.state.game;
    if (!g.rule || g.rule.effects) return;
    const sorted = this.state.teams.slice().sort((a, b) => b.chips - a.chips);
    const lead = sorted[0];
    const last = sorted[sorted.length - 1];
    if (!lead) return;
    if (g.rule.id === 'tax') {
      const amount = Math.floor(lead.chips * 0.1);
      lead.chips -= amount;
      g.jackpot += amount;
      g.rule.effects = { text: `${lead.name} zahlt ${amount} Chips Steuern in den Jackpot.`, from: lead.id, amount };
    } else if (g.rule.id === 'robin' && last && last.id !== lead.id) {
      const amount = Math.floor(lead.chips * 0.1);
      lead.chips -= amount;
      last.chips += amount;
      g.rule.effects = { text: `${lead.name} gibt ${amount} Chips an ${last.name}.`, from: lead.id, to: last.id, amount };
    }
  },
};

module.exports = { ruleMethods, RULES, MIN_BET };
