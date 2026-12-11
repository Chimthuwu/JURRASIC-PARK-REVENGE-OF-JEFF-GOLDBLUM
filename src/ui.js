// The DOM layer: HUD, cards, subtitles and teaching prompts.
const $ = (s) => document.querySelector(s);

export const settings = { subtitles: true, reducedMotion: false, sensitivity: 1, invertY: false };

export function createUI({ resume, restart }) {
  const els = {
    hud: $('#hud'), hp: $('#hp'), hpBar: $('#hpbar'), mag: $('#mag'), reserve: $('#reserve'), note: $('#ammonote'),
    objective: $('#objective-text'), count: $('#objective-count'), arrow: $('#arrow'), range: $('#range'), pointer: $('#pointer'),
    subtitle: $('#subtitle'), prompts: $('#prompts'), interact: $('#interact'), marker: $('#hitmarker'), hurt: $('#hurt'),
    crosshair: $('#crosshair'), banner: $('[data-banner=gate-secured]'), skip: $('#skip'),
  };
  const screens = [...document.querySelectorAll('[data-screen]')];
  $('[data-action=resume]').addEventListener('click', (e) => { e.currentTarget.blur(); resume(); });
  $('[data-action=restart]').addEventListener('click', (e) => { e.currentTarget.blur(); restart(); });
  $('#opt-subs').addEventListener('change', (e) => { settings.subtitles = e.target.checked; });
  $('#opt-motion').addEventListener('change', (e) => { settings.reducedMotion = e.target.checked; });
  $('#opt-invert').addEventListener('change', (e) => { settings.invertY = e.target.checked; });
  $('#opt-sense').addEventListener('input', (e) => { settings.sensitivity = Number(e.target.value); });

  const cache = new Map();
  const set = (el, value, apply = (e, v) => { e.textContent = v; }) => {
    const key = `${el.id}|${apply.name}`;
    if (cache.get(key) !== value) { cache.set(key, value); apply(el, value); }
  };
  let markerTime = 0, hurtLevel = 0, bannerTime = 0;

  return {
    screen(phase) {
      for (const s of screens) s.hidden = s.dataset.screen !== phase;
      els.hud.hidden = !(phase === 'playing' || phase === 'paused' || phase === 'dead' || phase === 'victory');
    },
    skippable(on) { els.skip.hidden = !on; },
    subtitle(who, text) {
      els.subtitle.hidden = !text || !settings.subtitles;
      els.subtitle.replaceChildren();
      if (who) { const b = document.createElement('b'); b.textContent = `${who}: `; els.subtitle.append(b); }
      els.subtitle.append(text);
    },
    used(name) { els.prompts.querySelector(`[data-prompt=${name}]`)?.classList.add('done'); },
    resetPrompts() { for (const p of els.prompts.children) p.classList.remove('done'); },
    interact(text) { els.interact.hidden = !text; set(els.interact, text); },
    hit(kill) { markerTime = kill ? 0.35 : 0.12; els.marker.classList.toggle('kill', kill); },
    hurt() { hurtLevel = 1; },
    banner(seconds) { bannerTime = seconds; els.banner.hidden = !seconds; },
    update(dt, v) {
      markerTime -= dt;
      els.marker.style.opacity = markerTime > 0 ? 1 : 0;
      hurtLevel = Math.max(0, hurtLevel - dt * 1.6);
      els.hurt.style.opacity = Math.max(hurtLevel * 0.8, v.hp < v.maxHp * 0.3 ? 0.45 : 0).toFixed(2);
      if (bannerTime > 0) { bannerTime -= dt; if (bannerTime <= 0) els.banner.hidden = true; }
      set(els.hp, String(Math.ceil(v.hp)));
      set(els.hpBar, Math.round((v.hp / v.maxHp) * 100), function width(e, n) { e.style.width = `${n}%`; e.classList.toggle('low', n < 35); });
      set(els.mag, String(v.mag));
      set(els.reserve, String(v.reserve));
      set(els.note, v.note);
      set(els.objective, v.objective);
      set(els.count, v.count);
      els.pointer.hidden = v.bearing === null;
      if (v.bearing !== null) {
        els.arrow.style.transform = `rotate(${v.bearing}rad)`;
        set(els.range, `${v.distance} m`);
      }
      els.crosshair.classList.toggle('aim', v.aiming);
    },
  };
}
