'use strict';
// Spiellogik. Der Server ist die einzige Wahrheit: Alle Änderungen laufen hierüber,
// danach wird gespeichert und an alle Clients verteilt.
//
// Ablauf: lobby → playing (Runde → Slot → Schritt) → end
// Schritte: roundIntro → [Schritte des Fragetyps] → … → roundEnd → market → roulette (Pause, nicht nach der letzten Runde)
//   Höher oder tiefer: announce → chain (Unterphasen in game/chain.js) → reveal
//   Zündschnur: announce → fuse (game/fuse.js) → reveal
//   Wett-Fragen: announce → bet → question → raise → reveal
//   Speed-Trivia: question → reveal
const crypto = require('crypto');
const { TYPES, BET_STEPS } = require('./types');
const { chainMethods } = require('./chain');
const { fuseMethods } = require('./fuse');
const { rouletteMethods } = require('./roulette');
const { ruleMethods, HOUSE_CHIPS } = require('./rules');
const { finaleMethods } = require('./finale');
const { marketMethods } = require('./market');
const { eventMethods } = require('./events');
const { missionMethods } = require('./missions');
const { t, theme } = require('./theme');

const MAX_TEAMS = 6;
const START_CHIPS = 100;
// Teamfarben = Pokerchip-Designs (siehe public/shared/ui.js)
const TEAM_COLORS = ['#7a1f2b', '#1d4e89', '#0f5132', '#0b0b0d', '#f5efe0', '#4b2a6b'];
const TIMED_STEPS = ['bet', 'question', 'raise', 'chain', 'fuse', 'roulette', 'finale', 'market', 'event'];

function initialState() {
  return {
    version: 2,
    phase: 'lobby',
    settings: { requireApp: true },
    teams: [],
    nextTeamId: 1,
    game: null,
  };
}

class GameError extends Error {}

class Engine {
  constructor(store, content, onChange = () => {}, opts = {}) {
    this.store = store;
    this.content = content;
    this.onChange = onChange;
    this.botDelay = opts.botDelay || [800, 3000];
    this.state = Object.assign(initialState(), store.load() || {});
    // Alter Spielstand ohne Spieldaten (vor der Phasen-Engine) → zurück in die Lobby
    if (this.state.phase !== 'lobby' && !this.state.game) this.state.phase = 'lobby';
    // Ältere Spielstände um neue Felder ergänzen
    const cur = this.state.game && this.state.game.cur;
    if (cur) { cur.betDrafts = cur.betDrafts || {}; cur.selections = cur.selections || {}; }
    this.presence = new Map();
    this.deadlineTimer = null;
    this.botTimers = [];
    this.resumeTimers();
  }

  // =====================================================================
  // Sichten
  // =====================================================================
  publicState() {
    const s = this.state;
    return {
      phase: s.phase,
      title: this.content.title,
      theme: theme().id, // Ansichten laden neu, wenn es nicht zu ihrem geladenen Theme passt
      settings: s.settings,
      maxTeams: MAX_TEAMS,
      teams: s.teams.map((t) => ({
        id: t.id, name: t.name, color: t.color, chips: t.chips, isBot: !!t.isBot, connected: this.isConnected(t),
      })),
      game: this.publicGame(),
      hasFinale: this.hasFinale(),
      missions: this.missionsPublic(), // Geheimaufträge: Status, Text erst nach dem Aufdecken
      // Entwickler-Werkzeuge: nur Fragetypen pro Slot, keine Inhalte
      dev: s.settings.devTools ? { rounds: this.content.rounds.map((r) => r.slots.map((sl) => TYPES[sl.type].label)), finale: this.hasFinale() } : null,
    };
  }

  publicGame() {
    const g = this.state.game;
    if (!g) return null;
    const rounds = this.content.rounds;
    const base = {
      round: g.round + 1, rounds: rounds.length, step: g.step, deadline: g.deadline, jackpot: g.jackpot,
      paused: g.paused || null, // Pause: Zeitpunkt, ab dem alle Uhren stehen
      tutorial: !!this.content.settings.tutorial, // Proberunde: Beamer zeigt Erklärkarten statt Ronny
      betUi: this.state.settings.betUi || 'box', // Wett-Menü: Chipbox (Standard) oder klassisch
      epoch: g.epoch || 0, // ändert sich beim Springen, damit Animationen wieder abspielen
      rule: g.rule || null, // Ronnys Rundenregel (öffentlich)
      announce: g.announce || null, // Ansage des Dealers (Sabotage), ohne Absender
    };
    if (g.step === 'market') {
      base.market = this.marketPublic();
      return base;
    }
    if (g.step === 'event') {
      base.event = this.eventPublic();
      return base;
    }
    if (g.step === 'roulette') {
      base.roulette = this.roulettePublic();
      return base;
    }
    if (g.step === 'finale') {
      base.finale = this.finalePublic();
      return base;
    }
    if (g.step === 'roundIntro' || g.step === 'roundEnd') {
      base.slotsOverview = (rounds[g.round] || { slots: [] }).slots.map((sl) => TYPES[sl.type].label);
      return base;
    }
    if (!g.cur) return base;
    const q = this.slot();
    const type = TYPES[q.type];
    const cur = g.cur;
    Object.assign(base, {
      slot: g.slot + 1, slots: rounds[g.round].slots.length,
      type: q.type, typeLabel: type.label, typeHint: type.hint, category: q.category || '',
      withBets: this.betsOn(type),
      submitted: this.submittedIds(),
    });
    const stepIdx = this.stepsOf(type).indexOf(g.step);
    if (stepIdx >= this.stepsOf(type).indexOf('question')) base.question = type.publicQuestion(q, cur);
    if (g.step === 'bet') base.odds = cur.oddsPreview;
    if (g.step === 'raise') base.raiseInfo = { answers: this.anonymousAnswers(), betting: this.teamIds().filter((id) => this.stakeOf(id) > 0) };
    if (g.step === 'reveal') base.result = cur.result;
    if (q.type === 'chain') base.chain = this.chainPublic();
    if (q.type === 'fuse') { base.fuse = this.fusePublic(); delete base.question; }
    return base;
  }

  // Proberunde: Handy-Tipp gesehen (pro Team einmal, übersteht Neuladen)
  tipSeen(teamId, key) {
    if (!this.team(teamId) || typeof key !== 'string' || !/^[a-zA-Z]{1,20}$/.test(key)) return;
    const tips = this.state.tips || (this.state.tips = {});
    const list = tips[teamId] || (tips[teamId] = []);
    if (list.includes(key) || list.length >= 40) return;
    list.push(key);
    this.commit();
  }

  privateState(teamId) {
    const t = this.team(teamId);
    if (!t) return null;
    const me = { team: { id: t.id, name: t.name, color: t.color, chips: t.chips }, minBet: this.state.game ? this.minBet(teamId) : 0 };
    const g = this.state.game;
    if (g && g.cur) {
      const cur = g.cur;
      me.bet = cur.bets[teamId] || null;
      me.lockedBet = cur.lockedBets[teamId] ?? null;
      me.side = cur.lockedSide[teamId] || null;
      me.answer = cur.answers[teamId] ? cur.answers[teamId].value : null;
      me.selection = cur.selections[teamId] ?? null;
      me.betDraft = cur.betDrafts[teamId] || null;
      me.raise = cur.raises[teamId] || null;
      if (this.hasRule('house')) me.house = HOUSE_CHIPS; // Aufs Haus: Gratis-Chips auf der Wette
      if (cur.result) me.result = cur.result.teams[teamId] || null;
      if (cur.chain) me.chain = this.chainPrivate(teamId);
    }
    if (g && g.step === 'finale') me.finale = this.finalePrivate(teamId);
    if (g && g.step === 'event') me.event = this.eventPrivate(teamId);
    if (g) me.mission = this.missionPrivate(teamId);
    if (g) me.market = this.marketPrivate(teamId); // Inventar und Wirkungen, nur für dieses Team
    if (g && this.content.settings.tutorial) me.tips = (this.state.tips && this.state.tips[teamId]) || [];
    return me;
  }

  submittedIds() {
    const g = this.state.game;
    const cur = g.cur;
    const ids = g.step === 'bet' ? Object.keys(cur.bets)
      : g.step === 'question' ? Object.keys(cur.answers)
        : g.step === 'raise' ? Object.keys(cur.raises)
          : g.step === 'chain' && cur.chain ? Object.keys(cur.chain.locked) : [];
    return ids.map(Number);
  }

  // Antworten ohne Teamnamen für die Nachlegen-Phase
  anonymousAnswers() {
    const g = this.state.game;
    const q = this.slot();
    const vals = Object.values(g.cur.answers).map((a) => a.value);
    if (q.type === 'sort') return vals.map((order) => order.map((i) => q.items[i]));
    return vals.slice().sort((a, b) => a - b);
  }

  // =====================================================================
  // Hilfen
  // =====================================================================
  team(id) { return this.state.teams.find((t) => t.id === id) || null; }
  teamByToken(token) { return token ? this.state.teams.find((t) => t.token === token) || null : null; }
  isConnected(t) { return !!t.isBot || (this.presence.get(t.id) || 0) > 0; }
  slot() { const g = this.state.game; return this.content.rounds[g.round].slots[g.slot]; }
  teamIds() { return this.state.teams.map((t) => t.id); }

  commit() {
    this.store.save(this.state);
    this.onChange();
  }

  setPresence(teamId, delta) {
    this.presence.set(teamId, Math.max(0, (this.presence.get(teamId) || 0) + delta));
    this.onChange();
  }

  cleanName(name) {
    const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!n) throw new GameError('Bitte einen Teamnamen eingeben.');
    return n;
  }

  newTeam(name, isBot) {
    const s = this.state;
    const used = new Set(s.teams.map((t) => t.color));
    return {
      id: s.nextTeamId++, name, color: TEAM_COLORS.find((c) => !used.has(c)) || TEAM_COLORS[0],
      chips: START_CHIPS, token: crypto.randomBytes(16).toString('hex'), isBot: !!isBot,
    };
  }

  // =====================================================================
  // Team-Aktionen
  // =====================================================================
  join(rawName) {
    const s = this.state;
    if (s.phase !== 'lobby') throw new GameError('Das Spiel läuft schon. Frag den Moderator.');
    if (s.teams.length >= MAX_TEAMS) throw new GameError(`Maximal ${MAX_TEAMS} Teams.`);
    const name = this.cleanName(rawName);
    if (s.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new GameError('Der Name ist schon vergeben.');
    const team = this.newTeam(name, false);
    s.teams.push(team);
    this.commit();
    return team;
  }

  // Einsatz + optionale Seitenwette, änderbar bis die Wettphase endet
  placeBet(teamId, input = {}) {
    const g = this.requireStep('bet');
    g.cur.bets[teamId] = this.validateBet(teamId, input);
    this.commit();
    this.maybeAdvanceEarly();
  }

  // Eingeloggten Einsatz wieder lösen: bleibt als Entwurf stehen und zählt bei Zeitablauf weiter
  unbet(teamId) {
    const g = this.requireStep('bet');
    const b = g.cur.bets[teamId];
    if (!b) return;
    g.cur.betDrafts[teamId] = b;
    delete g.cur.bets[teamId];
    this.commit();
  }

  // Entwurf: wird still gespeichert und gilt, falls die Zeit abläuft, bevor bestätigt wurde
  draftBet(teamId, input = {}) {
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g || g.step !== 'bet') return; // Entwürfe nie mit Fehler beantworten
    try { g.cur.betDrafts[teamId] = this.validateBet(teamId, input); } catch { /* ungültige Entwürfe ignorieren */ }
    this.store.save(this.state);
  }

  validateBet(teamId, { amount = 0, side = null } = {}) {
    const t = this.team(teamId);
    const a = Math.floor(Number(amount) || 0);
    const min = this.minBet(teamId);
    if (a < 0 || a > t.chips) throw new GameError(`Einsatz muss zwischen 0 und ${t.chips} liegen.`);
    let sb = null;
    if (side && Number(side.amount) > 0) {
      if (a > 0) throw new GameError('Entweder auf euch oder auf ein anderes Team setzen.');
      const target = Number(side.target);
      const sa = Math.floor(Number(side.amount));
      if (target === teamId || !this.team(target)) throw new GameError('Ungültiges Ziel für die Seitenwette.');
      if (!['right', 'wrong'].includes(side.pick)) throw new GameError('Richtig oder falsch wählen.');
      if (sa > t.chips - a) throw new GameError('So viele Chips hast du nicht.');
      sb = { target, pick: side.pick, amount: sa };
    }
    if (a + (sb ? sb.amount : 0) < Math.min(min, t.chips)) throw new GameError(`Mindestens ${min} Chips setzen.`);
    return { amount: a, side: sb };
  }

  answer(teamId, raw) {
    const g = this.requireStep('question');
    const q = this.slot();
    const type = TYPES[q.type];
    if (type.lockOnFirstAnswer && g.cur.answers[teamId]) throw new GameError('Antwort ist schon abgegeben.');
    this.checkTeamTime(teamId); // Zeitdieb/Zeitplus
    let value;
    try { value = type.parseAnswer(q, raw, g.cur); } catch (e) { throw new GameError(e.message); }
    g.cur.answers[teamId] = { value, at: Date.now() };
    this.commit();
    this.maybeAdvanceEarly();
  }

  // Abgegebene Antwort wieder lösen (nicht bei Speed-Trivia): bleibt als Auswahl stehen
  unanswer(teamId) {
    const g = this.requireStep('question');
    const q = this.slot();
    if (TYPES[q.type].lockOnFirstAnswer) throw new GameError('Bei Speed-Trivia ist die Abgabe endgültig.');
    const a = g.cur.answers[teamId];
    if (!a) return;
    g.cur.selections[teamId] = a.value;
    delete g.cur.answers[teamId];
    this.commit();
  }

  // Auswahl ohne Abgeben: zählt automatisch, wenn die Zeit abläuft
  select(teamId, raw) {
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g || g.step !== 'question' || g.cur.answers[teamId]) return;
    try { this.checkTeamTime(teamId); } catch { return; }
    const q = this.slot();
    try { g.cur.selections[teamId] = TYPES[q.type].parseAnswer(q, raw, g.cur); } catch { return; }
    this.store.save(this.state);
  }

  // Eine Wette pro Frage: entweder auf sich selbst (lockedBets) oder auf ein anderes Team (lockedSide)
  stakeOf(teamId) {
    const cur = this.state.game && this.state.game.cur;
    if (!cur) return 0;
    return (cur.lockedBets[teamId] || 0) + (cur.lockedSide[teamId] ? cur.lockedSide[teamId].amount : 0);
  }

  raise(teamId, choice) {
    const g = this.requireStep('raise');
    const stake = this.stakeOf(teamId);
    if (stake <= 0) throw new GameError('Ihr habt keinen Einsatz gesetzt.');
    if (!['stay', 'double', 'fold'].includes(choice)) throw new GameError('Ungültige Wahl.');
    if (choice === 'fold' && this.hasRule('noFold')) throw new GameError('Kein Zurück: Aussteigen ist diese Runde verboten.');
    if (choice === 'double' && this.team(teamId).chips < stake) throw new GameError('Nicht genug Chips zum Verdoppeln.');
    g.cur.raises[teamId] = choice;
    this.commit();
    this.maybeAdvanceEarly();
  }

  err(msg) { return new GameError(msg); }

  requireStep(step) {
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g || g.step !== step) throw new GameError('Gerade nicht möglich.');
    return g;
  }

  // =====================================================================
  // Ablauf
  // =====================================================================
  startGame() {
    this.state.phase = 'playing';
    this.state.game = { round: 0, slot: 0, step: 'roundIntro', deadline: null, jackpot: 0, cur: null };
    this.drawRule();
    this.dealMissions();
  }

  advance() {
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g) throw new GameError('Das Spiel läuft nicht.');
    if (g.paused) this.unpause(); // Weiter beendet auch die Pause
    this.clearTimers();

    if (g.step === 'roundIntro') {
      g.slot = 0;
      this.enterSlot();
    } else if (g.step === 'roundEnd') {
      if (g.round + 1 >= this.content.rounds.length) {
        if (this.hasFinale()) {
          this.finaleStart(); // Finale „Ronny hebt ab“
          this.resumeTimers();
        } else {
          this.state.phase = 'end';
          g.step = null;
          g.deadline = null;
        }
      } else if (this.content.settings.market !== false) {
        // Pause: erst der Schwarzmarkt, dann das Roulette
        this.marketStart();
        this.resumeTimers();
      } else {
        this.enterBreakRoulette();
      }
    } else if (g.step === 'market') {
      g.deadline = null;
      this.enterBreakRoulette();
    } else if (g.step === 'finale') {
      if (this.finaleAdvance()) { this.resumeTimers(); this.commit(); return; }
      this.state.phase = 'end';
      g.step = null;
      g.deadline = null;
    } else if (g.step === 'event') {
      if (this.eventAdvance()) { this.resumeTimers(); this.commit(); return; }
      this.afterSlot();
    } else if (g.step === 'roulette') {
      if (this.rouletteAdvance()) { this.resumeTimers(); this.commit(); return; }
      g.roulette.phase = 'closed';
      this.nextRound();
    } else {
      const type = TYPES[this.slot().type];
      const leaving = g.step;
      // Kette läuft über mehrere Unterphasen, erst danach geht es zur Auflösung
      if (leaving === 'chain' && this.chainAdvance()) { this.resumeTimers(); this.commit(); return; }
      if (leaving === 'bet') this.lockBets();
      if (leaving === 'question') this.lockSelections();
      if (leaving === 'raise') this.applyRaises();
      let next = this.stepsOf(type)[this.stepsOf(type).indexOf(leaving) + 1];
      // Nachlegen überspringen, wenn niemand etwas gesetzt hat
      if (next === 'raise' && !this.teamIds().some((id) => this.stakeOf(id) > 0)) next = 'reveal';
      if (!next) {
        // Zwischen zwei Fragen kann Ronny ein Zufallsereignis ausrufen
        if (leaving === 'reveal' && this.rollEvent()) { this.eventStart(); this.resumeTimers(); } else this.afterSlot();
      } else {
        this.enterStep(next);
      }
    }
    this.commit();
  }

  // ---------- Entwickler-Werkzeuge (nur mit settings.devTools) ----------
  // target: 'intro' | 'slot' | 'roulette' | 'end'. Chips bleiben, wie sie sind.
  devJump({ round = 0, slot = 0, target = 'slot' } = {}) {
    const s = this.state;
    if (!s.settings.devTools) throw new GameError('Entwickler-Werkzeuge sind aus.');
    const rounds = this.content.rounds;
    const r = Math.max(0, Math.min(rounds.length - 1, Math.floor(Number(round) || 0)));
    if (s.phase === 'lobby') {
      if (s.teams.length < 2) throw new GameError('Mindestens 2 Teams nötig.');
      this.startGame();
    }
    this.clearTimers();
    s.phase = 'playing';
    const g = s.game;
    g.epoch = (g.epoch || 0) + 1;
    g.paused = null;
    g.round = r;
    g.cur = null;
    g.deadline = null;
    if (!g.rule || g.rule.round !== r || target === 'intro') this.drawRule();
    if (target === 'end') { s.phase = 'end'; g.step = null; }
    else if (target === 'intro') { g.slot = 0; g.step = 'roundIntro'; }
    else if (target === 'roulette') { g.step = 'roulette'; this.rouletteStart(); }
    else if (target === 'market') { this.marketStart(); }
    else if (target === 'finale') { if (!this.hasFinale()) throw new GameError('Kein Finale im Inhalt.'); g.round = rounds.length - 1; this.finaleStart(); }
    else {
      g.slot = Math.max(0, Math.min(rounds[r].slots.length - 1, Math.floor(Number(slot) || 0)));
      this.enterSlot();
    }
    this.resumeTimers();
    this.commit();
  }

  // Eine Frage zurück (Rundenstart → letzte Frage der Runde davor)
  devBack() {
    const g = this.state.game;
    if (this.state.phase === 'end') return this.devJump({ round: this.content.rounds.length - 1, slot: 99 });
    if (!g) throw new GameError('Das Spiel läuft nicht.');
    if (g.step === 'roulette' || g.step === 'roundEnd') return this.devJump({ round: g.round, slot: 99 });
    if (g.step === 'roundIntro') return g.round > 0 ? this.devJump({ round: g.round - 1, slot: 99 }) : this.devJump({ round: 0, target: 'intro' });
    if (g.slot > 0) return this.devJump({ round: g.round, slot: g.slot - 1 });
    return this.devJump({ round: g.round, target: 'intro' });
  }

  // Nach der Auflösung (oder einem Ereignis): nächste Frage oder Zwischenstand
  afterSlot() {
    const g = this.state.game;
    if (g.slot + 1 >= this.content.rounds[g.round].slots.length) {
      g.step = 'roundEnd';
      g.deadline = null;
      g.cur = null;
    } else {
      g.slot += 1;
      this.enterSlot();
    }
  }

  enterBreakRoulette() {
    const g = this.state.game;
    if (this.content.settings.roulette !== false) {
      // Pause: Raketen-Roulette, der Moderator entscheidet, wann es weitergeht
      g.step = 'roulette';
      g.cur = null;
      this.rouletteStart();
      this.resumeTimers();
    } else {
      this.nextRound();
    }
  }

  nextRound() {
    const g = this.state.game;
    g.round += 1;
    g.slot = 0;
    g.cur = null;
    g.step = 'roundIntro';
    g.deadline = null;
    this.drawRule();
  }

  // Schrittfolge eines Fragetyps. In der Proberunde bekommt auch Speed-Trivia eine Ansage (für die Erklärkarte).
  // Speed-Trivia mit Wette (settings.triviaBets, Standard in Fragen-Dateien): gleicher Ablauf wie die Wettfragen
  betsOn(type) { return type.withBets || (type === TYPES.trivia && this.content.settings.triviaBets === true); }

  stepsOf(type) {
    if (type === TYPES.trivia && this.betsOn(type)) return BET_STEPS;
    if (this.content.settings.tutorial && type.steps[0] !== 'announce') return ['announce', ...type.steps];
    return type.steps;
  }

  enterSlot() {
    const g = this.state.game;
    const q = this.slot();
    const type = TYPES[q.type];
    g.cur = {
      prep: type.prepare ? type.prepare(q) : {},
      bets: {}, betDrafts: {}, lockedBets: {}, lockedSide: {}, oddsPreview: null,
      answers: {}, selections: {}, raises: {}, result: null,
    };
    this.enterStep(this.stepsOf(type)[0]);
  }

  enterStep(step) {
    const g = this.state.game;
    g.step = step;
    g.deadline = null;
    const q = this.slot();
    const type = TYPES[q.type];
    const st = this.content.settings;
    if (step === 'bet') { g.cur.oddsPreview = this.computeOdds(); g.deadline = Date.now() + st.betSeconds * 1000; }
    if (step === 'question') { g.deadline = Date.now() + (q.seconds || type.seconds) * 1000; this.applyPendingAtQuestion(); }
    if (step === 'raise') g.deadline = Date.now() + st.raiseSeconds * 1000;
    if (step === 'chain') this.chainStart();
    if (step === 'fuse') this.fuseStart();
    if (step === 'reveal') { if (q.type === 'chain') this.chainResolve(); else if (q.type === 'fuse') this.fuseResolve(); else this.resolve(); }
    this.resumeTimers();
  }

  // Alle haben gehandelt → nicht auf den Timer warten
  maybeAdvanceEarly() {
    const g = this.state.game;
    if (!g || g.paused || !TIMED_STEPS.includes(g.step) || g.step === 'roulette' || g.step === 'market' || g.step === 'event') return;
    if (g.step === 'finale') { if (this.finaleAllDone()) this.advance(); return; }
    if (g.step === 'chain') {
      const active = this.chainActive();
      if (g.cur.chain.phase !== 'flip' && active.length && active.every((id) => g.cur.chain.locked[id])) this.advance();
      return;
    }
    const need = g.step === 'raise'
      ? this.teamIds().filter((id) => this.stakeOf(id) > 0).length
      : this.state.teams.length;
    if (this.submittedIds().length >= need) this.advance();
  }

  // Quote für Seitenwetten nach Trefferquote: Wie oft lag das Team bei Wettfragen bisher „richtig“?
  // Start (noch keine Treffer): Schätzung aus dem Chipstand, 4 Teams → Erster ×2,5, Letzter ×3,6.
  // Mit jeder Wettfrage zählt die echte Trefferquote mehr (wie 3 gedachte Fragen Vorwissen).
  // Gleichstände und leichte Fragen treiben die Trefferquote hoch und drücken die Quote von selbst.
  // Im Schnitt ~0,9 zurück, etwas unter der Selbstwette, damit die eigene Antwort das Spiel bleibt.
  computeOdds(kind) {
    const g = this.state.game;
    let q = null;
    try { q = g ? this.slot() : null; } catch { q = null; }
    kind = kind || (q && q.type === 'trivia' ? 'trivia' : 'place');
    const all = (g && g.oddsStats) || {};
    const stats = all[kind] || (kind === 'place' && all.qs !== undefined ? all : null) || { qs: 0, hits: {} };
    const teams = this.state.teams.slice().sort((a, b) => b.chips - a.chips);
    const n = Math.max(teams.length, 2);
    const PRIOR = 3;
    const odds = {};
    teams.forEach((t) => {
      const rank = 1 + teams.filter((o) => o.chips > t.chips).length;
      const f = teams.length > 1 ? (rank - 1) / (teams.length - 1) : 0;
      // Erster trifft öfter als der Letzte. Speed-Trivia: richtige Antwort ist viel häufiger als Platz 1
      const p0 = kind === 'trivia' ? 0.65 - 0.15 * f : 1 / (n * (0.7 + 0.3 * f));
      const p = ((stats.hits[t.id] || 0) + PRIOR * p0) / (stats.qs + PRIOR);
      const extra = this.hasRule('side3') ? 1 : 0; // Rundenregel: eine Quote mehr
      const r1 = (v) => Math.round(v * 10) / 10;
      odds[t.id] = {
        right: r1(Math.min(5, Math.max(1.2, 0.9 / p)) + extra),
        wrong: r1(Math.min(4, Math.max(1.1, 0.9 / (1 - p))) + extra),
      };
    });
    return odds;
  }

  // Trefferquote für die Quoten mitzählen (nur Fragen mit Wetten)
  countOddsStats(scores, kind = 'place') {
    const g = this.state.game;
    if (!g.oddsStats || g.oddsStats.qs !== undefined) g.oddsStats = { place: g.oddsStats && g.oddsStats.qs !== undefined ? g.oddsStats : { qs: 0, hits: {} } };
    const st = g.oddsStats[kind] || (g.oddsStats[kind] = { qs: 0, hits: {} });
    st.qs += 1;
    for (const [id, sc] of Object.entries(scores)) if (sc && sc.correct) st.hits[id] = (st.hits[id] || 0) + 1;
  }

  // Nicht abgegebene Auswahl wird zur Antwort, zählt aber als langsamste
  lockSelections() {
    const cur = this.state.game.cur;
    const now = Date.now();
    for (const [id, value] of Object.entries(cur.selections)) {
      if (!cur.answers[id]) cur.answers[id] = { value, at: now, auto: true };
    }
  }

  lockBets() {
    const g = this.state.game;
    const cur = g.cur;
    for (const t of this.state.teams) {
      const b = cur.bets[t.id] || cur.betDrafts[t.id] || { amount: 0, side: null };
      const min = this.minBet(t.id);
      const hasSide = !!(b.side && this.team(b.side.target) && b.side.amount > 0);
      // Eine Wette: mit Seitenwette nichts auf sich selbst; Pflichteinsatz gilt für die eine Wette
      const amount = hasSide ? 0 : Math.min(Math.max(b.amount, min), t.chips);
      t.chips -= amount;
      cur.lockedBets[t.id] = amount;
      if (hasSide) {
        const sa = Math.min(Math.max(b.side.amount, min), t.chips);
        if (sa > 0) {
          t.chips -= sa;
          const odds = cur.oddsPreview[b.side.target] ? cur.oddsPreview[b.side.target][b.side.pick] : 2;
          cur.lockedSide[t.id] = { ...b.side, amount: sa, odds };
        }
      }
      // Rundenregel „Aufs Haus“: Gratis-Chips kommen auf die eine Wette (Seitenwette oder Selbstwette)
      if (this.hasRule('house')) {
        cur.house = cur.house || {};
        cur.house[t.id] = HOUSE_CHIPS;
        if (cur.lockedSide[t.id]) cur.lockedSide[t.id].amount += HOUSE_CHIPS;
        else cur.lockedBets[t.id] += HOUSE_CHIPS;
      }
    }
  }

  applyRaises() {
    const g = this.state.game;
    const cur = g.cur;
    for (const [id, choice] of Object.entries(cur.raises)) {
      const t = this.team(Number(id));
      const side = cur.lockedSide[id];
      const stake = this.stakeOf(Number(id)); // gilt für die eine Wette, egal ob auf sich oder ein anderes Team
      if (!t || stake <= 0) continue;
      if (choice === 'double' && t.chips >= stake) {
        t.chips -= stake;
        if (side) side.amount = stake * 2; else cur.lockedBets[id] = stake * 2;
      } else if (choice === 'fold') {
        const refund = Math.floor(stake / 2);
        t.chips += refund;
        g.jackpot += stake - refund;
        cur.lockedBets[id] = 0;
        if (side) delete cur.lockedSide[id];
        cur.folded = cur.folded || {};
        cur.folded[id] = stake;
      }
    }
  }

  resolve() {
    const g = this.state.game;
    const cur = g.cur;
    const q = this.slot();
    const type = TYPES[q.type];
    const ids = this.teamIds();
    const scores = type.score(q, cur.answers, cur, ids);
    const teams = {};
    for (const t of this.state.teams) {
      const sc = { ...scores[t.id] };
      if (this.hasRule('double')) sc.base *= 2; // Rundenregel: doppelte Grundgewinne
      if (this.hasRule('high')) sc.multiplier *= 1.5; // Rundenregel High Roller: ×3 statt ×2
      const bet = cur.lockedBets[t.id] || 0;
      const returned = Math.round(bet * sc.multiplier);
      t.chips += sc.base + returned;
      // Schutzengel aus dem Schwarzmarkt: verlorener Einsatz kommt zurück
      const angel = returned < bet ? this.angelRefund(t.id, bet - returned) : 0;
      // Rundenregel Versicherung: vom Rest kommt die Hälfte zurück
      const insured = returned < bet && this.hasRule('insure') ? Math.floor((bet - returned - angel) / 2) : 0;
      t.chips += insured;
      if (returned < bet) g.jackpot += bet - returned - angel - insured;
      const folded = cur.folded ? cur.folded[t.id] || 0 : 0;
      const house = cur.house ? cur.house[t.id] || 0 : 0; // Gratis-Chips: stecken im Einsatz, waren aber nie eigene
      teams[t.id] = {
        answer: cur.answers[t.id] ? cur.answers[t.id].value : null,
        correct: sc.correct, detail: sc.detail, base: sc.base, bet, returned, folded, angel, insured, house,
        delta: sc.base + returned + angel + insured + house - bet - (folded ? folded - Math.floor(folded / 2) : 0),
      };
    }
    // Seitenwetten
    for (const [id, sb] of Object.entries(cur.lockedSide)) {
      const t = this.team(Number(id));
      const target = scores[sb.target];
      if (!t || !target) continue;
      const win = (sb.pick === 'right') === target.correct;
      const payout = win ? Math.round(sb.amount * sb.odds) : 0;
      const insured = !win && this.hasRule('insure') ? Math.floor(sb.amount / 2) : 0;
      t.chips += payout + insured;
      if (!win) g.jackpot += sb.amount - insured;
      teams[id].side = { ...sb, win, payout, insured };
      teams[id].delta += payout + insured - sb.amount;
    }
    if (this.betsOn(type)) this.countOddsStats(scores, q.type === 'trivia' ? 'trivia' : 'place');
    cur.result = { solution: type.solution(q, cur), teams };
  }

  // =====================================================================
  // Timer und Bots
  // =====================================================================
  // Pause: alle Uhren anhalten. Beim Fortsetzen rücken alle Zeitpunkte um die Pausendauer nach hinten.
  pause() {
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g) throw new GameError('Das Spiel läuft nicht.');
    if (g.paused) return;
    g.paused = Date.now();
    this.clearTimers();
  }

  unpause() {
    const g = this.state.game;
    if (!g || !g.paused) return;
    const shift = Date.now() - g.paused;
    g.paused = null;
    const KEYS = new Set(['deadline', 'autoAt', 'goAt', 'startedAt', 'explodeAt', 'burnUntil', 'fogUntil']);
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === 'number' && v > 1e12 && KEYS.has(k)) o[k] = v + shift;
        else if (k === 'teamDeadline' && v && typeof v === 'object') for (const id of Object.keys(v)) v[id] += shift;
        else if (v && typeof v === 'object') walk(v);
      }
    };
    walk(g);
  }

  clearTimers() {
    clearTimeout(this.deadlineTimer);
    this.deadlineTimer = null;
    this.botTimers.forEach(clearTimeout);
    this.botTimers = [];
  }

  // Wird nach jedem Schrittwechsel und nach einem Neustart aufgerufen
  resumeTimers() {
    this.clearTimers();
    const g = this.state.game;
    if (this.state.phase !== 'playing' || !g || g.paused || !TIMED_STEPS.includes(g.step)) return;
    const keyOf = (h) => `${h.round}/${h.slot}/${h.step}`
      + (h.step === 'chain' && h.cur.chain ? `/${h.cur.chain.link}/${h.cur.chain.phase}` : '')
      + (h.step === 'fuse' && h.cur.fuse ? `/${h.cur.fuse.passes}` : '')
      + (h.step === 'roulette' && h.roulette ? `/${h.roulette.spin}/${h.roulette.phase}` : '')
      + (h.step === 'finale' && h.finale ? `/${h.finale.q}/${h.finale.phase}` : '')
      + (h.step === 'event' && h.event ? `/${h.event.id}/${h.event.phase}` : '');
    const key = keyOf(g);
    const still = () => { const h = this.state.game; return h && keyOf(h) === key; };
    // Bei der Zündschnur ist der Knall-Zeitpunkt geheim und steht nicht in g.deadline
    const extra = g.step === 'question' && g.cur && g.cur.teamDeadline ? Object.values(g.cur.teamDeadline) : [];
    const until = g.step === 'fuse' && g.cur.fuse ? g.cur.fuse.explodeAt
      : g.step === 'finale' && g.finale && g.finale.autoAt ? g.finale.autoAt
        : g.step === 'event' && g.event ? g.event.autoAt || null
        : g.deadline && Math.max(g.deadline, ...extra);
    if (until) {
      // Zündschnur: Weitergeben ändert den Schlüssel, der Knall darf trotzdem nicht verloren gehen
      const ok = g.step === 'fuse' ? () => { const h = this.state.game; return h && h.step === 'fuse'; } : still;
      this.deadlineTimer = setTimeout(() => { if (ok()) this.advance(); }, Math.max(0, until - Date.now()));
    }
    for (const t of this.state.teams.filter((x) => x.isBot)) {
      const [lo, hi] = this.botDelay;
      // Raketenstart: Bots tippen erst nach „JETZT!“
      const wait = g.step === 'event' && g.event && g.event.id === 'reaction' && g.event.data.goAt ? Math.max(0, g.event.data.goAt - Date.now()) : 0;
      this.botTimers.push(setTimeout(() => { if (still()) this.botAct(t.id); }, wait + lo + Math.random() * (hi - lo)));
    }
  }

  botAct(teamId) {
    const g = this.state.game;
    const t = this.team(teamId);
    if (!t) return;
    if (g.step === 'event') { try { this.eventBot(teamId); } catch (e) { if (!(e instanceof GameError)) console.error('[bot]', e); } return; }
    if (g.step === 'market') { try { this.marketBot(teamId); } catch (e) { if (!(e instanceof GameError)) console.error('[bot]', e); } return; }
    if (g.step === 'finale') { try { this.finaleBot(teamId); } catch (e) { if (!(e instanceof GameError)) console.error('[bot]', e); } return; }
    if (g.step === 'roulette') { try { this.rouletteBot(teamId); } catch (e) { if (!(e instanceof GameError)) console.error('[bot]', e); } return; }
    const q = this.slot();
    try {
      if (g.step === 'fuse') {
        this.fuseBot(teamId);
      } else if (g.step === 'chain') {
        this.chainBot(teamId);
      } else if (g.step === 'bet' && !g.cur.bets[teamId]) {
        const min = Math.min(this.minBet(teamId), t.chips);
        const others = this.state.teams.filter((o) => o.id !== teamId);
        if (others.length && Math.random() < 0.3 && t.chips >= Math.max(5, min)) {
          const target = others[Math.floor(Math.random() * others.length)].id;
          this.placeBet(teamId, { amount: 0, side: { target, pick: Math.random() < 0.5 ? 'right' : 'wrong', amount: Math.max(5, min) } });
        } else {
          const amount = Math.max(min, Math.random() < 0.7 ? Math.floor(Math.random() * Math.min(30, t.chips)) : 0);
          this.placeBet(teamId, { amount });
        }
      } else if (g.step === 'question' && !g.cur.answers[teamId]) {
        this.answer(teamId, TYPES[q.type].botAnswer(q, g.cur));
      } else if (g.step === 'raise' && !g.cur.raises[teamId] && this.stakeOf(teamId) > 0) {
        const r = Math.random();
        let choice = r < 0.7 ? 'stay' : r < 0.9 && t.chips >= this.stakeOf(teamId) ? 'double' : 'fold';
        if (choice === 'fold' && this.hasRule('noFold')) choice = 'stay';
        this.raise(teamId, choice);
      }
    } catch (e) {
      if (!(e instanceof GameError)) console.error('[bot]', e);
    }
  }

  // =====================================================================
  // Moderator-Aktionen
  // =====================================================================
  control(action, args = {}) {
    const s = this.state;
    switch (action) {
      case 'start':
        if (s.teams.length < 2) throw new GameError('Mindestens 2 Teams nötig.');
        this.startGame();
        break;
      case 'next':
        return this.advance(); // advance() speichert selbst
      case 'volume':
        s.settings.volume = Math.max(0, Math.min(1, Number(args.value) || 0));
        break;
      case 'lobbyQr': // Beamer in der Lobby: Startbild (Himmel mit Feuerwerk) oder QR-Code zum Beitreten
        s.settings.lobbyQr = !!args.value;
        break;
      case 'bossLevel': { // Boss-Leben: Anteil aller Team-Chips, wird beim Start des Finales einmal festgelegt
        const v = Number(args.value);
        if (![0.6, 0.75, 0.9].includes(v)) throw new GameError('Ungültige Stufe.');
        if (s.game && s.game.step === 'finale') throw new GameError('Das Finale läuft schon.');
        s.settings.bossShare = v;
        break;
      }
      case 'betUi':
        s.settings.betUi = args.mode === 'classic' ? 'classic' : 'box';
        break;
      case 'pause':
        this.pause();
        break;
      case 'resume':
        this.unpause();
        this.resumeTimers();
        break;
      case 'backToLobby':
        this.clearTimers();
        s.phase = 'lobby';
        s.game = null;
        break;
      case 'reset':
        this.clearTimers();
        s.phase = 'lobby';
        s.game = null;
        s.teams.forEach((t) => { t.chips = START_CHIPS; });
        this.redealMissions();
        this.state.tips = {};
        break;
      case 'resetAll':
        this.clearTimers();
        this.state = initialState();
        this.presence.clear();
        break;
      case 'kick':
        s.teams = s.teams.filter((t) => t.id !== args.teamId);
        break;
      case 'rename': {
        const t = this.team(args.teamId);
        if (t) t.name = this.cleanName(args.name);
        break;
      }
      case 'addBot': {
        if (s.teams.length >= MAX_TEAMS) throw new GameError(`Maximal ${MAX_TEAMS} Teams.`);
        const name = t('bots').find((n) => !s.teams.some((t) => t.name === n)) || `Bot ${s.nextTeamId}`;
        s.teams.push(this.newTeam(name, true));
        break;
      }
      case 'removeBots':
        s.teams = s.teams.filter((t) => !t.isBot);
        break;
      case 'triggerEvent': {
        // Moderator: Ereignis von Hand (nur bei einer Auflösung zwischen zwei Fragen)
        const g = s.game;
        if (!g || g.step !== 'reveal') throw new GameError('Ereignisse gehen nur bei einer Auflösung.');
        this.clearTimers();
        this.eventStart(args.id || null);
        this.resumeTimers();
        break;
      }
      case 'missionDone':
        this.missionDone(Number(args.team));
        break;
      case 'missionBusted':
        this.missionBusted(Number(args.team), Number(args.by));
        break;
      case 'missionUndo':
        this.missionUndo(Number(args.team));
        break;
      case 'eventWinner':
        return this.eventWinner(args.team ?? null);
      case 'rouletteAgain':
        return this.rouletteAgain();
      case 'fusePass':
        return this.fusePass(); // speichert selbst
      case 'fuseBack':
        return this.fuseBack();
      case 'setDevTools':
        s.settings.devTools = !!args.value;
        break;
      case 'jump':
        return this.devJump(args);
      case 'devChips': {
        if (!s.settings.devTools) throw new GameError('Entwickler-Werkzeuge sind aus.');
        const amount = Math.floor(Number(args.amount) || 100);
        for (const t of s.teams) t.chips += amount;
        break;
      }
      case 'back':
        return this.devBack();
      case 'setRequireApp':
        s.settings.requireApp = !!args.value;
        break;
      default:
        throw new GameError(`Unbekannte Aktion: ${action}`);
    }
    this.commit();
  }
}

Object.assign(Engine.prototype, chainMethods, fuseMethods, rouletteMethods, ruleMethods, finaleMethods, marketMethods, eventMethods, missionMethods);

module.exports = { Engine, GameError, MAX_TEAMS, START_CHIPS };
