'use strict';
// Fragetypen. Jeder Typ beschreibt:
//   steps         Ablauf der Phasen für diesen Typ
//   withBets      ob Einsätze/Seitenwetten/Nachlegen dazugehören
//   publicQuestion(q, slot)  was alle sehen dürfen (nie die Lösung!)
//   parseAnswer(q, raw, slot) Eingabe prüfen → Wert oder Fehler werfen
//   score(q, answers, slot)  → { [teamId]: { correct, multiplier, base, detail } }
//   solution(q, slot)        Lösung für die Auflösung
//   botAnswer(q, slot)       zufällige, halbwegs plausible Antwort für Bot-Teams

const BET_STEPS = ['announce', 'bet', 'question', 'raise', 'reveal'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function invalid(msg) { const e = new Error(msg); e.userFacing = true; throw e; }

// Für Zahlenstrahl und Zeitstrahl: Rang nach Abstand, Gleichstand teilt sich den Rang.
function scoreByDistance(answers, target, teamIds) {
  const dist = {};
  for (const id of teamIds) dist[id] = answers[id] ? Math.abs(answers[id].value - target) : Infinity;
  const out = {};
  for (const id of teamIds) {
    const rank = 1 + teamIds.filter((o) => dist[o] < dist[id]).length;
    const answered = dist[id] !== Infinity;
    out[id] = {
      correct: answered && rank === 1,
      multiplier: !answered ? 0 : rank === 1 ? 2 : rank === 2 ? 1 : 0,
      base: !answered ? 0 : rank === 1 ? 20 : rank === 2 ? 10 : 0,
      detail: { rank: answered ? rank : null, distance: answered ? dist[id] : null },
    };
  }
  return out;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const TYPES = {
  trivia: {
    label: 'Speed-Trivia',
    hint: 'Wer am schnellsten richtig antwortet, kassiert am meisten.',
    steps: ['question', 'reveal'],
    withBets: false,
    seconds: 20,
    publicQuestion: (q) => ({ text: q.text, options: q.options }),
    parseAnswer(q, raw) {
      const v = Number(raw);
      if (!Number.isInteger(v) || v < 0 || v >= q.options.length) invalid('Ungültige Antwort.');
      return v;
    },
    score(q, answers, slot, teamIds) {
      const REWARDS = [30, 20, 15, 10, 10, 10];
      const right = teamIds.filter((id) => answers[id] && answers[id].value === q.correct)
        .sort((a, b) => (answers[a].auto ? 1 : 0) - (answers[b].auto ? 1 : 0) || answers[a].at - answers[b].at);
      const out = {};
      for (const id of teamIds) {
        const pos = right.indexOf(id);
        // Mit Wette (settings.triviaBets): richtig → Einsatz ×2, falsch → weg
        out[id] = { correct: pos >= 0, multiplier: pos >= 0 ? 2 : 0, base: pos >= 0 ? REWARDS[pos] : 0, detail: { place: pos >= 0 ? pos + 1 : null } };
      }
      return out;
    },
    solution: (q) => ({ correct: q.correct }),
    botAnswer: (q) => (Math.random() < 0.55 ? q.correct : Math.floor(Math.random() * q.options.length)),
    lockOnFirstAnswer: true, // Speed: erste Antwort zählt
  },

  estimate: {
    label: 'Zahlenstrahl',
    hint: 'Tippt eine Zahl. Wer am nächsten dran ist, gewinnt.',
    steps: BET_STEPS,
    withBets: true,
    seconds: 45,
    publicQuestion: (q) => ({ text: q.text, unit: q.unit || '', min: q.min, max: q.max, year: !!q.year }),
    parseAnswer(q, raw) {
      const v = Number(String(raw).replace(/\./g, '').replace(',', '.'));
      if (!Number.isFinite(v)) invalid('Bitte eine Zahl eingeben.');
      return v;
    },
    score: (q, answers, slot, teamIds) => scoreByDistance(answers, q.answer, teamIds),
    solution: (q) => ({ answer: q.answer, unit: q.unit || '', year: !!q.year }),
    botAnswer: (q) => (q.year ? q.answer + Math.round((Math.random() - 0.5) * 30) : Math.round(q.answer * (1 + (Math.random() - 0.5) * 0.8))),
  },

  sort: {
    label: 'Sortieren',
    hint: 'Bringt alles in die richtige Reihenfolge. Jede richtige Position zählt.',
    steps: BET_STEPS,
    withBets: true,
    seconds: 45,
    // Reihenfolge, in der die Elemente angezeigt werden (gemischt, nie die Lösung)
    prepare(q) {
      const ids = q.items.map((_, i) => i);
      let order;
      do { order = shuffle(ids); } while (order.every((v, i) => v === i) && ids.length > 1);
      return { order };
    },
    publicQuestion: (q, slot) => ({ text: q.text, items: slot.prep.order.map((id) => ({ id, label: q.items[id] })) }),
    parseAnswer(q, raw) {
      const n = q.items.length;
      if (!Array.isArray(raw) || raw.length !== n) invalid('Ungültige Reihenfolge.');
      const v = raw.map(Number);
      if (new Set(v).size !== n || v.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) invalid('Ungültige Reihenfolge.');
      return v;
    },
    score(q, answers, slot, teamIds) {
      const n = q.items.length;
      const out = {};
      for (const id of teamIds) {
        const a = answers[id] && answers[id].value;
        const hits = a ? a.filter((v, i) => v === i).length : 0;
        const quote = hits / n;
        out[id] = { correct: !!a && hits === n, multiplier: 2 * quote, base: hits * 5, detail: { hits, of: n } };
      }
      return out;
    },
    solution: (q) => ({ items: q.items, labels: q.labels || [] }),
    botAnswer(q, slot) {
      const n = q.items.length;
      if (Math.random() < 0.4) return q.items.map((_, i) => i);
      return shuffle(q.items.map((_, i) => i));
    },
  },

  // Ablauf und Wertung stehen in game/chain.js, hier nur Anzeige-Infos
  chain: {
    label: 'Höher oder tiefer',
    hint: 'Höher oder tiefer als die letzte Karte? Richtig: Topf × 1,5. Dann kassieren oder weiterspielen. Falsch: Topf weg.',
    steps: ['announce', 'chain', 'reveal'],
    withBets: false,
    publicQuestion: (q) => ({ text: q.text, unit: q.unit || '' }),
  },

  // Ablauf steht in game/fuse.js
  fuse: {
    label: 'Zündschnur',
    hint: 'Wer den Böller hat, nennt laut einen Begriff zur Kategorie und gibt weiter. Wer ihn hält, wenn es knallt, zahlt.',
    steps: ['announce', 'fuse', 'reveal'],
    withBets: false,
    publicQuestion: () => ({}),
  },

  timeline: {
    label: 'Zeitstrahl 2026',
    hint: 'In welchem Monat ist das passiert? Wer am nächsten dran ist, gewinnt.',
    steps: BET_STEPS,
    withBets: true,
    seconds: 40,
    publicQuestion: (q) => ({ text: q.text, months: MONTHS }),
    parseAnswer(q, raw) {
      const v = Number(raw);
      if (!Number.isInteger(v) || v < 1 || v > 12) invalid('Bitte einen Monat wählen.');
      return v;
    },
    score: (q, answers, slot, teamIds) => scoreByDistance(answers, q.month, teamIds),
    solution: (q) => ({ month: q.month, monthName: MONTHS[q.month - 1], fact: q.fact || '' }),
    botAnswer: (q) => Math.min(12, Math.max(1, q.month + Math.round((Math.random() - 0.5) * 5))),
  },
};

module.exports = { BET_STEPS, TYPES, MONTHS };
