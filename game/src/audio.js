// Synthesised sound: no audio files, just a few WebAudio voices —
// a soft step tick, a shard chime, a wraith sting, a win arpeggio.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

/** Create/resume the context on a user gesture (browser autoplay rules). */
export function wakeAudio() {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function tone(freq, { type = 'sine', dur = 0.15, gain = 0.08, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(190 + Math.random() * 40, { type: 'triangle', dur: 0.05, gain: 0.018 }); },
  bump() { tone(96, { type: 'sine', dur: 0.09, gain: 0.05, slideTo: 70 }); },
  shard(n) { tone(660 * Math.pow(1.122, n), { dur: 0.22, gain: 0.07 }); tone(990 * Math.pow(1.122, n), { dur: 0.3, gain: 0.045, delay: 0.06 }); },
  mark() { tone(420, { type: 'triangle', dur: 0.1, gain: 0.04, slideTo: 300 }); },
  ping() { tone(1175, { dur: 0.35, gain: 0.05 }); tone(1175, { dur: 0.3, gain: 0.03, delay: 0.22 }); },
  unlock() { [523, 659, 784].forEach((f, i) => tone(f, { dur: 0.25, gain: 0.06, delay: i * 0.09 })); },
  sting() { tone(220, { type: 'sawtooth', dur: 0.32, gain: 0.06, slideTo: 110 }); tone(233, { type: 'sawtooth', dur: 0.32, gain: 0.05, slideTo: 116 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.4, gain: 0.07, delay: i * 0.11 })); },
};
