// Plays pack-tune.js on the pack opening page: the tear as a pack is opened, then the music. Browsers don't let a page make a sound until someone presses
// something, and taking hold of the pack is that. On a phone it's letting go, so `wake` is called then too, and anything that was waiting plays. Someone who
// turns the sound off keeps it off: that's remembered on their device. An iPhone's silent switch works on it too.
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
let asleep;
const hush = () => { clearInterval(timer); timer = 0; level = 0; swell = 0; }, rest = ms => { clearTimeout(asleep); asleep = setTimeout(() => { if (!timer) ctx.suspend(); }, ms); };
function beat() { // works out the next moment of music a little ahead of time
  if (count - last > QUIET) { hush(); fade(0, 1.2); rest(5000); return; }
  if (at < ctx.currentTime) at = now();
  for (; at < ctx.currentTime + .24; at += STEP) { players.step(count, at, count < swell ? 3 : level); count++; }
}
function play(n, wait = 0) { // starts it after `wait` seconds, or changes how much is playing
  if (!wake()) return false;
  level = n; last = count;
  if (!timer) { at = now() + wait; count = last = Math.ceil(count / 16) * 16; fade(.62, .005); timer = setInterval(beat, 60); beat(); }
  return true;
}

export const music = {
  get on() { return on; },
  set(yes) { on = yes; try { localStorage.setItem('pp-music', yes ? 'on' : 'off'); } catch { /* a private window */ } if (!yes && ctx) { hush(); ctx.suspend(); } },
  wake() { if (wake() && !timer) rest(6000); },
  // the tear follows their finger or mouse, from one part of the way across to another
  rip(from, to) {
    if (!wake()) return;
    if (!timer) { fade(.62, .005); rest(6000); }
    players.duck(now(), .2); players.rip(now(), from, to, .058, Math.min(1, .5 + (to - from) * 9));
  },
  // The rest of it, for `ms`, and then the strip comes off. The music comes in after, so the first thing they hear is the pack.
  tear(from, ms) {
    turned = 0;
    if (!wake()) return;
    const long = ms / 1000, t = now();
    play(2, long + .3);
    players.duck(t, long + .22);
    if (long > .03) players.rip(t, from, 1, long);
    players.off(t + long);
  },
  box() { if (play(1)) players.thump(now()); },
  card(fuss, worth) { // the tune comes in as the pack goes on, or as soon as something rare turns up
    if (!play(2)) return;
    players.card(turned++, fuss > 0 && fuss < 3, now());
    if (worth) players.coin(now() + .3);
    if (fuss > 2) players.star(now() + .24, fuss);
    if (fuss > 2 || turned === 6) swell = count + 64;
  },
  rush() { turned = 0; play(3); }, // opening all the rest at once
  quick(worth, each) { if (!play(3)) return; if (each > 60) { players.duck(now(), .06); players.rip(now(), 0, 1, .1, .5); } players.card(turned++ % 10, worth >= 20, now() + (each > 60 ? .1 : 0)); },
  between() { if (timer) play(1); }, // a pack is done and the next one isn't open
  end(ahead) { if (!timer) return; hush(); players.close(now() + .05, ahead); rest(8000); },
  stop() { if (!timer && !(ctx?.state === 'running')) return; hush(); fade(0, .12); rest(700); },
};
// another tab or a locked phone: stop, and carry on when they come back
document.addEventListener('visibilitychange', () => { if (!ctx || !on) return; if (document.hidden) ctx.suspend(); else if (timer) ctx.resume().catch(() => { /* the next press wakes it */ }); });
