// Canyon Dust Derby — all sound is synthesized with WebAudio: a puttering engine whose
// pitch follows speed, countdown beeps, pickup chimes, boost whooshes and a finish jingle.
// No audio files, no network. Starts lazily on the first user gesture.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  // Engine: sawtooth through a lowpass, pitch and volume driven by kart speed.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 720;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.frequency.value = 62;
  engineOsc.start();
}

export function setMuted(value) { muted = value; if (engineGain && muted) engineGain.gain.value = 0; }
export function isMuted() { return muted; }

// Call every frame with the player's speed fraction 0..1 (and boost flag).
export function updateEngine(speedFraction, boosting, racing) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const pitch = 58 + speedFraction * (boosting ? 215 : 165);
  engineOsc.frequency.setTargetAtTime(pitch, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedFraction * 0.03 : 0, t, 0.09);
}

function tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  countdownBeep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.14); },
  pickup() { tone(660, 0.09, 'triangle', 0.16); tone(990, 0.14, 'triangle', 0.16, null, 0.07); },
  useItem() { tone(520, 0.16, 'square', 0.1, 940); },
  boost() { noiseBurst(0.55, 0.2, 900); tone(300, 0.5, 'sawtooth', 0.07, 760); },
  driftReady() { tone(1180, 0.1, 'sine', 0.12); },
  hit() { noiseBurst(0.3, 0.26, 300); tone(160, 0.32, 'square', 0.14, 70); },
  shieldPop() { tone(1400, 0.18, 'sine', 0.14, 500); },
  cliffThud() { noiseBurst(0.16, 0.18, 180); },
  lap() { tone(784, 0.12, 'triangle', 0.15); tone(1047, 0.2, 'triangle', 0.15, null, 0.1); },
  finish(win) {
    const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 440, 523, 659];
    notes.forEach((f, i) => tone(f, 0.24, 'triangle', 0.16, null, i * 0.14));
  },
};
