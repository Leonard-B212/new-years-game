// Kurze Töne für den Beamer, direkt im Browser erzeugt (Web Audio): keine Dateien, keine Lizenzen.
// Browser spielen Ton erst nach einer Nutzeraktion. Der erste Klick oder Tastendruck schaltet frei
// (z. B. der Vollbild-Knopf). Lautstärke kommt aus der Moderation, stumm schalten geht am Beamer.

let ctx = null, master = null;
let volume = 0.6; // 0 … 1, aus state.settings.volume
let muted = false;
try { muted = localStorage.getItem('nygMuted') === '1'; } catch {}

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    applyGain();
  }
  return ctx;
}
function applyGain() { if (master) master.gain.value = muted ? 0 : volume * 0.5; }

export function unlock() { const c = ac(); if (c && c.state === 'suspended') c.resume(); }
['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true }));

export function setVolume(v) { volume = Math.max(0, Math.min(1, Number(v))); applyGain(); }
export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('nygMuted', muted ? '1' : '0'); } catch {}
  applyGain();
  return muted;
}
const ready = () => ctx && ctx.state === 'running' && !muted && volume > 0;

// Bausteine
function tone(freq, start, dur, { type = 'sine', gain = 0.3, slide = null, attack = 0.005 } = {}) {
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(start, dur, { gain = 0.4, freq = 1200, q = 0.8, type = 'bandpass', sweep = null } = {}) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + start;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t); src.stop(t + dur + 0.05);
  return { src, g };
}

// Die Töne
export const sfx = {
  // Team loggt ein: Chip klackt auf den Stapel
  chip() { if (!ready()) return; noise(0, 0.05, { freq: 3200, q: 3, gain: 0.5 }); tone(1900, 0, 0.06, { type: 'triangle', gain: 0.12 }); noise(0.045, 0.04, { freq: 2600, q: 3, gain: 0.3 }); },
  // Auflösung: kurzer Tusch
  reveal() { if (!ready()) return; [523, 659, 784].forEach((f) => tone(f, 0, 0.5, { type: 'sawtooth', gain: 0.07 })); tone(1047, 0.12, 0.6, { type: 'triangle', gain: 0.12 }); },
  // Gewinn / Looping: Arpeggio nach oben
  win() { if (!ready()) return; [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.35, { type: 'triangle', gain: 0.16 })); },
  // Böller
  boom() { if (!ready()) return; noise(0, 1.2, { type: 'lowpass', freq: 1800, sweep: 80, q: 0.5, gain: 0.9 }); tone(90, 0, 0.6, { type: 'sine', gain: 0.6, slide: 35 }); noise(0, 0.08, { freq: 4000, gain: 0.6 }); },
  // Countdown der letzten Sekunden
  beep(last = false) { if (!ready()) return; tone(last ? 1320 : 880, 0, last ? 0.35 : 0.12, { type: 'square', gain: 0.06 }); },
  // Roulette: Kugel tickt immer langsamer, am Ende klack
  spin(seconds = 7) {
    if (!ready()) return;
    let t = 0, gap = 0.05;
    while (t < seconds - 0.6) { noise(t, 0.025, { freq: 2800, q: 4, gain: 0.35 }); t += gap; gap *= 1.045; }
    noise(t + 0.15, 0.06, { freq: 1500, q: 2, gain: 0.6 });
  },
  // Karte dreht sich um / wird aufgedeckt
  flip() { if (!ready()) return; noise(0, 0.18, { freq: 900, sweep: 3500, q: 1.2, gain: 0.3 }); },
  // „Ereignis!“
  event() { if (!ready()) return; tone(784, 0, 0.35, { type: 'triangle', gain: 0.18 }); tone(1175, 0.16, 0.5, { type: 'triangle', gain: 0.18 }); },
  // Neue Runde
  gong() { if (!ready()) return; [196, 392, 588, 784].forEach((f, i) => tone(f, 0, 2.2 - i * 0.3, { type: 'sine', gain: 0.22 / (i + 1) })); },
  // Schwarzmarkt: verkauft
  kaching() { if (!ready()) return; noise(0, 0.06, { freq: 5000, q: 2, gain: 0.3 }); tone(2093, 0.05, 0.4, { type: 'triangle', gain: 0.14 }); tone(2637, 0.12, 0.5, { type: 'triangle', gain: 0.14 }); },
  // Stempel (Geheimauftrag)
  stamp() { if (!ready()) return; tone(110, 0, 0.18, { type: 'sine', gain: 0.6, slide: 60 }); noise(0, 0.1, { type: 'lowpass', freq: 900, gain: 0.5 }); },
  // Enttarnt / Pech: wah-wah
  wahwah() { if (!ready()) return; tone(392, 0, 0.35, { type: 'sawtooth', gain: 0.08, slide: 370 }); tone(370, 0.35, 0.35, { type: 'sawtooth', gain: 0.08, slide: 349 }); tone(349, 0.7, 0.8, { type: 'sawtooth', gain: 0.08, slide: 262 }); },
  // Ronny erschrickt
  boing() { if (!ready()) return; tone(600, 0, 0.45, { type: 'sine', gain: 0.25, slide: 160 }); },
  // Mörser feuert (Finale)
  shot() { if (!ready()) return; tone(140, 0, 0.25, { type: 'sine', gain: 0.5, slide: 50 }); noise(0, 0.7, { freq: 600, sweep: 4000, q: 0.8, gain: 0.25 }); },
  // Siegerehrung
  fanfare() { if (!ready()) return; [[523, 0], [523, 0.16], [523, 0.32], [659, 0.5], [784, 0.75], [1047, 1.0]].forEach(([f, t]) => tone(f, t, t === 1.0 ? 1.2 : 0.22, { type: 'sawtooth', gain: 0.07 })); [523, 659, 784].forEach((f) => tone(f, 1.0, 1.4, { type: 'triangle', gain: 0.08 })); },
};

// Zündschnur: leises Zischen, solange sie brennt
let hissNode = null;
export function hiss(on) {
  if (on && !hissNode && ready()) {
    const n = noise(0, 120, { freq: 6000, q: 0.7, gain: 0.08 });
    n.g.gain.cancelScheduledValues(ctx.currentTime);
    n.g.gain.setValueAtTime(0.06, ctx.currentTime);
    hissNode = n;
  } else if (!on && hissNode) {
    try { hissNode.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); hissNode.src.stop(ctx.currentTime + 0.3); } catch {}
    hissNode = null;
  }
}

// Protokoll zum Testen: window.nygSfxLog zeigt, welche Töne gespielt wurden
const log = [];
window.nygSfxLog = log;
window.nygSfx = sfx; // zum Anhören in der Konsole: nygSfx.win(), nygSfx.boom() …
for (const [name, fn] of Object.entries(sfx)) sfx[name] = (...a) => { if (ready()) log.push(name); return fn(...a); };
