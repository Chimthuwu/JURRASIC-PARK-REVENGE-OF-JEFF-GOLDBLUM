// Jeff's lines: all written fresh for this game. Subtitled, with cooldowns.
import { random } from './rng.js';
import { T } from './tuning.js';

const LINES = {
  land: ['I built a park. A beautiful park. And then nature said, uh, no.'],
  sight: ['So, the, uh, the dinosaurs are loose. Again. And I am sensing a pattern, and the pattern is: nobody listens to me.',
    'Oh, those are... those are the fast ones. Wonderful. Wonderful, wonderful.'],
  kill: ['That is, uh, one fewer opinion about my park.', 'Sorry. Sorry! You were, ah, very much trying to eat me.',
    'Extinct. Again. I do feel a little, um... no. No, I feel fine.', 'Statistically, one of us had to, uh, stop. I nominated you.'],
  hurt: ['Ow— okay, that is, that is a tooth. In me.', 'Not the shirt! This is a very, uh, specific black.',
    'I would like to lodge, ah, a formal complaint.', 'Chaos! Personal, bitey chaos!'],
  respawn: ['So I died. Briefly. I do not, uh, recommend it.', 'Back again. Like the dinosaurs. Except, you know, charming.'],
  idle: ['Quiet. Too quiet. Which is, statistically, the loudest kind of bad.', 'Mm. I should have opened a, a nice aquarium.'],
  gate: ['The gate is mine! The gate. Is. Mine. Somebody, uh, write that down.'],
  ammo: ['Ammunition. The, ah, the real gift shop.'],
  dry: ['Empty. That is, hm, mathematically unfortunate.'],
  jeepEnter: ['Ah. A Jeep. Finally, a bad decision with seat belts.'],
  jeepExit: ['And I am, uh, dismounting from my questionable choices.'],
  jeepFast: ['This is not technically a road. It is, uh, a suggestion with mud.'],
  jeepHandbrake: ['The handbrake. A small, elegant argument with physics.'],
  jeepHurt: ['That was the car. The car is having a worse day than I am.'],
  chaseStart: ['Oh. The large one has noticed the small moving one. That is us.'],
  chaseClose: ['It is very close. I mean, that is an unusually personal bumper sticker.'],
  chaseEscape: ['We have outrun it. For now. I am choosing to call that, uh, driving.'],
  chaseCaught: ['Right. So the Jeep has become a very expensive suggestion.'],
  fenceZap: ['Ah! Ten thousand volts of, uh, my own design. Wonderful.',
    'Right. The fence is on. And I am, uh, extremely conductive.',
    'That is the sound of a budget decision, coming back to, ah, bite me. Breaker is in Maintenance 04.'],
  fenceClimb: ['Climbing my own electric fence. In shorts. This is a, uh, career low.',
    'The fence is off. The fence stays off. I am, ah, declaring that policy now.'],
  powerOff: ['Grid down. Which is, ah, exactly as reassuring as it sounds.',
    'I have cut the power. Nothing bad has ever happened after those words.'],
  powerOn: ['Power restored. If the, uh, fences hum, we are fine. Do not touch them.'],
  gateOpen: ['I have opened the gate. That is a, ah, decision I will defend later.',
    'Open. Wide open. In a park. Full of, uh, teeth. Fine.'],
  generatorDown: ['And there goes the, uh, generator. Which means the fences are now, ah, decorative.',
    'The large one has discovered the power station. Of course it has.'],
  generatorUp: ['Generator restarted. I am, ah, basically an electrician now.'],
  gateClosed: ['Gate shut. Everything is, ah, completely under control.',
    'Closed. No one is, uh, leaving. Probably.'],
};
const URGENT = new Set(['land', 'sight', 'respawn', 'gate', 'fenceZap', 'fenceClimb', 'generatorDown']);

export function createQuips(show) {
  let clock = 0, quietUntil = 0, until = 0;
  const used = new Map();
  let lastKind = '', lastLine = '';
  return {
    say(kind) {
      if (clock < quietUntil && !URGENT.has(kind) && kind !== 'jeepEnter' && kind !== 'jeepExit') return false;
      const open = LINES[kind].filter((line) => !(clock - (used.get(line) ?? -999) < T.quips.lineCooldown));
      if (!open.length) return false;
      const line = open[Math.floor(random() * open.length)];
      if (kind === 'jeepEnter' || kind === 'jeepExit') quietUntil = 0;
      used.set(line, clock);
      lastKind = kind; lastLine = line;
      const length = 2.2 + line.length * 0.035;
      until = clock + length;
      quietUntil = until + T.quips.gap;
      show('JEFF', line);
      return true;
    },
    caption(text, seconds = 2) {
      if (clock < until) return;
      until = clock + seconds;
      show('', text);
    },
    update(dt) {
      clock += dt;
      if (until && clock >= until) { until = 0; show('', ''); }
    },
    reset() { quietUntil = 0; until = 0; lastKind = ''; lastLine = ''; used.clear(); show('', ''); },
    get last() { return { lastKind, lastLine }; },
  };
}
