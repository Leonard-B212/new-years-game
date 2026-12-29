'use strict';
// Schwarzmarkt. Der Dealer Nicht-Ronny öffnet in jeder Pause vor dem Roulette.
//
// Schritt 'market': 6 zufällige Items aus dem Pool, jedes nur einmal (wer zuerst kauft).
// Käufe sind geheim, die Chips gehen an den Dealer (nicht in den Jackpot).
// Pro Team höchstens 2 Käufe pro Pause und 3 Items im Inventar. Preise steigen pro Runde um 20 %.
//
// Items im Inventar:
//   aktiv   (spy, fifty, plus, second, pickpocket, timeThief, fog, jelly, scratch) werden eingesetzt
//   passiv  (angel, mirror) wirken von selbst, sobald es passt, und verschwinden dann
// Sabotagen auf die nächste Frage (timeThief, fog, jelly, scratch) warten in g.pending auf das Ziel.
// Nichts davon steht im öffentlichen Zustand, außer der Ansage auf dem Beamer (ohne Absender).
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const ITEMS = {
  spy: { label: 'Spion', kind: 'Info', price: 25, target: true, text: 'Seht die eingeloggte Antwort oder den Einsatz eines Teams.', when: 'Während Wetten oder Frage' },
  fifty: { label: '50:50', kind: 'Hilfe', price: 30, text: 'Zwei falsche Antworten verschwinden.', when: 'Während einer Multiple-Choice-Frage' },
  plus: { label: 'Zeitplus', kind: 'Hilfe', price: 20, text: '+10 Sekunden für euch.', when: 'Während einer Frage' },
  second: { label: 'Zweite Chance', kind: 'Hilfe', price: 30, text: 'Speed-Trivia-Antwort nach der Abgabe nochmal ändern.', when: 'Nach der Abgabe bei Speed-Trivia' },
  angel: { label: 'Schutzengel', kind: 'Abwehr', price: 35, passive: true, text: 'Der nächste verlorene Einsatz kommt zurück.', when: 'Wirkt automatisch' },
  mirror: { label: 'Spiegel', kind: 'Abwehr', price: 35, passive: true, text: 'Die nächste Sabotage gegen euch trifft den Absender, und der fliegt auf.', when: 'Wirkt automatisch' },
  timeThief: { label: 'Zeitdieb', kind: 'Sabotage', price: 35, target: true, sabotage: true, text: 'Das Ziel hat bei der nächsten Frage 10 Sekunden weniger.', when: 'Jederzeit, wirkt bei der nächsten Frage' },
  fog: { label: 'Nebelbombe', kind: 'Sabotage', price: 35, target: true, sabotage: true, text: 'Beim Ziel ist die nächste Frage 5 Sekunden lang verschwommen.', when: 'Jederzeit, wirkt bei der nächsten Frage' },
  jelly: { label: 'Wackelpudding', kind: 'Sabotage', price: 30, target: true, sabotage: true, text: 'Beim Ziel springen die Antwortknöpfe der nächsten Frage herum.', when: 'Jederzeit, wirkt bei der nächsten Frage mit Knöpfen' },
  scratch: { label: 'Rubbellos', kind: 'Sabotage', price: 30, target: true, sabotage: true, text: 'Beim Ziel ist die nächste Frage zugedeckt und muss freigerubbelt werden.', when: 'Jederzeit, wirkt bei der nächsten Frage' },
  pickpocket: { label: 'Taschendieb', kind: 'Sabotage', price: 50, target: true, sabotage: true, text: 'Klaut sofort 10 % der Chips eines Teams.', when: 'Jederzeit' },
};
const OFFER_SIZE = 6;
const MAX_BUYS = 2;
const MAX_INV = 3;
const BUTTON_TYPES = ['trivia', 'timeline'];

let uidCounter = 0;
const uid = () => `${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

const marketMethods = {
  marketStart() {
    const g = this.state.game;
    const factor = 1 + 0.2 * g.round; // Pause nach Runde 1 → ×1, nach Runde 2 → ×1,2 …
    const pool = Object.keys(ITEMS).sort(() => Math.random() - 0.5).slice(0, OFFER_SIZE);
    g.step = 'market';
    g.cur = null;
    g.market = { offer: pool.map((item) => ({ id: uid(), item, price: Math.round(ITEMS[item].price * factor), sold: false })), buys: {} };
    g.deadline = Date.now() + (this.content.settings.marketSeconds || 90) * 1000;
  },

  inv(teamId) {
    const g = this.state.game;
    g.inv = g.inv || {};
    return (g.inv[teamId] = g.inv[teamId] || []);
  },

  buyItem(teamId, offerId) {
    const g = this.requireStep('market');
    const m = g.market;
    const t = this.team(teamId);
    const o = m.offer.find((x) => x.id === offerId);
    if (!t || !o) throw this.err('Gibt es nicht.');
    if (o.sold) throw this.err('Zu spät, schon verkauft!');
    if ((m.buys[teamId] || 0) >= MAX_BUYS) throw this.err(`Mehr als ${MAX_BUYS} Käufe pro Pause gibt der Dealer nicht her.`);
    if (this.inv(teamId).length >= MAX_INV) throw this.err(`Eure Taschen sind voll (höchstens ${MAX_INV} Items).`);
    if (t.chips < o.price) throw this.err('So viele Chips habt ihr nicht.');
    t.chips -= o.price; // geht an den Dealer
    o.sold = true;
    m.buys[teamId] = (m.buys[teamId] || 0) + 1;
    this.inv(teamId).push({ uid: uid(), item: o.item });
    this.commit();
  },

  // Ansage auf dem Beamer (ohne Absender, außer ein Spiegel enttarnt ihn)
  announce(text) {
    this.state.game.announce = { id: uid(), text, at: Date.now() };
  },

  takeItem(teamId, itemUid) {
    const list = this.inv(teamId);
    const i = list.findIndex((x) => x.uid === itemUid);
    if (i < 0) throw this.err('Das Item habt ihr nicht (mehr).');
    return list[i];
  },
  dropItem(teamId, itemUid) {
    const list = this.inv(teamId);
    const i = list.findIndex((x) => x.uid === itemUid);
    if (i >= 0) list.splice(i, 1);
  },
  // Passives Item verbrauchen, wenn vorhanden
  consumePassive(teamId, item) {
    const list = this.inv(teamId);
    const i = list.findIndex((x) => x.item === item);
    if (i < 0) return false;
    list.splice(i, 1);
    return true;
  },

  pending(teamId) {
    const g = this.state.game;
    g.pending = g.pending || {};
    return (g.pending[teamId] = g.pending[teamId] || {});
  },

  useItem(teamId, itemUid, targetId = null) {
    const g = this.state.game;
    if (!g || this.state.phase !== 'playing') throw this.err('Das Spiel läuft nicht.');
    const it = this.takeItem(teamId, itemUid);
    const def = ITEMS[it.item];
    const me = this.team(teamId);
    if (def.passive) throw this.err(`${def.label} wirkt automatisch.`);
    let target = null;
    if (def.target) {
      target = this.team(Number(targetId));
      if (!target || target.id === teamId) throw this.err('Bitte ein anderes Team auswählen.');
    }
    const cur = g.cur;
    const q = cur ? this.slot() : null;

    if (it.item === 'spy') {
      if (!cur || !['bet', 'question', 'raise'].includes(g.step)) throw this.err('Der Spion arbeitet nur während Wetten oder Frage.');
      const a = cur.answers[target.id];
      const sel = cur.selections[target.id];
      const bet = cur.bets[target.id] || cur.betDrafts[target.id];
      const info = g.step === 'question'
        ? (a ? { answer: a.value, locked: true } : sel !== undefined ? { answer: sel, locked: false } : { none: true })
        : g.step === 'raise' ? { raise: cur.raises[target.id] || null, bet: cur.lockedBets[target.id] || 0 }
          : bet ? { bet: bet.amount, side: bet.side || null, locked: !!cur.bets[target.id] } : { none: true };
      cur.spy = cur.spy || {};
      cur.spy[teamId] = { target: target.id, step: g.step, info };
    } else if (it.item === 'fifty') {
      if (!cur || g.step !== 'question' || q.type !== 'trivia') throw this.err('50:50 geht nur während einer Multiple-Choice-Frage.');
      const wrong = q.options.map((_, i) => i).filter((i) => i !== q.correct).sort(() => Math.random() - 0.5).slice(0, 2);
      cur.fifty = cur.fifty || {};
      cur.fifty[teamId] = wrong;
    } else if (it.item === 'plus') {
      if (!cur || g.step !== 'question') throw this.err('Zeitplus geht nur während einer Frage.');
      cur.teamDeadline = cur.teamDeadline || {};
      cur.teamDeadline[teamId] = (cur.teamDeadline[teamId] || g.deadline) + 10000;
      this.resumeTimers();
    } else if (it.item === 'second') {
      if (!cur || g.step !== 'question' || q.type !== 'trivia' || !cur.answers[teamId]) throw this.err('Zweite Chance geht nur nach eurer Abgabe bei Speed-Trivia.');
      cur.selections[teamId] = cur.answers[teamId].value;
      delete cur.answers[teamId]; // neue Abgabe zählt mit neuer Zeit
    } else {
      // Sabotage: Spiegel beim Ziel wirft sie zurück und enttarnt den Absender
      let victim = target;
      let reflected = false;
      if (this.consumePassive(target.id, 'mirror')) { victim = me; reflected = true; }
      if (it.item === 'pickpocket') {
        const thief = reflected ? target : me;
        const amount = Math.floor(victim.chips * 0.1);
        victim.chips -= amount;
        thief.chips += amount;
        this.announce(reflected
          ? `Spiegel! ${me.name} wollte ${target.name} beklauen und verliert selbst ${amount} Chips.`
          : `Taschendieb! ${victim.name} fehlen plötzlich ${amount} Chips.`);
      } else {
        const p = this.pending(victim.id);
        p[it.item] = (p[it.item] || 0) + 1;
        this.announce(reflected
          ? `Spiegel! ${me.name} hat sich selbst eine ${def.label} verpasst.`
          : `${def.label} auf ${victim.name}! Wirkt bei der nächsten Frage.`);
      }
    }
    this.dropItem(teamId, itemUid);
    this.commit();
  },

  // Beim Start einer Frage: wartende Sabotagen anwenden
  applyPendingAtQuestion() {
    const g = this.state.game;
    const cur = g.cur;
    const q = this.slot();
    cur.fx = {};
    cur.teamDeadline = {};
    const start = Date.now();
    for (const t of this.state.teams) {
      const p = (g.pending || {})[t.id];
      if (!p) continue;
      const fx = {};
      if (p.timeThief) { cur.teamDeadline[t.id] = Math.max(start + 5000, g.deadline - 10000 * p.timeThief); delete p.timeThief; fx.timeThief = true; }
      if (p.fog) { fx.fogUntil = start + 5000; delete p.fog; }
      if (p.scratch) { fx.scratch = true; delete p.scratch; }
      if (p.jelly && BUTTON_TYPES.includes(q.type)) { fx.jelly = true; delete p.jelly; }
      if (Object.keys(fx).length) cur.fx[t.id] = fx;
    }
  },

  // Eigene Frist (Zeitplus/Zeitdieb), sonst die normale
  teamDeadline(teamId) {
    const g = this.state.game;
    return (g.cur && g.cur.teamDeadline && g.cur.teamDeadline[teamId]) || g.deadline;
  },
  checkTeamTime(teamId) {
    const dl = this.teamDeadline(teamId);
    if (dl && (this.state.game.paused || Date.now()) > dl + 300) throw this.err('Eure Zeit ist abgelaufen.');
  },

  // Schutzengel: verlorenen Einsatz zurückgeben (wird in resolve aufgerufen)
  angelRefund(teamId, lost) {
    if (lost <= 0 || !this.consumePassive(teamId, 'angel')) return 0;
    const t = this.team(teamId);
    if (t) t.chips += lost;
    return lost;
  },

  marketPublic() {
    const m = this.state.game.market;
    if (!m) return null;
    return { offer: m.offer.map((o) => ({ id: o.id, item: o.item, price: o.price, sold: o.sold })) };
  },

  marketPrivate(teamId) {
    const g = this.state.game;
    const cur = g.cur;
    return {
      inv: this.inv(teamId).map((x) => ({ uid: x.uid, item: x.item })),
      buysLeft: g.step === 'market' && g.market ? MAX_BUYS - (g.market.buys[teamId] || 0) : 0,
      maxInv: MAX_INV,
      fx: cur && cur.fx ? cur.fx[teamId] || null : null,
      fifty: cur && cur.fifty ? cur.fifty[teamId] || null : null,
      spy: cur && cur.spy && cur.spy[teamId] && cur.spy[teamId].step === g.step ? cur.spy[teamId] : null,
      deadline: g.step === 'question' && cur ? this.teamDeadline(teamId) : null,
    };
  },

  marketBot(teamId) {
    const g = this.state.game;
    const t = this.team(teamId);
    if (!t) return;
    if (g.step === 'market' && Math.random() < 0.5) {
      const o = g.market.offer.find((x) => !x.sold && x.price <= t.chips * 0.4);
      if (o && (g.market.buys[teamId] || 0) < MAX_BUYS && this.inv(teamId).length < MAX_INV) this.buyItem(teamId, o.id);
    }
    // Sabotagen und Taschendieb sofort auf ein zufälliges Team
    const others = this.state.teams.filter((x) => x.id !== teamId);
    for (const it of this.inv(teamId).slice()) {
      const def = ITEMS[it.item];
      if (def.sabotage && others.length) {
        try { this.useItem(teamId, it.uid, others[Math.floor(Math.random() * others.length)].id); } catch { /* egal */ }
      }
    }
  },
};

module.exports = { marketMethods, ITEMS, MAX_BUYS, MAX_INV };
