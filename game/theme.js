'use strict';
// Themes: alles, was eine Party von der anderen unterscheidet, liegt in themes/<id>/.
//   theme.json   Name, App-Name, Farben fürs Handy-Icon und alle Texte mit Bezug zum Thema (texts)
//   theme.css    Schriften, Farben (CSS-Variablen) und die Animationen der Figur
//   host.js      die Figur (Croupier) als SVG, ihre Sprüche und die thematischen Bilder
//   icons/, fonts/
// Die Spielmechanik kennt nur Schlüssel (t('event.treat.text')), nie konkrete Texte.
// Das aktive Theme kommt aus THEME (Standard: rakete).
const fs = require('fs');
const path = require('path');

const THEMES_DIR = path.join(__dirname, '..', 'themes');

function loadTheme(id) {
  const dir = path.join(THEMES_DIR, id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'theme.json'), 'utf8'));
  for (const k of ['name', 'shortName', 'texts']) if (!meta[k]) throw new Error(`themes/${id}/theme.json: ${k} fehlt`);
  return { ...meta, id, dir };
}

let active = loadTheme(process.env.THEME || 'rakete');

const theme = () => active;

// Text zu einem Schlüssel, {name} wird durch vars.name ersetzt. Listen (z. B. Bot-Namen) kommen unverändert zurück.
function t(key, vars = {}) {
  const v = active.texts[key];
  if (v === undefined) { console.warn(`[theme] Text fehlt: ${key}`); return key; }
  if (typeof v !== 'string') return v;
  return v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

module.exports = { theme, t, loadTheme, THEMES_DIR };
