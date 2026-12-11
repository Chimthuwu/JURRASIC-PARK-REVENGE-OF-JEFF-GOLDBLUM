// The test contract with Volley OS (window.volleyGame). Every value must come from the
// running game. An exported release sets window.__vosRelease, and nothing is exposed.
import { currentSeed, reseed } from './rng.js';

const events = [];
// Record things that really happened ("coin-collected"), for tests and bug reports.
export function happened(name, detail = null) {
  events.push({ name, detail, at: Math.round(performance.now()) });
  if (events.length > 500) events.shift();
}

export function installHooks({ state, scenario = () => false, loop = null, reset = null, tuning = null }) {
  if (window.__vosRelease) return;
  window.volleyGame = {
    state: () => structuredClone(state()),
    // Places the player for a test. It must never set the result a check looks for.
    scenario,
    seed: currentSeed,
    events: () => events.slice(),
    ...(loop ? { step: (count) => loop.step(count), resume: () => loop.resume() } : {}),
    ...(reset ? { reset: (seed) => { reseed(seed); events.length = 0; reset(); } } : {}),
    ...(tuning ? { tuning: { schema: tuning.schema, set: tuning.set, reset: tuning.reset } } : {}),
  };
}
