'use strict';
// Spiellogik. Der Server ist die einzige Wahrheit: Alle Änderungen laufen hierüber,
// danach wird gespeichert und an alle Clients verteilt.
const crypto = require('crypto');

const MAX_TEAMS = 6;
const START_CHIPS = 100;
const TEAM_COLORS = ['#ff4fd8', '#5cc8ff', '#ffd35c', '#b6ff5c', '#ff8a3d', '#a78bfa'];
const BOT_NAMES = ['Bot Böller', 'Bot Wunderkerze', 'Bot Bleigießer', 'Bot Sektkorken', 'Bot Knallfrosch', 'Bot Tischfeuerwerk'];

function initialState() {
  return {
    version: 1,
    phase: 'lobby', // lobby → playing (Runden folgen in Stufe 1b)
    settings: { requireApp: true },
    teams: [],
    nextTeamId: 1,
  };
}

class GameError extends Error {}

class Engine {
  constructor(store, onChange = () => {}) {
    this.store = store;
    this.onChange = onChange;
    this.state = Object.assign(initialState(), store.load() || {});
    this.presence = new Map(); // teamId -> Anzahl offener Verbindungen
  }

  // ---------- Sichten ----------
  publicState() {
    const s = this.state;
    return {
      phase: s.phase,
      settings: s.settings,
      maxTeams: MAX_TEAMS,
      teams: s.teams.map((t) => ({
        id: t.id, name: t.name, color: t.color, chips: t.chips, isBot: !!t.isBot, connected: this.isConnected(t),
      })),
    };
  }

  privateState(teamId) {
    const t = this.team(teamId);
    return t ? { team: { id: t.id, name: t.name, color: t.color, chips: t.chips } } : null;
  }

  // ---------- Hilfen ----------
  team(id) { return this.state.teams.find((t) => t.id === id) || null; }
  teamByToken(token) { return token ? this.state.teams.find((t) => t.token === token) || null : null; }
  isConnected(t) { return !!t.isBot || (this.presence.get(t.id) || 0) > 0; }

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

  // ---------- Team-Aktionen ----------
  join(rawName) {
    const s = this.state;
    if (s.phase !== 'lobby') throw new GameError('Das Spiel läuft schon. Frag den Moderator.');
    if (s.teams.length >= MAX_TEAMS) throw new GameError(`Maximal ${MAX_TEAMS} Teams.`);
    const name = this.cleanName(rawName);
    if (s.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new GameError('Der Name ist schon vergeben.');
    const used = new Set(s.teams.map((t) => t.color));
    const team = {
      id: s.nextTeamId++,
      name,
      color: TEAM_COLORS.find((c) => !used.has(c)) || TEAM_COLORS[0],
      chips: START_CHIPS,
      token: crypto.randomBytes(16).toString('hex'),
      isBot: false,
    };
    s.teams.push(team);
    this.commit();
    return team;
  }

  // ---------- Moderator-Aktionen ----------
  control(action, args = {}) {
    const s = this.state;
    switch (action) {
      case 'start':
        if (s.teams.length < 2) throw new GameError('Mindestens 2 Teams nötig.');
        s.phase = 'playing';
        break;
      case 'backToLobby':
        s.phase = 'lobby';
        break;
      case 'reset': // alles auf Anfang, Teams bleiben
        s.phase = 'lobby';
        s.teams.forEach((t) => { t.chips = START_CHIPS; });
        break;
      case 'resetAll': // komplett leer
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
        const name = BOT_NAMES.find((n) => !s.teams.some((t) => t.name === n)) || `Bot ${s.nextTeamId}`;
        const used = new Set(s.teams.map((t) => t.color));
        s.teams.push({
          id: s.nextTeamId++, name, color: TEAM_COLORS.find((c) => !used.has(c)) || TEAM_COLORS[0],
          chips: START_CHIPS, token: crypto.randomBytes(16).toString('hex'), isBot: true,
        });
        break;
      }
      case 'removeBots':
        s.teams = s.teams.filter((t) => !t.isBot);
        break;
      case 'setRequireApp':
        s.settings.requireApp = !!args.value;
        break;
      default:
        throw new GameError(`Unbekannte Aktion: ${action}`);
    }
    this.commit();
  }
}

module.exports = { Engine, GameError, MAX_TEAMS, START_CHIPS };
