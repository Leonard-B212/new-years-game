'use strict';
// Geheimaufträge: Jedes Team bekommt zu Spielbeginn einen Partyauftrag für den ganzen Abend.
// Erledigt wird in echt. Das Team ruft laut „Mission erfüllt!“, der Moderator tippt „Erfüllt“ → +60.
// Errät ein anderes Team den Auftrag laut und das Team gibt es zu, tippt der Moderator „Enttarnt“
// und wählt die Enttarner → +30 für sie, der Auftrag ist verbrannt. Falsch raten kostet nichts.
// Ein Auftrag pro Team, kein Ersatz. Der Text ist geheim (auch für /control, weil der Moderator
// mitspielt), bis er erfüllt oder enttarnt ist. Bei der Siegerehrung werden alle aufgedeckt.
// Abschaltbar mit settings.missions = false, eigene Liste über `missions` in content/game.json.
//
// Die Methoden werden in Engine.prototype gemischt (this = Engine).

const DEFAULT_MISSIONS = [
  'Bringt jemanden aus einem anderen Team dazu, „Prost Neujahr“ zu sagen.',
  'Bringt jemanden aus einem anderen Team dazu, einem von euch einen Schluck aus seinem Glas zu geben.',
  'Bringt jemanden aus einem anderen Team dazu, mit einem von euch anzustoßen, ohne dass ihr danach fragt.',
  'Macht Selfies mit jemandem aus jedem anderen Team.',
  'Bringt jemanden aus einem anderen Team dazu, einem von euch ein Kompliment zu machen.',
  'Bringt jemanden aus einem anderen Team dazu, seinen Vorsatz fürs neue Jahr zu verraten.',
  'Bringt jemanden aus einem anderen Team dazu, ein Lied anzustimmen.',
  'Bringt jemanden aus einem anderen Team dazu, mit einem von euch High five zu machen.',
  'Bringt jemanden aus einem anderen Team dazu, die Uhrzeit zu sagen.',
  'Bringt jemanden aus einem anderen Team dazu, einem von euch etwas zu essen zu bringen.',
  'Bringt jemanden aus einem anderen Team dazu, auf Englisch zu antworten.',
];
const REWARD_DONE = 60;
const REWARD_BUST = 30;

const missionMethods = {
  missionsOn() {
    return this.content.settings.missions !== false;
  },

  // Zu Spielbeginn: jedem Team einen anderen Auftrag zulosen
  dealMissions() {
    const g = this.state.game;
    if (!this.missionsOn()) { g.missions = null; return; }
    const pool = (this.content.missions || DEFAULT_MISSIONS).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    g.missions = {};
    this.state.teams.forEach((t, i) => {
      g.missions[t.id] = { text: pool[i % pool.length], status: 'open', seen: false, by: null, at: null };
    });
    g.missionReveal = null;
  },

  mission(teamId) {
    const g = this.state.game;
    const m = g && g.missions && g.missions[teamId];
    if (!m) throw this.err('Kein Geheimauftrag.');
    return m;
  },

  missionSeen(teamId) {
    this.mission(teamId).seen = true;
    this.commit();
  },

  // Moderator: Team hat seinen Auftrag erfüllt
  missionDone(teamId) {
    const m = this.mission(teamId);
    if (m.status !== 'open') throw this.err('Der Auftrag ist schon aufgedeckt.');
    m.status = 'done';
    m.at = Date.now();
    this.team(teamId).chips += REWARD_DONE;
    this.state.game.missionReveal = { team: teamId, at: m.at };
  },

  // Moderator: Auftrag von einem anderen Team enttarnt
  missionBusted(teamId, byId) {
    const m = this.mission(teamId);
    if (m.status !== 'open') throw this.err('Der Auftrag ist schon aufgedeckt.');
    const by = this.team(byId);
    if (!by || by.id === teamId) throw this.err('Wer hat enttarnt?');
    m.status = 'busted';
    m.by = by.id;
    m.at = Date.now();
    by.chips += REWARD_BUST;
    this.state.game.missionReveal = { team: teamId, at: m.at };
  },

  // Moderator: versehentlich getippt → zurücknehmen (Chips zurück, Auftrag wieder geheim)
  missionUndo(teamId) {
    const m = this.mission(teamId);
    if (m.status === 'done') this.team(teamId).chips -= REWARD_DONE;
    else if (m.status === 'busted') { const by = this.team(m.by); if (by) by.chips -= REWARD_BUST; }
    else throw this.err('Da gibt es nichts zurückzunehmen.');
    m.status = 'open';
    m.by = null;
    m.at = null;
    const g = this.state.game;
    if (g.missionReveal && g.missionReveal.team === teamId) g.missionReveal = null;
  },

  // Öffentlich: Status aller Aufträge, Text nur wenn aufgedeckt (oder am Spielende)
  missionsPublic() {
    const g = this.state.game;
    if (!g || !g.missions) return null;
    const end = this.state.phase === 'end';
    return {
      reward: REWARD_DONE, bustReward: REWARD_BUST,
      teams: Object.entries(g.missions).map(([id, m]) => ({
        team: Number(id), status: m.status, by: m.by,
        text: m.status !== 'open' || end ? m.text : null,
      })),
      reveal: g.missionReveal || null,
    };
  },

  missionPrivate(teamId) {
    const g = this.state.game;
    const m = g && g.missions && g.missions[teamId];
    if (!m) return null;
    return { text: m.text, status: m.status, seen: m.seen, by: m.by, reward: REWARD_DONE };
  },
};

module.exports = { missionMethods, DEFAULT_MISSIONS, REWARD_DONE, REWARD_BUST };
