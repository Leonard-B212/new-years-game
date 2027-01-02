// Texte des aktiven Themes (themes/<id>/theme.json → /theme/texts.js). {name} wird durch vars.name ersetzt.
import { TEXTS, THEME } from '/theme/texts.js';
export { THEME };
export function t(key, vars = {}) {
  const v = TEXTS[key];
  if (v === undefined) { console.warn('Text fehlt:', key); return key; }
  if (typeof v !== 'string') return v;
  return v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
