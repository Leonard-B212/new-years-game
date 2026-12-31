'use strict';
// Finale „Ronny hebt ab“ + All-In. Kommt nach dem Zwischenstand der letzten Runde,
// wenn content/leicht.json einen Block "finale" hat: { "boss": [4× trivia], "allIn": trivia }.
//
// Schritt 'finale' mit Unterphasen:
//   cut1–cut4             Zwischensequenz „Ich muss euch was gestehen“ (Nicht-Ronny ist Ronny), abschaltbar
//                         mit settings.finaleCutscene = false
//   intro                 Ronny wird zum Boss, Schatz = Jackpot, Leben = Jackpot (mind. 150)
//   load → question → shot   pro Boss-Frage: Raketen laden (Chips), Frage, Abschuss
//                         richtig: Schaden = Chips (schnellstes richtiges Team ×1,5), Chips zurück
//                         falsch: Chips landen im Schatz (Jackpot)
//   bossEnd               Ronny fällt → Schatz nach Schadensanteil. Überlebt er → Schatz ist weg.
//   allInBet → allInQuestion → allInReveal   beliebiger Teil der Chips, richtig ×2, falsch weg
// Danach ist das Spiel vorbei (Siegerehrung).
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const MIN_HP = 150;
const CRIT = 1.5;
const HP_SHARE = 0.75; // Boss-Leben = 75 % aller Team-Chips (vorläufig, siehe Messung)
const TIMED = ['load', 'question', 'allInBet', 'allInQuestion'];

function invalid(msg) { const e = new Error(msg); e.userFacing = true; throw e; }

const finaleMethods = {
  hasFinale() { return !!(this.content.finale && this.content.finale.boss && this.content.finale.boss.length); },

  finaleStart() {
    const g = this.state.game;
    // Leben wächst mit den Chips im Spiel, sonst fällt Ronny bei reichen Teams in der ersten Frage.
    // Anteil aller Team-Chips (settings.finaleHpShare), mindestens der Jackpot und MIN_HP.
    const share = this.state.settings.bossShare ?? this.content.settings.finaleHpShare ?? HP_SHARE;
    const allChips = this.state.teams.reduce((s, t) => s + t.chips, 0);
    const hp = Math.max(MIN_HP, g.jackpot, Math.round(allChips * share));
    g.step = 'finale';
    g.cur = null;
    g.rule = null; // Rundenregeln gelten im Finale nicht
    g.deadline = null;
    g.finale = {
      phase: this.content.settings.finaleCutscene === false ? 'intro' : 'cut1', q: 0, hp, maxHp: hp, prevHp: hp,
      stakes: {}, drafts: {}, answers: {}, selections: {},
      shot: null, damage: {}, result: null, allIn: null,
    };
  },

  finaleQuestion() {
    const f = this.state.game.finale;
    return f.phase.startsWith('allIn') ? this.content.finale.allIn : this.content.finale.boss[f.q];
  },

  finaleEnter(phase) {
    const g = this.state.game;
    const f = g.finale;
    const st = this.content.settings;
    f.phase = phase;
    g.deadline = null;
    f.autoAt = null;
    // Nach dem letzten Abschuss geht es von selbst weiter (ohne sichtbaren Timer)
    if (phase === 'shot' && (f.hp <= 0 || f.q + 1 >= this.content.finale.boss.length)) f.autoAt = Date.now() + (st.finaleAutoShotSeconds ?? 4.5) * 1000;
    if (phase === 'cut4') f.autoAt = Date.now() + (st.finaleAutoBlastSeconds ?? 4.8) * 1000; // Sprengung und Abheben, dann direkt die Regeln
    if (phase === 'bossEnd' && this.content.finale.allIn) f.autoAt = Date.now() + (st.finaleAutoEndSeconds ?? 9) * 1000;
    if (phase === 'load' || phase === 'allInBet') { f.stakes = {}; f.drafts = {}; g.deadline = Date.now() + st.betSeconds * 1000; }
    if (phase === 'question' || phase === 'allInQuestion') {
      f.answers = {}; f.selections = {};
      g.deadline = Date.now() + (this.finaleQuestion().seconds || 20) * 1000;
    }
  },

  finaleRequire(phases) {
    const g = this.requireStep('finale');
    if (!phases.includes(g.finale.phase)) throw this.err('Gerade nicht möglich.');
    return g.finale;
  },

  // ---------- Einsatz (Raketen bzw. All-In) ----------
  finaleCheckStake(teamId, amount) {
    const t = this.team(teamId);
    const a = Math.floor(Number(amount) || 0);
    if (!t || a < 0 || a > t.chips) throw this.err(`Einsatz muss zwischen 0 und ${t ? t.chips : 0} liegen.`);
    return a;
  },
  finaleStake(teamId, amount) {
    const f = this.finaleRequire(['load', 'allInBet']);
    f.stakes[teamId] = this.finaleCheckStake(teamId, amount);
    delete f.drafts[teamId];
    this.commit();
    this.maybeAdvanceEarly();
  },
  finaleUnstake(teamId) {
    const f = this.finaleRequire(['load', 'allInBet']);
    if (f.stakes[teamId] === undefined) return;
    f.drafts[teamId] = f.stakes[teamId];
    delete f.stakes[teamId];
    this.commit();
  },
  finaleDraft(teamId, amount) {
    let f;
    try { f = this.finaleRequire(['load', 'allInBet']); f.drafts[teamId] = this.finaleCheckStake(teamId, amount); } catch { return; }
    this.store.save(this.state);
  },

  // ---------- Antworten (wie Speed-Trivia, erste Abgabe zählt) ----------
  finaleParse(raw) {
    const q = this.finaleQuestion();
    const v = Number(raw);
    if (!Number.isInteger(v) || v < 0 || v >= q.options.length) invalid('Ungültige Antwort.');
    return v;
  },
  finaleAnswer(teamId, raw) {
    const f = this.finaleRequire(['question', 'allInQuestion']);
    if (f.answers[teamId]) throw this.err('Antwort ist schon abgegeben.');
    let value;
    try { value = this.finaleParse(raw); } catch (e) { throw this.err(e.message); }
    f.answers[teamId] = { value, at: Date.now() };
    this.commit();
    this.maybeAdvanceEarly();
  },
  finaleSelect(teamId, raw) {
    let f;
    try { f = this.finaleRequire(['question', 'allInQuestion']); if (f.answers[teamId]) return; f.selections[teamId] = this.finaleParse(raw); } catch { return; }
    this.store.save(this.state);
  },

  finaleSubmitted() {
    const f = this.state.game.finale;
    if (!f) return [];
    if (f.phase === 'load' || f.phase === 'allInBet') return Object.keys(f.stakes).map(Number);
    if (f.phase === 'question' || f.phase === 'allInQuestion') return Object.keys(f.answers).map(Number);
    return [];
  },
  finaleAllDone() {
    const f = this.state.game.finale;
    return TIMED.includes(f.phase) && this.finaleSubmitted().length >= this.state.teams.length;
  },

  // Einsätze einziehen (eingeloggt oder Entwurf)
  finaleLockStakes() {
    const f = this.state.game.finale;
    const locked = {};
    for (const t of this.state.teams) {
      const a = Math.min(f.stakes[t.id] ?? f.drafts[t.id] ?? 0, t.chips);
      t.chips -= a;
      locked[t.id] = a;
    }
    f.stakes = locked;
    f.drafts = {};
  },
  finaleLockAnswers() {
    const f = this.state.game.finale;
    const now = Date.now();
    for (const [id, value] of Object.entries(f.selections)) if (!f.answers[id]) f.answers[id] = { value, at: now, auto: true };
  },

  // Richtige Teams, schnellste zuerst (Auswahl ohne Abgabe zählt als langsamste)
  finaleRight() {
    const f = this.state.game.finale;
    const q = this.finaleQuestion();
    return this.teamIds().filter((id) => f.answers[id] && f.answers[id].value === q.correct)
      .sort((a, b) => (f.answers[a].auto ? 1 : 0) - (f.answers[b].auto ? 1 : 0) || f.answers[a].at - f.answers[b].at);
  },

  finaleShoot() {
    const g = this.state.game;
    const f = g.finale;
    const right = this.finaleRight();
    const hits = {};
    f.prevHp = f.hp;
    for (const t of this.state.teams) {
      const fired = f.stakes[t.id] || 0;
      const ok = right.includes(t.id);
      const crit = ok && right[0] === t.id && fired > 0;
      const dmg = ok ? Math.round(fired * (crit ? CRIT : 1)) : 0;
      if (ok) t.chips += fired; // Raketen kommen zurück
      else g.jackpot += fired; // Ronny schnappt sie sich
      f.damage[t.id] = (f.damage[t.id] || 0) + dmg;
      f.hp = Math.max(0, f.hp - dmg);
      hits[t.id] = { fired, correct: ok, crit, dmg, answer: f.answers[t.id] ? f.answers[t.id].value : null };
    }
    f.shot = { q: f.q, correct: this.finaleQuestion().correct, hits };
  },

  finaleBossEnd() {
    const g = this.state.game;
    const f = g.finale;
    const treasure = g.jackpot;
    const fallen = f.hp <= 0;
    const payouts = {};
    if (fallen) {
      const total = Object.values(f.damage).reduce((s, d) => s + d, 0) || 1;
      let paid = 0;
      for (const t of this.state.teams) { payouts[t.id] = Math.floor(treasure * (f.damage[t.id] || 0) / total); paid += payouts[t.id]; }
      // Rest durch Abrunden an das Team mit dem meisten Schaden
      const best = this.state.teams.slice().sort((a, b) => (f.damage[b.id] || 0) - (f.damage[a.id] || 0))[0];
      if (best && treasure - paid > 0 && (f.damage[best.id] || 0) > 0) payouts[best.id] += treasure - paid;
      for (const t of this.state.teams) t.chips += payouts[t.id] || 0;
    }
    g.jackpot = 0; // gefallen: verteilt, überlebt: Ronny ist damit abgehauen
    f.result = { fallen, treasure, payouts, damage: { ...f.damage } };
  },

  finaleAllInResolve() {
    const f = this.state.game.finale;
    const q = this.finaleQuestion();
    const teams = {};
    for (const t of this.state.teams) {
      const stake = f.stakes[t.id] || 0;
      const ok = !!f.answers[t.id] && f.answers[t.id].value === q.correct;
      if (ok) t.chips += stake * 2;
      teams[t.id] = { stake, correct: ok, delta: ok ? stake : -stake, answer: f.answers[t.id] ? f.answers[t.id].value : null };
    }
    f.allIn = { correct: q.correct, teams };
  },

  // Weiter im Finale. Gibt false zurück, wenn das Spiel vorbei ist.
  finaleAdvance() {
    const f = this.state.game.finale;
    const boss = this.content.finale.boss;
    switch (f.phase) {
      case 'cut1': this.finaleEnter('cut2'); return true;
      case 'cut2': this.finaleEnter('cut3'); return true;
      case 'cut3': this.finaleEnter('cut4'); return true;
      case 'cut4': this.finaleEnter('intro'); return true;
      case 'intro': this.finaleEnter('load'); return true;
      case 'load': this.finaleLockStakes(); this.finaleEnter('question'); return true;
      case 'question': this.finaleLockAnswers(); this.finaleShoot(); this.finaleEnter('shot'); return true;
      case 'shot':
        if (f.hp <= 0 || f.q + 1 >= boss.length) { this.finaleBossEnd(); this.finaleEnter('bossEnd'); return true; }
        f.q += 1; this.finaleEnter('load'); return true;
      case 'bossEnd':
        if (!this.content.finale.allIn) return false;
        this.finaleEnter('allInBet'); return true;
      case 'allInBet': this.finaleLockStakes(); this.finaleEnter('allInQuestion'); return true;
      case 'allInQuestion': this.finaleLockAnswers(); this.finaleAllInResolve(); this.finaleEnter('allInReveal'); return true;
      default: return false;
    }
  },

  finalePublic() {
    const g = this.state.game;
    const f = g.finale;
    if (!f) return null;
    const showQ = ['question', 'shot', 'allInQuestion', 'allInReveal'].includes(f.phase);
    const q = showQ ? this.finaleQuestion() : null;
    return {
      phase: f.phase, q: f.q + 1, qs: this.content.finale.boss.length, hp: f.hp, maxHp: f.maxHp, prevHp: f.prevHp,
      hasAllIn: !!this.content.finale.allIn,
      question: q ? { text: q.text, options: q.options, category: q.category || '' } : null,
      // Geladene Raketen sind nach dem Laden öffentlich (Spannung), Antworten erst beim Abschuss
      stakes: ['question', 'shot'].includes(f.phase) ? f.stakes : null,
      allInStakes: ['allInQuestion', 'allInReveal'].includes(f.phase) ? f.stakes : null,
      shot: f.phase === 'shot' ? f.shot : null,
      damage: f.damage, result: f.result, allIn: f.phase === 'allInReveal' ? f.allIn : null,
      submitted: this.finaleSubmitted(),
    };
  },

  finalePrivate(teamId) {
    const f = this.state.game.finale;
    if (!f) return null;
    return {
      stake: f.stakes[teamId] ?? null, draft: f.drafts[teamId] ?? null, locked: ['load', 'allInBet'].includes(f.phase) && f.stakes[teamId] !== undefined,
      answer: f.answers[teamId] ? f.answers[teamId].value : null, selection: f.selections[teamId] ?? null,
    };
  },

  finaleBot(teamId) {
    const f = this.state.game.finale;
    const t = this.team(teamId);
    if (!f || !t) return;
    if (f.phase === 'load' && f.stakes[teamId] === undefined) this.finaleStake(teamId, Math.floor(t.chips * Math.random() * 0.4));
    else if (f.phase === 'allInBet' && f.stakes[teamId] === undefined) this.finaleStake(teamId, Math.floor(t.chips * Math.random() * 0.7));
    else if ((f.phase === 'question' || f.phase === 'allInQuestion') && !f.answers[teamId]) {
      const q = this.finaleQuestion();
      this.finaleAnswer(teamId, Math.random() < 0.6 ? q.correct : Math.floor(Math.random() * q.options.length));
    }
  },
};

module.exports = { finaleMethods, MIN_HP, CRIT };
