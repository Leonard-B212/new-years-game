'use strict';
// Lädt content/leicht.json und prüft das Schema. Fehler werden beim Start laut gemeldet,
// damit ein kaputter Fragenkatalog nicht erst mitten im Spiel auffällt.
const fs = require('fs');
const { TYPES } = require('./types');
const { RULES } = require('./rules');
const { theme } = require('./theme');

// Zeiten großzügig: Teams müssen sich absprechen. Haben alle eingeloggt, geht es ohnehin sofort weiter.
const DEFAULT_SETTINGS = { triviaBets: true, betSeconds: 45, raiseSeconds: 25, chainGuessSeconds: 25, chainFlipSeconds: 4, chainDecideSeconds: 20, marketSeconds: 90 };

function check(cond, where, msg) { if (!cond) throw new Error(`content: ${where}: ${msg}`); }

function validateSlot(s, where) {
  check(s && TYPES[s.type], where, `unbekannter Typ "${s && s.type}"`);
  check(typeof s.text === 'string' || s.type === 'fuse', where, 'text fehlt');
  switch (s.type) {
    case 'trivia':
      check(Array.isArray(s.options) && s.options.length >= 2, where, 'options fehlt');
      check(Number.isInteger(s.correct) && s.correct >= 0 && s.correct < s.options.length, where, 'correct ungültig');
      break;
    case 'estimate':
      check(Number.isFinite(s.answer), where, 'answer fehlt');
      break;
    case 'sort':
      check(Array.isArray(s.items) && s.items.length >= 3, where, 'items braucht mind. 3 Einträge');
      check(!s.labels || s.labels.length === s.items.length, where, 'labels muss gleich lang wie items sein');
      break;
    case 'chain': {
      const card = (c) => c && typeof c.label === 'string' && Number.isFinite(c.value);
      check(card(s.start), where, 'start braucht label und value');
      check(Array.isArray(s.steps) && s.steps.length >= 1 && s.steps.every(card), where, 'steps braucht Einträge mit label und value');
      break;
    }
    case 'fuse':
      check(typeof s.category === 'string' && s.category, where, 'category fehlt (das ist das Thema)');
      check(!s.minSeconds || !s.maxSeconds || s.minSeconds <= s.maxSeconds, where, 'minSeconds größer als maxSeconds');
      break;
    case 'timeline':
      check(Number.isInteger(s.month) && s.month >= 1 && s.month <= 12, where, 'month muss 1–12 sein');
      break;
  }
}

function loadContent(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(Array.isArray(raw.rounds) && raw.rounds.length > 0, 'rounds', 'mindestens eine Runde nötig');
  raw.rounds.forEach((r, ri) => {
    check(Array.isArray(r.slots) && r.slots.length > 0, `Runde ${ri + 1}`, 'slots fehlt');
    r.slots.forEach((s, si) => validateSlot(s, `Runde ${ri + 1}, Slot ${si + 1}`));
    check(!r.rule || r.rule === 'none' || RULES[r.rule], `Runde ${ri + 1}`, `unbekannte Regel "${r.rule}" (möglich: ${Object.keys(RULES).join(', ')}, none)`);
  });
  if (raw.missions) {
    check(Array.isArray(raw.missions) && raw.missions.length > 0 && raw.missions.every((m) => typeof m === 'string' && m.trim()), 'missions', 'Liste von Auftragstexten');
  }
  if (raw.challenges) {
    check(Array.isArray(raw.challenges) && raw.challenges.every((c) => typeof c.text === 'string'), 'challenges', 'jede Challenge braucht text (optional variants)');
  }
  if (raw.finale) {
    const fin = raw.finale;
    check(Array.isArray(fin.boss) && fin.boss.length >= 1, 'finale', 'boss braucht mindestens eine Frage');
    fin.boss.forEach((q, i) => { check(q.type === 'trivia', `finale.boss ${i + 1}`, 'nur trivia erlaubt'); validateSlot(q, `finale.boss ${i + 1}`); });
    if (fin.allIn) { check(fin.allIn.type === 'trivia', 'finale.allIn', 'nur trivia erlaubt'); validateSlot(fin.allIn, 'finale.allIn'); }
  }
  return { title: raw.title || theme().name, settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) }, rounds: raw.rounds, finale: raw.finale || null, challenges: raw.challenges || null, missions: raw.missions || null };
}

module.exports = { loadContent };
