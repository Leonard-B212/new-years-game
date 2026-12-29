'use strict';
// Persistenz: Spielstand als JSON-Datei, atomar geschrieben (tmp + rename), leicht entprellt.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(file) {
    this.file = file;
    this.timer = null;
    this.pending = null;
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }

  load() {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[store] Spielstand nicht lesbar, starte neu:', err.message);
      return null;
    }
  }

  save(state) {
    this.pending = state;
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 100);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.pending) return;
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.pending, null, 2));
    fs.renameSync(tmp, this.file);
    this.pending = null;
  }
}

module.exports = { Store };
