// Draws the picture shown with a shared link to a product: its name, the cheapest price and the shop that has it, the date and our address.
// It looks like a shelf on the site: the name is on the colour for that kind of product, and the price is on a tag under the edge of the shelf.
// Everything in it is our own, and no shop's photo or official art is used.
// Cloudflare's free plan allows 10 ms of computing for each request, too little for a drawing library, or for going through three quarters of a
// million dots here. So letters.mjs has every letter ready-made, and the heavy work is left to functions that are built in: they unpack the
// letters, copy them onto a sheet a row of dots at a time, and pack the sheet. It's a PNG because the apps that show previews don't draw SVG.
// Most pictures are the first one a newly started copy of the site draws, when nothing has warmed up. Plain loops are much quicker then than
// tidier ways of writing the same thing: they took the first picture from 19 ms to 11 on the computer this was written on, and later ones take 4.
import {Buffer} from 'node:buffer';
import {crc32, deflateSync, inflateSync} from 'node:zlib';
import {COLOURS, FONTS, OURS, OWN, PAIRS, TAGS} from './letters.mjs';

const WIDE = 1200, HIGH = 630, LEFT = 64, RIGHT = WIDE - 64; // the size those apps ask for, and how far in from its sides everything starts
const ROW = WIDE + 1, SHEET = ROW * HIGH; // one byte for each dot, and in a PNG one more at the start of each row
const SHELF = 372, EDGE = 22, TAG = 382, TALL = 172, CUT = 30; // where the shelf and the tag start, how many rows they have, and how much of the tag's corners is cut off
const WHITE = 1, DARK = 2, HALF = 3, FIRST_ROW = 4; // some of the places in COLOURS. The product's own colour is 0

// ---------- the letters ----------
// One long line of bytes, kept for the next picture: the sheet, then the letters. Each size is unpacked the first time it's used.
let all, pairs, end = SHEET;
for (const part of [...Object.values(FONTS), OURS]) { part.at = end; end += part.bytes; }
function ready(part) {
  all.set(inflateSync(Buffer.from(part.rows, 'base64'), {chunkSize: part.bytes + 64}), part.at); // enough room to do it in one go
  part.rows = null;
}
// Copies one letter or shape. The four numbers from `n` in `about` say how far right and down it starts, how many rows it has and where they are.
// `x` and `y` are where the letter starts and the line it sits on. Every row comes through here, so this does as little as it can.
function stamp(part, about, n, x, y) {
  if (part.rows) ready(part);
  const bytes = all, sizes = pairs, rows = about[n + 2];
  let at = part.at + about[n + 3], size = at >> 1, to = (y + about[n + 1]) * ROW + 1 + x + about[n];
  at += rows * 4;
  for (let row = 0; row < rows; row++) {
    const from = to + sizes[size++], next = at + sizes[size++];
    bytes.copyWithin(from, at, next);
    at = next;
    to += ROW;
  }
}

// ---------- words ----------
const about = (font, letter) => font.letters.indexOf(letter) * 5;
const closer = (font, two) => (PAIRS[font.pairs][two] || 0) * font.size / 1000; // AV and To sit closer together than other letters
function width(font, text) {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum += font.about[about(font, text[i])] + (i && closer(font, text[i - 1] + text[i]));
  return sum;
}
function write(font, text, x, y) {
  for (let i = 0; i < text.length; i++) {
    const n = about(font, text[i]);
    if (i) x += closer(font, text[i - 1] + text[i]);
    stamp(font, font.about, n + 1, Math.round(x), y);
    x += font.about[n];
  }
}
// A shop's title can have anything in it. Letters we don't have become their plainest form, and emoji and Chinese characters are left out.
function known({letters}, text) {
  const have = c => letters.includes(c);
  let fine = true;
  for (let i = 0; i < text.length && fine; i++) fine = have(text[i]);
  if (fine) return text;
  return [...text.normalize('NFC')].map(c => have(c) ? c : [...c.normalize('NFKD')].filter(have).join('')).join('').replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s+/g, ' ').trim();
}
// Splits words into lines that fit in `room`. If they need more than `most`, or a word is too long for a line, it gives null. With `cut`, it ends the
// last line in dots and breaks the word instead.
function lines(font, text, room, most, cut) {
  const done = [];
  let line = '';
  for (let word of text.split(' ')) {
    if (line && width(font, `${line} ${word}`) <= room) { line += ' ' + word; continue; }
    if (line) done.push(line);
    for (let n; width(font, word) > room; word = word.slice(n)) {
      if (!cut) return null;
      for (n = word.length; width(font, word.slice(0, n)) > room;) n--;
      done.push(word.slice(0, n));
    }
    line = word;
  }
  done.push(line);
  if (done.length <= most) return done;
  if (!cut) return null;
  let last = done[most - 1];
  while (width(font, last + '…') > room) last = last.slice(0, -1);
  return [...done.slice(0, most - 1), last.replace(/[\s,(–—-]+$/, '') + '…'];
}
// Two lines that are as even as they can be: "Ascended Heroes / Elite Trainer Box" looks better than "Ascended Heroes Elite / Trainer Box".
function even(font, two) {
  const words = two.join(' ').split(' '), wide = [];
  let left = 0, right = 0, best = 1, least = Infinity;
  for (let i = 0; i < words.length; i++) right += wide[i] = width(font, words[i] + ' ');
  for (let i = 0; i < words.length - 1; i++) {
    left += wide[i];
    right -= wide[i];
    if (Math.max(left, right) < least) { least = Math.max(left, right); best = i + 1; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

// ---------- saving it as a PNG ----------
function png(own, tag) {
  const colours = new Uint8Array(COLOURS.length * 3);
  for (let i = 0; i < colours.length; i++) { const colour = COLOURS[i / 3 | 0]; colours[i] = Math.round(colour[i % 3] + colour[3] * own[i % 3] + colour[4] * tag[i % 3]); }
  const parts = {IHDR: [0, 0, WIDE >> 8, WIDE & 255, 0, 0, HIGH >> 8, HIGH & 255, 8, 3, 0, 0, 0], // its size, and that each dot is a byte that stands for a colour
    PLTE: colours, IDAT: deflateSync(all.subarray(0, SHEET), {level: 1, chunkSize: 1 << 16}), IEND: []};
  let size = 8, at = 8;
  for (const name in parts) size += parts[name].length + 12;
  const file = new Uint8Array(size), numbers = new DataView(file.buffer);
  file.set([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const name in parts) { // how long it is, what it is, what's in it, and a sum that shows it arrived whole
    const data = parts[name], done = at + 8 + data.length;
    numbers.setUint32(at, data.length);
    for (let i = 0; i < 4; i++) file[at + 4 + i] = name.charCodeAt(i);
    file.set(data, at + 8);
    numbers.setUint32(done, crc32(file.subarray(at + 4, done)));
    at = done + 4;
  }
  return file;
}

// ---------- the picture. What it says comes from pictureWords() in docs/views.js ----------
function background() {
  const bytes = all;
  bytes.fill(0, 0, SHELF * ROW);
  for (let n = 0; n < EDGE; n++) bytes.fill(FIRST_ROW + n, (SHELF + n) * ROW, (SHELF + n + 1) * ROW);
  bytes.fill(WHITE, (SHELF + EDGE) * ROW, SHEET);
  for (let at = SHELF * ROW; at < SHEET; at += ROW) bytes[at] = 0; // the byte before each row isn't a dot
}
function tag(wide) {
  const bytes = all;
  for (let row = 0; row < TALL; row++) {
    const start = (TAG + row) * ROW + 1 + LEFT, cut = Math.max(0, CUT - row, row + CUT + 1 - TALL);
    bytes.fill(DARK, start + cut, start + wide);
    if (cut) bytes[start + cut - 1] = HALF;
  }
  stamp(OURS, OURS.about.hole, 0, LEFT + 42, TAG + TALL / 2);
}
export function draw({name, price, where, more, small, date, type, pre}) {
  if (!all) { all = new Uint8Array(end); pairs = new Uint16Array(all.buffer); }
  background();
  const {name: big, long, price: huge, mark, shop, small: plain, date: top} = FONTS, room = RIGHT - LEFT;
  stamp(OURS, OURS.about.logo, 0, LEFT, 40);
  stamp(OURS, OURS.about.brand, 0, LEFT + 62, 78);
  write(top, date, Math.round(RIGHT - width(top, date)), 78);

  // the name sits on the shelf, so its last line is always at the same place
  const title = known(long, name);
  let said = known(big, name) === title && lines(big, title, room, 2);
  const font = said ? big : long, step = said ? 88 : 60;
  said ||= lines(long, title, room, 4, true);
  if (said.length === 2) said = even(font, said);
  for (let n = 0; n < said.length; n++) write(font, said[n], LEFT - 3, 330 - (said.length - 1 - n) * step);

  // a small $, the dollars, and raised cents that are left out when they're .00, the same as price() in docs/ui.js
  const [, dollars = price, cents = '00'] = /^\$([\d,]+)\.(\d\d)$/.exec(price) || [], sign = dollars !== price;
  let x = LEFT + 84;
  const before = sign ? Math.round(width(mark, '$')) + 2 : 0, wide = Math.round(width(huge, dollars)), after = cents === '00' ? 0 : Math.round(width(mark, cents)) + 5, across = 84 + before + wide + after + 34;
  tag(across);
  if (sign) write(mark, '$', x, 465);
  write(huge, dollars, x += before, 516);
  if (after) write(mark, cents, x + wide + 5, 465);

  // who has it, beside the tag, and what else to know
  const beside = LEFT + across + 40;
  let y = 444;
  for (const line of lines(shop, known(shop, where), RIGHT - beside, 2, true)) { write(shop, line, beside, y); y += 40; }
  y += 2;
  for (const line of lines(plain, known(plain, more), RIGHT - beside, 2, true)) { write(plain, line, beside, y); y += 34; }
  write(plain, known(plain, small), LEFT, 600);
  stamp(OURS, OURS.about.address, 0, RIGHT - OURS.about.address[4], 600);
  return png(OWN[type] || OWN.collection, pre ? TAGS.pre : TAGS.now);
}
