'use strict';
// Themes: jedes Theme muss alle Texte liefern, die der Code anfragt, und seine Pflichtdateien haben.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadTheme, THEMES_DIR } = require('../game/theme');

const ROOT = path.join(__dirname, '..');
const themes = fs.readdirSync(THEMES_DIR).filter((d) => fs.existsSync(path.join(THEMES_DIR, d, 'theme.json')));

// Alle Schlüssel, die der Code benutzt: t('…') in game/, txt('…') in public/ und themes/
function usedKeys() {
  const files = [
    ...fs.readdirSync(path.join(ROOT, 'game')).map((f) => path.join(ROOT, 'game', f)),
    ...['screen/index.html', 'play/index.html', 'control/index.html', 'shared/ui.js'].map((f) => path.join(ROOT, 'public', f)),
    ...themes.map((d) => path.join(THEMES_DIR, d, 'host.js')),
  ];
  const keys = new Set();
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\b(?:t|txt)\('([a-zA-Z0-9.]+)'/g)) keys.add(m[1]);
  }
  return keys;
}

test('es gibt mindestens das Theme „rakete“', () => {
  assert.ok(themes.includes('rakete'));
});

for (const id of themes) {
  test(`Theme ${id}: Pflichtdateien und alle Texte vorhanden`, () => {
    const th = loadTheme(id);
    for (const f of ['theme.css', 'host.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']) {
      assert.ok(fs.existsSync(path.join(th.dir, f)), `${id}: ${f} fehlt`);
    }
    const missing = [...usedKeys()].filter((k) => !(k in th.texts));
    assert.deepStrictEqual(missing, [], `${id}: Texte fehlen`);
    const src = fs.readFileSync(path.join(th.dir, 'host.js'), 'utf8');
    for (const name of ['host', 'LINES', 'fuseItem', 'wheelPointer', 'launcher', 'projectile', 'backdrop']) {
      assert.match(src, new RegExp(`export (function|const) ${name}\\b`), `${id}: host.js exportiert ${name} nicht`);
    }
  });
}
