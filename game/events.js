'use strict';
// Zufallsereignisse. Die Figur des Themes ruft sie zwischen zwei Fragen aus.
// Chance 15 % nach jeder Auflösung (außer nach der letzten Frage einer Runde), höchstens eins pro Runde,
// nicht im Finale. Der Moderator kann bei einer Auflösung eins von Hand auslösen. Abschaltbar mit
// settings.events = false, Chance über settings.eventChance.
//
// Schritt 'event' mit Unterphasen:
//   intro    „Ereignis!“, eine verdeckte Karte dreht sich um (Name und Regel). Geht nach INTRO_MS von selbst weiter:
//            Sofort-Ereignisse zum Ergebnis, alle anderen zum Mitmachen
//   play     Mitmachen am Handy (Reaktion, Münzwurf, Zahl) bzw. Challenge in echt (Moderator wählt Sieger)
//   result   Ergebnis
// Beträge steigen pro Runde um 20 %.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

// Aufdecken der Karte: 1,2 s „Ereignis!“, 1,3 s Umdrehen, danach Zeit zum Lesen
const INTRO_MS = 7500;
const { t } = require('./theme');

const EVENTS = {
  luck: { label: 'Glückskeks', kind: 'Sofort', text: 'Ein zufälliges Team findet einen Glückskeks.' },
  treat: { label: 'Spendierlaune', kind: 'Sofort', get text() { return t('event.treat.text'); } },
  leak: { label: 'Jackpot-Leck', kind: 'Sofort', text: 'Der Jackpot leckt, das letzte Team bekommt 10 % davon.' },
  reaction: { get label() { return t('event.reaction.label'); }, kind: 'Handy', text: 'Tippt, sobald „JETZT!“ erscheint. Das schnellste Team gewinnt, wer zu früh tippt, zahlt.' },
  coin: { label: 'Münzwurf', kind: 'Handy', text: 'Setzt bis zu 20 Chips auf Kopf oder Zahl. Richtig verdoppelt den Einsatz.' },
  number: { get label() { return t('event.number.label'); }, kind: 'Handy', get text() { return t('event.number.text'); } },
  challenge: { get label() { return t('event.challenge.label'); }, kind: 'In echt', text: 'Eine Aufgabe in echt. Der Croupier kürt den Sieger.' },
};
const DEFAULT_CHALLENGES = [
  { text: 'Bring mir was!', variants: ['etwas Rotes', 'eine Socke', 'einen Löffel', 'ein Feuerzeug', 'einen Schlüssel', 'einen Kronkorken', 'ein Haargummi', 'eine Münze'] },
  { text: 'Alle auf einem Bein! Das Team, das am längsten komplett auf einem Bein steht, gewinnt.' },
  { text: 'Alle müssen mit beiden Händen den Boden berühren! Das erste komplette Team gewinnt.' },
];
const PLAY_SECONDS = { coin: 25, number: 25, challenge: 30 };

const eventMethods = {
  eventFactor() { return 1 + 0.2 * this.state.game.round; },
  amount(base) { return Math.round(base * this.eventFactor()); },

  // Nach einer Auflösung: kommt ein Ereignis?
  rollEvent() {
    const g = this.state.game;
    const st = this.content.settings;
    if (st.events === false || g.step !== 'reveal') return false;
    if ((g.eventRounds || []).includes(g.round)) return false;
    if (g.slot + 1 >= this.content.rounds[g.round].slots.length) return false; // nur zwischen zwei Fragen
    return Math.random() < (st.eventChance ?? 0.15);
  },

  eventStart(id = null) {
    const g = this.state.game;
    const ids = Object.keys(EVENTS);
    const pick = id && EVENTS[id] ? id : ids[Math.floor(Math.random() * ids.length)];
    g.eventRounds = [...(g.eventRounds || []), g.round];
    g.step = 'event';
    g.deadline = null;
    const e = { id: pick, phase: 'intro', inputs: {}, result: null, data: {} };
    g.event = e;
    if (pick === 'challenge') {
      const list = this.content.challenges || DEFAULT_CHALLENGES;
      const c = list[Math.floor(Math.random() * list.length)];
      e.data.task = c.variants ? `${c.text} Bringt mir ${c.variants[Math.floor(Math.random() * c.variants.length)]}!` : c.text;
    }
    e.startedAt = Date.now();
    e.autoAt = e.startedAt + INTRO_MS;
  },

  eventPlay() {
    const g = this.state.game;
    const e = g.event;
    e.phase = 'play';
    e.inputs = {};
    if (e.id === 'reaction') {
      e.data.goAt = Date.now() + 1500 + Math.round(2000 + Math.random() * 4000); // „JETZT!“ nach 3,5–7,5 s
      g.deadline = null;
      e.autoAt = e.data.goAt + 5000;
    } else {
      g.deadline = Date.now() + PLAY_SECONDS[e.id] * 1000;
      e.autoAt = e.id === 'challenge' ? null : g.deadline; // Challenge: der Moderator entscheidet
    }
  },

  eventRequirePlay(teamId) {
    const g = this.requireStep('event');
    const e = g.event;
    if (e.phase !== 'play') throw this.err('Gerade nicht möglich.');
    if (!this.team(teamId)) throw this.err('Unbekanntes Team.');
    return e;
  },

  // Eingabe vom Handy. reaction: { early } oder { ms }, coin: { side, amount }, number: { value }
  eventInput(teamId, v = {}) {
    const e = this.eventRequirePlay(teamId);
    if (e.id === 'reaction') {
      if (e.inputs[teamId]) return; // erste Eingabe zählt
      if (v.early) e.inputs[teamId] = { early: true };
      else {
        const ms = Math.round(Number(v.ms));
        // Sinnvoller Bereich, sonst als Frühstart werten
        e.inputs[teamId] = ms >= 80 && ms <= 5000 && Date.now() >= e.data.goAt - 1000 ? { ms } : { early: true };
      }
    } else if (e.id === 'coin') {
      if (!['heads', 'tails'].includes(v.side)) throw this.err('Kopf oder Zahl?');
      const t = this.team(teamId);
      const max = Math.min(t.chips, this.amount(20));
      const a = Math.floor(Number(v.amount) || 0);
      if (a < 0 || a > max) throw this.err(`Einsatz zwischen 0 und ${max}.`);
      e.inputs[teamId] = { side: v.side, amount: a };
    } else if (e.id === 'number') {
      const n = Math.floor(Number(v.value));
      if (!(n >= 1 && n <= 10)) throw this.err('Zahl von 1 bis 10.');
      e.inputs[teamId] = { value: n };
    } else throw this.err('Hier gibt es nichts einzugeben.');
    this.commit();
    if (e.id !== 'challenge' && Object.keys(e.inputs).length >= this.state.teams.length && e.id !== 'reaction') this.advance();
    if (e.id === 'reaction' && Object.keys(e.inputs).length >= this.state.teams.length) this.advance();
  },

  // Moderator: Sieger der Challenge (null = keiner)
  eventWinner(teamId) {
    const g = this.requireStep('event');
    const e = g.event;
    if (e.id !== 'challenge' || e.phase !== 'play') throw this.err('Gerade keine Challenge.');
    e.data.winner = teamId === null || teamId === undefined ? null : Number(teamId);
    this.advance();
  },

  eventResolve() {
    const g = this.state.game;
    const e = g.event;
    const teams = this.state.teams;
    const deltas = {};
    const add = (t, d) => { if (!t || !d) return; t.chips += d; deltas[t.id] = (deltas[t.id] || 0) + d; };
    let text = '';
    if (e.id === 'luck') {
      const t = teams[Math.floor(Math.random() * teams.length)];
      add(t, this.amount(30));
      text = `${t.name} findet einen Glückskeks: +${this.amount(30)}!`;
    } else if (e.id === 'treat') {
      teams.forEach((t) => add(t, this.amount(15)));
      text = `Alle bekommen +${this.amount(15)}.`;
    } else if (e.id === 'leak') {
      const last = teams.slice().sort((a, b) => a.chips - b.chips)[0];
      const a = Math.floor(g.jackpot * 0.1);
      g.jackpot -= a;
      add(last, a);
      text = a ? `${last.name} fängt ${a} Chips aus dem Jackpot auf.` : 'Der Jackpot ist leer, es tropft nichts raus.';
    } else if (e.id === 'reaction') {
      const valid = Object.entries(e.inputs).filter(([, x]) => x.ms).sort((a, b) => a[1].ms - b[1].ms);
      const win = valid[0] ? this.team(Number(valid[0][0])) : null;
      add(win, this.amount(40));
      for (const [id, x] of Object.entries(e.inputs)) {
        if (!x.early) continue;
        const t = this.team(Number(id));
        const fee = Math.min(t ? t.chips : 0, this.amount(20));
        if (t) { t.chips -= fee; deltas[t.id] = (deltas[t.id] || 0) - fee; g.jackpot += fee; }
      }
      text = win ? `${win.name} war am schnellsten: ${valid[0][1].ms} ms!` : 'Niemand hat rechtzeitig getippt.';
    } else if (e.id === 'coin') {
      const side = Math.random() < 0.5 ? 'heads' : 'tails';
      e.data.side = side;
      for (const [id, x] of Object.entries(e.inputs)) {
        const t = this.team(Number(id));
        if (!t || !x.amount) continue;
        if (x.side === side) add(t, x.amount);
        else { t.chips -= x.amount; deltas[t.id] = (deltas[t.id] || 0) - x.amount; g.jackpot += x.amount; }
      }
      text = side === 'heads' ? 'Kopf!' : 'Zahl!';
    } else if (e.id === 'number') {
      const secret = 1 + Math.floor(Math.random() * 10);
      e.data.secret = secret;
      const entries = Object.entries(e.inputs);
      const exact = entries.filter(([, x]) => x.value === secret);
      if (exact.length) exact.forEach(([id]) => add(this.team(Number(id)), this.amount(30)));
      else if (entries.length) {
        const best = Math.min(...entries.map(([, x]) => Math.abs(x.value - secret)));
        entries.filter(([, x]) => Math.abs(x.value - secret) === best).forEach(([id]) => add(this.team(Number(id)), this.amount(10)));
      }
      text = t('event.number.result', { n: secret });
    } else if (e.id === 'challenge') {
      const w = e.data.winner !== undefined && e.data.winner !== null ? this.team(e.data.winner) : null;
      add(w, this.amount(40));
      text = w ? `${w.name} gewinnt die Challenge: +${this.amount(40)}!` : 'Diesmal gewinnt keiner.';
    }
    e.phase = 'result';
    e.autoAt = null;
    g.deadline = null;
    e.result = { text, deltas };
  },

  // Weiter im Ereignis. false = Ereignis vorbei
  eventAdvance() {
    const e = this.state.game.event;
    if (e.phase === 'intro') {
      if (EVENTS[e.id].kind === 'Sofort') this.eventResolve();
      else this.eventPlay();
      return true;
    }
    if (e.phase === 'play') { this.eventResolve(); return true; }
    return false;
  },

  eventPublic() {
    const g = this.state.game;
    const e = g.event;
    if (!e) return null;
    const def = EVENTS[e.id];
    return {
      id: e.id, startedAt: e.startedAt || null, label: def.label, kind: def.kind, text: def.text, phase: e.phase,
      task: e.data.task || null, goAt: e.phase === 'play' ? e.data.goAt || null : null,
      maxCoin: this.amount(20), reward: { luck: this.amount(30), treat: this.amount(15), reaction: this.amount(40), number: this.amount(30), near: this.amount(10), challenge: this.amount(40), fee: this.amount(20) },
      submitted: e.phase === 'play' ? Object.keys(e.inputs).map(Number) : [],
      // Eingaben erst im Ergebnis öffentlich
      inputs: e.phase === 'result' ? e.inputs : null,
      side: e.phase === 'result' ? e.data.side || null : null,
      secret: e.phase === 'result' ? e.data.secret || null : null,
      result: e.result,
    };
  },

  eventPrivate(teamId) {
    const e = this.state.game.event;
    return e ? { input: e.inputs[teamId] || null } : null;
  },

  eventBot(teamId) {
    const e = this.state.game.event;
    if (!e || e.phase !== 'play' || e.inputs[teamId]) return;
    if (e.id === 'reaction') {
      if (Date.now() < e.data.goAt) return; // wartet brav
      this.eventInput(teamId, { ms: 200 + Math.round(Math.random() * 300) });
    } else if (e.id === 'coin') this.eventInput(teamId, { side: Math.random() < 0.5 ? 'heads' : 'tails', amount: Math.floor(Math.random() * Math.min(this.team(teamId).chips, this.amount(20))) });
    else if (e.id === 'number') this.eventInput(teamId, { value: 1 + Math.floor(Math.random() * 10) });
  },
};

module.exports = { eventMethods, EVENTS, DEFAULT_CHALLENGES };
