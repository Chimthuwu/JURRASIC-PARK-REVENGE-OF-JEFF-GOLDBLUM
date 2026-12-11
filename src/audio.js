// All sound is synthesised here. Nothing is sampled from any film. M mutes.
import { random } from './rng.js';

let ctx = null, master = null, noiseBuffer = null, muted = false;
let ambience = null, rotor = null, themeBus = null, themeTimer = 0, engaged = false;
let engineOsc = null, engineGain = null, engineFilter = null;

function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const squash = ctx.createDynamicsCompressor();
    master.connect(squash).connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let n = 12345;
    for (let i = 0; i < data.length; i++) { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; data[i] = n / 2147483648 - 1; }
    engaged = true;
  }
  if (ctx.state === 'suspended' && !held) ctx.resume();
}
let held = false;
addEventListener('keydown', (e) => {
  unlock();
  if (e.code === 'KeyM') { muted = !muted; master.gain.value = muted ? 0 : 0.8; }
});
addEventListener('mousedown', unlock);

function envelope(volume, time, at = 0, attack = 0.005, out = master) {
  const g = ctx.createGain();
  const t = ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  g.connect(out);
  return g;
}
function filter(type, frequency, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = frequency; f.Q.value = q;
  return f;
}
function tone({ from, to = from, time = 0.1, type = 'sine', volume = 0.1, at = 0, attack = 0.005, out = master }) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const t = ctx.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + time);
  o.connect(envelope(volume, time, at, attack, out));
  o.start(t); o.stop(t + time + 0.05);
}
function noise({ time = 0.1, volume = 0.1, type = 'lowpass', freq = 1000, to = freq, q = 0.8, at = 0, attack = 0.003 }) {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer; s.loop = true;
  const f = filter(type, freq, q);
  const t = ctx.currentTime + at;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  s.connect(f).connect(envelope(volume, time, at, attack));
  s.start(t, (at * 7) % 1.5); s.stop(t + time + 0.05);
}
function loopNoise(type, freq, volume) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer; s.loop = true;
  const g = ctx.createGain();
  g.gain.value = volume;
  s.connect(filter(type, freq, 0.7)).connect(g).connect(master);
  s.start();
  return { source: s, gain: g };
}

// Original eight-bar park theme (rising fifths in D). [midi note, beats]
const MELODY = [[62, 1], [69, 2], [71, 1], [73, 1], [76, 2], [74, 1], [69, 3], [67, 1],
  [66, 1], [71, 2], [69, 1], [67, 1], [64, 2], [66, 1], [62, 4]];
const CHORDS = [[50, 57, 66], [45, 57, 64], [43, 55, 62], [45, 57, 61]];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function playTheme() {
  const beat = 0.52;
  let at = 0.1;
  for (const [note, beats] of MELODY) {
    tone({ from: hz(note), time: beats * beat + 0.3, type: 'triangle', volume: 0.07, at, attack: 0.08, out: themeBus });
    tone({ from: hz(note) * 1.004, time: beats * beat + 0.2, type: 'sawtooth', volume: 0.012, at, attack: 0.15, out: themeBus });
    at += beats * beat;
  }
  for (let i = 0; i < Math.ceil(at / (beat * 4)); i++) {
    for (const n of CHORDS[i % 4]) tone({ from: hz(n), time: beat * 4.3, type: 'sine', volume: 0.035, at: 0.1 + i * beat * 4, attack: 0.5, out: themeBus });
  }
  return at;
}

export const audio = {
  get started() { return engaged; },
  unlock,
  pause(on) { held = on; if (!ctx) return; if (on) ctx.suspend(); else ctx.resume(); },
  theme(on) {
    if (!ctx) return;
    if (on && !themeBus) {
      themeBus = ctx.createGain();
      themeBus.connect(master);
      themeTimer = ctx.currentTime + playTheme();
    } else if (!on && themeBus) {
      const bus = themeBus;
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.7);
      setTimeout(() => bus.disconnect(), 4000);
      themeBus = null;
    }
  },
  ambience() {
    if (!ctx || ambience) return;
    ambience = [loopNoise('lowpass', 420, 0.05), loopNoise('bandpass', 5200, 0.012)];
  },
  rotor(on) {
    if (!ctx) return;
    if (on && !rotor) {
      rotor = loopNoise('lowpass', 340, 0.22);
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.type = 'sawtooth'; lfo.frequency.value = 11; depth.gain.value = -0.2;
      lfo.connect(depth).connect(rotor.gain.gain);
      lfo.start();
      rotor.lfo = lfo;
      rotor.depth = depth;
    } else if (!on && rotor) {
      rotor.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      rotor.depth.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      rotor.source.stop(ctx.currentTime + 2.5); rotor.lfo.stop(ctx.currentTime + 2.5);
      rotor = null;
    }
  },
  // Call every fixed step: birds, insects and the theme repeating.
  tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (themeBus && ctx.currentTime > themeTimer) themeTimer = ctx.currentTime + playTheme();
    if (ambience && random() < 0.006) {
      const base = 1500 + random() * 2200;
      for (let i = 0; i < 3; i++) tone({ from: base, to: base * (random() < 0.5 ? 1.35 : 0.75), time: 0.12, volume: 0.016, at: i * 0.17 });
    }
  },
  // PLACEHOLDER LAUGH: a synthesised "ehh... heh-heh-heh-hehh" in a halting rhythm.
  // To be replaced by a better original imitation or a clip supplied by the user.
  laugh() {
    if (!ctx || ctx.state !== 'running' || muted) return false;
    const syllables = [[0, 0.36, 150, 128], [0.55, 0.14, 168, 150], [0.74, 0.14, 178, 158], [0.93, 0.14, 170, 150],
      [1.25, 0.12, 200, 180], [1.4, 0.12, 190, 168], [1.62, 0.5, 160, 105]];
    for (const [at, time, from, to] of syllables) {
      const o = ctx.createOscillator();
      const t = ctx.currentTime + at;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + time);
      const g = envelope(0.55, time + 0.04, at, 0.025);
      for (const [f, q] of [[560, 6], [1650, 9], [2500, 10]]) o.connect(filter('bandpass', f, q)).connect(g);
      o.start(t); o.stop(t + time + 0.1);
      noise({ at: Math.max(0, at - 0.04), time: 0.09, volume: 0.07, type: 'bandpass', freq: 1700 });
    }
    return true;
  },
  gunshot() {
    noise({ time: 0.13, volume: 0.32, freq: 5200, to: 500 });
    tone({ from: 160, to: 45, time: 0.11, type: 'triangle', volume: 0.28 });
  },
  empty() { tone({ from: 900, to: 500, time: 0.05, type: 'square', volume: 0.05 }); },
  reload() {
    for (const [at, f] of [[0, 900], [0.55, 650], [1.15, 1500]]) {
      noise({ at, time: 0.07, volume: 0.18, type: 'bandpass', freq: f * 2, q: 3 });
      tone({ at, from: f, to: f / 2, time: 0.05, type: 'square', volume: 0.04 });
    }
  },
  call(volume = 1) {
    const f = 620 + random() * 260;
    tone({ from: f, to: f * 2.1, time: 0.16, type: 'sawtooth', volume: 0.075 * volume });
    tone({ from: f * 2.2, to: f * 0.8, time: 0.34, type: 'sawtooth', volume: 0.07 * volume, at: 0.15 });
    noise({ time: 0.45, volume: 0.09 * volume, type: 'bandpass', freq: 2400, to: 1100, q: 4 });
  },
  bite() { noise({ time: 0.12, volume: 0.28, freq: 1400, to: 200 }); tone({ from: 220, to: 70, time: 0.18, type: 'sawtooth', volume: 0.12 }); },
  hit() { tone({ from: 1300, to: 900, time: 0.05, type: 'triangle', volume: 0.07 }); noise({ time: 0.06, volume: 0.08, freq: 700 }); },
  death() { tone({ from: 700, to: 140, time: 0.8, type: 'sawtooth', volume: 0.09 }); noise({ at: 0.55, time: 0.3, volume: 0.2, freq: 300 }); },
  step(running) { noise({ time: 0.07, volume: running ? 0.09 : 0.055, freq: 650, to: 180 }); },
  vehicle(speed, handbrake = false) {
    if (!ctx) return;
    const amount = Math.min(1, Math.abs(speed) / 22);
    if (amount > 0.025) {
      if (!engineOsc) {
        engineOsc = ctx.createOscillator(); engineGain = ctx.createGain(); engineFilter = ctx.createBiquadFilter();
        engineOsc.type='sawtooth'; engineFilter.type='lowpass'; engineFilter.frequency.value=700;
        engineGain.gain.value=0; engineOsc.connect(engineFilter).connect(engineGain).connect(master); engineOsc.start();
      }
      engineOsc.frequency.setTargetAtTime(48 + amount * 105, ctx.currentTime, .08);
      engineGain.gain.setTargetAtTime(.012 + amount * .045, ctx.currentTime, .1);
    } else if (engineGain) engineGain.gain.setTargetAtTime(.0001,ctx.currentTime,.12);
    if (handbrake && amount > .12 && random() < .22) noise({time:.07,volume:.09*amount,type:'bandpass',freq:1800,to:520,q:2});
  },
  door() { noise({time:.12,volume:.16,type:'bandpass',freq:950,to:280,q:2}); tone({from:180,to:75,time:.12,type:'triangle',volume:.1}); },
  crunch() { noise({time:.36,volume:.36,type:'bandpass',freq:1700,to:130,q:1.4}); tone({from:120,to:38,time:.4,type:'sawtooth',volume:.24}); },
  pickup() { [523, 784, 1047].forEach((f, i) => tone({ from: f, time: 0.14, type: 'triangle', volume: 0.1, at: i * 0.07 })); },
  sting() { [392, 523, 659, 784].forEach((f, i) => tone({ from: f, time: 0.7, type: 'triangle', volume: 0.11, at: i * 0.14 })); },
  gate(open) {
    if (!ctx) return;
    noise({ time: 0.16, volume: 0.19, type: 'bandpass', freq: 1250, to: 320, q: 2 });
    tone({ from: open ? 300 : 420, to: open ? 520 : 220, time: 0.18, type: 'triangle', volume: 0.07 });
    if (open) noise({ at: 0.08, time: 0.5, volume: 0.06, type: 'bandpass', freq: 850, to: 520, q: 1.3 });
  },
  zap() {
    if (!ctx) return;
    noise({ time: 0.16, volume: 0.28, type: 'bandpass', freq: 3600, to: 900, q: 1.1 });
    tone({ from: 1500, to: 160, time: 0.14, type: 'square', volume: 0.09 });
    tone({ from: 110, to: 40, time: 0.24, type: 'sawtooth', volume: 0.13 });
  },
  power(on) {
    if (!ctx) return;
    if (on) {
      tone({ from: 90, to: 420, time: 0.55, type: 'sawtooth', volume: 0.08 });
      noise({ time: 0.6, volume: 0.12, type: 'lowpass', freq: 1400, to: 380 });
    } else {
      tone({ from: 460, to: 70, time: 0.6, type: 'sawtooth', volume: 0.1 });
      noise({ time: 0.4, volume: 0.13, type: 'lowpass', freq: 900, to: 180 });
    }
  },
  ui() { tone({ from: 440, to: 660, time: 0.09, type: 'triangle', volume: 0.08 }); },
};
