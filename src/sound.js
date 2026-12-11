// Short sound effects made in code, plus files from assets/. M mutes.
let context = null;
let muted = false;
const buffers = new Map();

const audio = () => {
  context ||= new AudioContext();
  if (context.state === 'suspended') context.resume();
  return context;
};
addEventListener('keydown', (e) => { if (e.code === 'KeyM') muted = !muted; });

export const sound = {
  get muted() { return muted; },
  // sound.tone({ from: 440, to: 880, time: 0.12, type: 'square', volume: 0.15 })
  tone({ from = 440, to = from, time = 0.1, type = 'square', volume = 0.12 } = {}) {
    if (muted) return;
    const a = audio();
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, a.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), a.currentTime + time);
    gain.gain.setValueAtTime(volume, a.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, a.currentTime + time);
    osc.connect(gain).connect(a.destination);
    osc.start();
    osc.stop(a.currentTime + time);
  },
  async load(url) {
    if (!buffers.has(url)) buffers.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => audio().decodeAudioData(b)));
    return buffers.get(url);
  },
  async play(url, { volume = 0.6, loop = false } = {}) {
    const buffer = await this.load(url);
    if (muted) return null;
    const a = audio();
    const source = a.createBufferSource();
    const gain = a.createGain();
    gain.gain.value = volume;
    Object.assign(source, { buffer, loop });
    source.connect(gain).connect(a.destination);
    source.start();
    return source;
  },
};
