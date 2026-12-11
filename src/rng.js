// One seeded source of chance. Use random() everywhere the game needs luck, so a
// run can be replayed. Volley OS passes ?vosSeed=123 when it tests.
const asked = new URLSearchParams(location.search).get('vosSeed');
let seed = asked !== null && Number.isFinite(Number(asked)) ? Number(asked) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
let at = seed;

export function random() {
  at = (at + 0x6d2b79f5) >>> 0;
  let t = at;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const between = (low, high) => low + random() * (high - low);
export const currentSeed = () => seed;
export function reseed(next = seed) { seed = next >>> 0; at = seed; }
