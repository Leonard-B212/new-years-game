'use strict';
// Geheimaufträge: Jedes Team bekommt beim Beitritt (spätestens zum Spielstart) einen Partyauftrag für den ganzen Abend.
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

  // Aufträge werden schon beim Beitritt zugelost, damit die Teams sie in der Lobby in Ruhe lesen.
  // Beim Spielstart bekommen alle, die noch keinen haben (z. B. Bots), einen. Jeder Text möglichst nur einmal.
  dealMission(teamId) {
    const s = this.state;
    if (!this.missionsOn()) return;
    s.missions = s.missions || {};
    if (s.missions[teamId]) return;
    const used = new Set(Object.values(s.missions).map((m) => m.text));
    const all = this.content.missions || DEFAULT_MISSIONS;
    const free = all.filter((t) => !used.has(t));
    const pool = free.length ? free : all;
    s.missions[teamId] = { text: pool[Math.floor(Math.random() * pool.length)], status: 'open', seen: false, by: null, at: null };
  },

  dealMissions() {
    const s = this.state;
    if (!this.missionsOn()) { s.missions = null; return; }
    // Aufträge von Teams, die nicht mehr da sind, fallen weg
    if (s.missions) for (const id of Object.keys(s.missions)) if (!this.team(Number(id))) delete s.missions[id];
    s.teams.forEach((t) => this.dealMission(t.id));
    if (s.game) s.game.missionReveal = null;
  },

  // Neues Spiel (Zurücksetzen): neue Aufträge für alle
  redealMissions() {
    this.state.missions = null;
    this.state.teams.forEach((t) => this.dealMission(t.id));
  },

  mission(teamId) {
    const m = this.state.missions && this.state.missions[teamId];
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
    const ms = this.state.missions;
    if (!g || !ms || this.state.phase === 'lobby') return null;
    const end = this.state.phase === 'end';
    return {
      reward: REWARD_DONE, bustReward: REWARD_BUST,
      teams: Object.entries(ms).filter(([id]) => this.team(Number(id))).map(([id, m]) => ({
        team: Number(id), status: m.status, by: m.by,
        text: m.status !== 'open' || end ? m.text : null,
      })),
      reveal: g.missionReveal || null,
    };
  },

  missionPrivate(teamId) {
    const m = this.state.missions && this.state.missions[teamId];
    if (!m) return null;
    return { text: m.text, status: m.status, seen: m.seen, by: m.by, reward: REWARD_DONE };
  },
};

module.exports = { missionMethods, DEFAULT_MISSIONS, REWARD_DONE, REWARD_BUST };
