// audio.js — tiny WebAudio synth for Metro Depths. No audio files:
// every sound is an oscillator blip (token chime, gate clunk, splash,
// inspector whistle, departure jingle). M toggles mute.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, seconds, type = 'sine', gain = 0.08, delay = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export const sfx = {
  step() { tone(180, 0.05, 'triangle', 0.02); },
  bump() { tone(90, 0.09, 'square', 0.05); },
  token() { tone(880, 0.09, 'sine', 0.07); tone(1318, 0.14, 'sine', 0.07, 0.07); },
  card() { tone(523, 0.1, 'triangle', 0.09); tone(659, 0.1, 'triangle', 0.09, 0.09); tone(784, 0.18, 'triangle', 0.09, 0.18); },
  gate() { tone(140, 0.16, 'square', 0.06, 0, 70); tone(1046, 0.12, 'sine', 0.06, 0.12); },
  locked() { tone(220, 0.12, 'square', 0.06); tone(185, 0.16, 'square', 0.06, 0.12); },
  splash() { tone(400, 0.22, 'sine', 0.07, 0, 110); },
  valve() { tone(300, 0.3, 'sawtooth', 0.04, 0, 900); },
  whistle() { tone(2093, 0.16, 'sine', 0.09); tone(2093, 0.22, 'sine', 0.09, 0.2); },
  deadEnd() { tone(330, 0.14, 'triangle', 0.06, 0, 247); },
  win() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, i * 0.13));
  },
  depart() { tone(392, 0.35, 'sine', 0.08); tone(330, 0.5, 'sine', 0.08, 0.3); },
};

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}
