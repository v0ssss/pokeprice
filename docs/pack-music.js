// Plays pack-tune.js on the pack opening page. It starts when someone tears a pack, because browsers don't let a page make a sound before that. Someone
// who turns it off keeps it off: that's remembered on their device. An iPhone's silent switch works on it too.
import {band, STEP} from './pack-tune.js';

const QUIET = 16 * 24; // after this many steps with nothing happening, about 50 seconds, it fades out
let ctx, players, timer, level = 0, at = 0, count = 0, turned = 0, swell = 0, last = 0, on = true;
try { on = localStorage.getItem('pp-music') !== 'off'; } catch { /* a private window */ }
const now = () => ctx.currentTime + .02;
function wake() { // only after someone has pressed something
  if (!on) return false;
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); players = band(ctx, ctx.destination); }
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* still asleep, so it's silent */ });
    return true;
  } catch { return false; } // no sound here, and nothing else depends on it
}
const fade = (loud, long) => { const g = players.all.gain; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(loud, ctx.currentTime, long); };
const hush = () => { clearInterval(timer); timer = 0; level = 0; swell = 0; }, rest = ms => setTimeout(() => { if (!timer) ctx.suspend(); }, ms);
function beat() { // works out the next moment of music a little ahead of time
  if (count - last > QUIET) { hush(); fade(0, 1.2); rest(5000); return; }
  if (at < ctx.currentTime) at = now();
  for (; at < ctx.currentTime + .24; at += STEP) { players.step(count, at, count < swell ? 3 : level); count++; }
}
function play(n) { // starts it, or changes how much is playing
  if (!wake()) return false;
  level = n; last = count;
  if (!timer) { at = now(); count = last = Math.ceil(count / 16) * 16; fade(.62, .03); timer = setInterval(beat, 60); beat(); }
  return true;
}

export const music = {
  get on() { return on; },
  set(yes) { on = yes; try { localStorage.setItem('pp-music', yes ? 'on' : 'off'); } catch { /* a private window */ } if (!yes && ctx) { hush(); ctx.suspend(); } },
  tear() { turned = 0; if (play(2)) players.tear(now()); },
  box() { if (play(1)) players.thump(now()); },
  card(fuss, worth) { // the tune comes in as the pack goes on, or as soon as something rare turns up
    if (!play(2)) return;
    players.card(turned++, fuss > 0 && fuss < 3, now());
    if (worth) players.coin(now() + .3);
    if (fuss > 2) players.star(now() + .24, fuss);
    if (fuss > 2 || turned === 6) swell = count + 64;
  },
  rush() { turned = 0; play(3); }, // opening all the rest at once
  quick(worth) { if (play(3)) players.card(turned++ % 10, worth >= 20, now()); },
  between() { if (timer) play(1); }, // a pack is done and the next one isn't open
  end(ahead) { if (!timer) return; hush(); players.close(now() + .05, ahead); rest(8000); },
  stop() { if (!timer && !(ctx?.state === 'running')) return; hush(); fade(0, .12); rest(700); },
};
// another tab or a locked phone: stop, and carry on when they come back
document.addEventListener('visibilitychange', () => { if (!ctx || !on) return; if (document.hidden) ctx.suspend(); else if (timer) ctx.resume().catch(() => { /* the next press wakes it */ }); });
