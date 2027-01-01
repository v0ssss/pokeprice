// The music and sounds for opening packs, note by note. All of it was written for PokePrice, so there are no files to load and nobody else's tune in it.
// pack-music.js plays it on the page.
const BPM = 112, BARS = 8;
export const STEP = 60 / BPM / 4; // a step is a sixteenth of a bar
const FOIL = 2.4; // seconds
const hz = note => 440 * 2 ** ((note - 69) / 12);

// Eight bars in D major. Each has a low note, the notes the plucked part runs over, and the soft chord behind it.
const CHORDS = [[38, [62, 66, 69, 76], [57, 62, 64, 66]], [37, [61, 64, 69, 73], [57, 61, 64, 69]], [35, [62, 66, 71, 74], [59, 62, 66, 69]], [43, [62, 67, 71, 78], [59, 62, 66, 67]],
  [38, [62, 69, 74, 78], [57, 62, 66, 69]], [42, [61, 66, 69, 73], [57, 61, 66, 69]], [40, [64, 67, 71, 74], [55, 59, 62, 64]], [45, [62, 64, 69, 76], [57, 62, 64, 67]]];
const PLUCK = [0, null, 2, 1, null, 3, null, 2, 0, null, 3, 1, 2, null, 1, null]; // which of its notes, on each step
const LOW = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0], KICK = [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0], CLAP = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1];
// The tune, over the top when something good has turned up: [step, note, how many steps]
const TUNE = [[0, 78, 3], [3, 76, 1], [4, 74, 4], [10, 69, 2], [12, 71, 2], [14, 74, 2], [16, 73, 6], [24, 76, 4], [28, 73, 4], [32, 71, 3], [35, 74, 3], [38, 78, 4], [44, 76, 2], [46, 74, 2], [48, 71, 8], [58, 74, 3], [61, 76, 3],
  [64, 78, 3], [67, 81, 3], [70, 78, 4], [76, 76, 2], [78, 74, 2], [80, 76, 6], [88, 73, 4], [92, 69, 4], [96, 71, 3], [99, 74, 3], [102, 79, 4], [108, 78, 2], [110, 76, 2], [112, 76, 10], [124, 74, 2], [126, 76, 2]];
const SCALE = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95]; // each card that turns over plays the next one up

// The players, on any sound output. Times are in the output's own seconds.
export function band(ctx, to) {
  const tone = (type, note, at, long, loud, {into = bus, attack = .004, cut, wide = 0, bend} = {}) => {
    const g = ctx.createGain(); let last = g;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + attack); g.gain.setTargetAtTime(0, at + attack, long / 3.2);
    if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(cut, at); f.frequency.setTargetAtTime(cut * .28, at, long / 2.5); g.connect(f); last = f; }
    for (const out of [into].flat()) last.connect(out);
    for (const cents of wide ? [-wide, wide] : [0]) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz(note), at); if (bend) o.frequency.exponentialRampToValueAtTime(bend, at + long * .6); o.detune.value = cents; o.connect(g); o.start(at); o.stop(at + attack + long * 1.7); }
  };
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  const noise = (at, long, loud, {type = 'highpass', from = 6000, upTo = from, into = bus, attack = .002, q = .7} = {}) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(upTo, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + attack); g.gain.setTargetAtTime(0, at + Math.max(attack, long * .6), long / 5); s.connect(f).connect(g); for (const out of [into].flat()) g.connect(out); s.start(at, Math.random()); s.stop(at + long * 1.6);
  };
  // A long stretch of crackling foil, to play pieces of: hundreds of tiny snaps a second, each one dying away in a few thousandths of a second, over a rustle
  const foil = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * FOIL), ctx.sampleRate), c = foil.getChannelData(0), fades = Math.exp(-1 / (.0021 * ctx.sampleRate)), part = ctx.sampleRate / 34;
  for (let i = 0, snap = 0, was = 0, high = 0, soft = 0, one = .5, two = .5; i < c.length; i++) {
    if (Math.random() < 560 / ctx.sampleRate) snap = Math.max(snap, Math.random() ** 3);
    if (i % Math.round(part) === 0) { one = two; two = Math.random(); }
    const w = (Math.random() * 2 - 1) * (snap + .03 + .11 * (one + (two - one) * (i % Math.round(part)) / part) ** 2);
    snap *= fades; high = .86 * (high + w - was); was = w; soft += .5 * (high - soft); c[i] = soft * 1.9; // rounded off at the top, or it's only a hiss
  }
  // everything meets here: a little echo and a small room, then a limit on how loud it can get
  const limit = ctx.createDynamicsCompressor(), all = ctx.createGain(), muffle = ctx.createBiquadFilter(), bus = ctx.createGain(), bells = ctx.createGain(), echo = ctx.createDelay(1), again = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain(), tune = ctx.createGain(), paper = ctx.createGain();
  limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = .004; limit.release.value = .18; all.gain.value = .62; muffle.type = 'lowpass'; muffle.frequency.value = 18000; echo.delayTime.value = STEP * 3; again.gain.value = .3; wet.gain.value = .3;
  const walls = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate); for (const c of [0, 1]) { const d = walls.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; } room.buffer = walls;
  paper.gain.value = 1.4; paper.connect(all); bus.connect(muffle).connect(tune).connect(limit); bells.connect(limit); echo.connect(again).connect(echo); echo.connect(muffle); room.connect(wet).connect(limit); limit.connect(all).connect(to);

  return {
    all, muffle,
    // One step of the music. `level` is how much is playing: 1 is soft, 2 has the beat, and 3 has the tune as well.
    step(n, at, level) {
      const s = n % 16, bar = Math.floor(n / 16) % BARS, [low, run, chord] = CHORDS[bar], swing = s % 2 ? STEP * .12 : 0, t = at + swing;
      if (s === 0) for (const note of chord) tone('sawtooth', note, t, STEP * 15, .02, {attack: .25, cut: level > 1 ? 1500 : 900, wide: 7, into: [bus, room]});
      if (PLUCK[s] !== null) tone('triangle', run[PLUCK[s]] + (s > 7 && bar % 2 ? 12 : 0), t, .24, level > 1 ? .085 : .06, {cut: 3600, wide: 3, into: [bus, echo]});
      if (level < 2) return;
      if (LOW[s]) { tone('triangle', low, t, .22, .2, {cut: 700}); tone('sine', low, t, .26, .16); }
      if (KICK[s]) tone('sine', 50, t, .2, .5, {bend: 42});
      if (CLAP[s]) { noise(t, .12, s === 15 ? .05 : .15, {type: 'bandpass', from: 1700, q: .8, into: [bus, room]}); noise(t + .012, .09, .07, {type: 'bandpass', from: 2300, q: .9}); }
      noise(t, s % 4 === 2 ? .09 : .035, s % 4 === 2 ? .055 : s % 2 ? .018 : .03, {from: 7800});
      if (level < 3) return;
      for (const [on, note, long] of TUNE) if (on === n % (16 * BARS)) { tone('square', note, t, long * STEP * .9, .05, {cut: 4200, wide: 4, attack: .012, into: [bus, echo, room]}); tone('triangle', note + 12, t, long * STEP * .8, .03, {into: [bus, echo]}); }
    },
    // Foil tearing, from one part of the way across to another: 0 is where it starts and 1 is all the way. It gets brighter as it goes.
    rip(at, from, to, long, loud = 1) {
      const s = ctx.createBufferSource(), edge = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), thin = ctx.createGain(), g = ctx.createGain(), bright = p => 1700 * 2.6 ** p;
      s.buffer = foil; edge.type = 'bandpass'; edge.Q.value = .7; air.type = 'highpass'; air.frequency.value = 5000; thin.gain.value = .42; edge.frequency.setValueAtTime(bright(from), at); edge.frequency.linearRampToValueAtTime(bright(to), at + long);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .005); g.gain.setValueAtTime(loud, at + Math.max(.006, long - .03)); g.gain.linearRampToValueAtTime(0, at + long + .03);
      s.connect(edge).connect(g); s.connect(air).connect(thin).connect(g); g.connect(paper); s.start(at, Math.random() * (FOIL - long - .1), long + .05);
    },
    // the strip coming away: a snap, a low pop from the pack opening, and the foil fluttering off
    off(at) { noise(at, .03, .5, {type: 'bandpass', from: 3400, q: .5, into: paper, attack: .001}); noise(at, .1, 1.1, {type: 'bandpass', from: 620, upTo: 260, q: .8, into: paper}); for (let i = 0; i < 5; i++) this.rip(at + .05 + i * .062, .6, 1, .045, .42 * .68 ** i); },
    // the music drops back while a pack is torn, so the tear can be heard over it
    duck(at, long) { tune.gain.cancelScheduledValues(at); tune.gain.setTargetAtTime(.16, at, .02); tune.gain.setTargetAtTime(1, at + long, .14); },
    thump(at) { tone('sine', 55, at, .3, .55, {bend: 38, into: bells}); noise(at, .1, .14, {type: 'lowpass', from: 900, into: bells}); noise(at + .1, .5, .05, {from: 2500, upTo: 9000, into: [bells, room], attack: .1}); },
    card(i, fuss, at) { const note = SCALE[Math.min(i, SCALE.length - 1)]; noise(at, .035, .09, {type: 'bandpass', from: 3200, q: 1.4, into: bells}); tone('sine', note, at, .32, .12, {into: [bells, echo]}); tone('sine', note + 19, at, .12, .03, {into: bells}); if (fuss) for (const [k, up] of [7, 12].entries()) tone('triangle', note + up, at + .07 * (k + 1), .4, .07, {into: [bells, echo, room]}); },
    coin(at) { tone('square', 88, at, .06, .03, {into: bells}); tone('square', 93, at + .06, .28, .035, {into: [bells, echo], cut: 6000}); },
    // Something rare: everything goes quiet, something rises, and it lands as the card stops in front of you
    star(at, fuss) {
      const land = at + .52; muffle.frequency.cancelScheduledValues(at); muffle.frequency.setValueAtTime(18000, at); muffle.frequency.exponentialRampToValueAtTime(420, at + .18); muffle.frequency.setValueAtTime(420, land); muffle.frequency.exponentialRampToValueAtTime(18000, land + .5);
      noise(at, .55, .16, {type: 'bandpass', from: 500, upTo: 8500, q: 2, into: [bells, room], attack: .42});
      for (let i = 0; i < 6; i++) tone('triangle', 62 + [0, 4, 7, 12, 16, 19][i], at + i * .083, .14, .045 + i * .008, {into: [bells, echo]});
      tone('sine', 50, land, .5, .5, {bend: 36, into: bells}); noise(land, 1.4, .13, {from: 5200, into: [bells, room]});
      for (const note of [50, 62, 66, 69, 73, 76]) tone('sawtooth', note, land, 1.5, .034, {cut: 5200, wide: 9, into: [bells, room]});
      const run = [86, 90, 93, 95, 98, 102, 105]; for (let i = 0; i < (fuss > 3 ? 14 : 7); i++) tone('sine', run[i % 7] + (i > 6 ? 5 : 0), land + .06 + i * .075, .4, .06, {into: [bells, echo, room]});
    },
    // the last chord: bright when they came out ahead, warm when they didn't
    close(at, ahead) {
      const notes = ahead ? [50, 57, 62, 66, 69, 74, 78, 81] : [43, 55, 59, 62, 66, 69]; notes.forEach((note, i) => tone('triangle', note, at + i * (ahead ? .06 : .11), 2.2, .09, {into: [bells, echo, room]}));
      for (const note of ahead ? [62, 66, 69, 76] : [55, 59, 62, 66]) tone('sawtooth', note, at, 3, .022, {attack: ahead ? .02 : .3, cut: ahead ? 4200 : 1100, wide: 8, into: [bells, room]});
      if (ahead) { tone('sine', 50, at, .5, .5, {bend: 36, into: bells}); noise(at, 1.8, .1, {from: 5200, into: [bells, room]}); }
    },
  };
}
