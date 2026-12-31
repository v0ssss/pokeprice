// Draws the picture shown with a shared link to a product: its name, the cheapest price and the shop that has it, the date and our address.
// Everything in it is our own. The box is one the site draws when there's no photo, and no shop's photo or official art is used.
// Cloudflare's free plan allows 10 ms of computing for each request, too little for a drawing library, or for going through three quarters of a
// million dots here. So letters.mjs has every letter ready-made, and the heavy work is left to functions that are built in: they unpack the
// letters, copy them onto a sheet a row of dots at a time, and pack the sheet. It's a PNG because the apps that show previews don't draw SVG.
// Most pictures are the first one a newly started copy of the site draws, when nothing has warmed up. Plain loops are much quicker then than
// tidier ways of writing the same thing: they took the first picture from 19 ms to 11 on the computer this was written on, and later ones take 4.
import {Buffer} from 'node:buffer';
import {crc32, deflateSync, inflateSync} from 'node:zlib';
import {BOXES, COLOURS, FONTS, OURS, OWN, PAIRS} from './letters.mjs';

const WIDE = 1200, HIGH = 630, LEFT = 64, RIGHT = WIDE - 64; // the size those apps ask for, and how far in from its sides everything starts
const ROW = WIDE + 1, SHEET = ROW * HIGH; // one byte for each dot, and in a PNG one more at the start of each row

// ---------- the letters ----------
// One long line of bytes, kept for the next picture: the sheet, then the letters. Each size is unpacked the first time it's used.
let all, pairs, end = SHEET;
for (const part of [...Object.values(FONTS), OURS, ...Object.values(BOXES)]) { part.at = end; end += part.bytes; }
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
// Splits words into lines that fit in `room`. If they need more than `most`, it gives null, or ends the last line in dots when `cut` says so.
function lines(font, text, room, most, cut) {
  const done = [];
  let line = '';
  for (let word of text.split(' ')) {
    if (line && width(font, `${line} ${word}`) <= room) { line += ' ' + word; continue; }
    if (line) done.push(line);
    for (let n; width(font, word) > room; word = word.slice(n)) { // one very long word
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

// ---------- saving it as a PNG ----------
function png(own) {
  const colours = new Uint8Array(COLOURS.length * 3);
  for (let i = 0; i < colours.length; i++) { const colour = COLOURS[i / 3 | 0]; colours[i] = Math.round(colour[i % 3] + colour[3] * own[i % 3]); }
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
export function draw({name, price, where, more, small, date, shape, colour}) {
  if (all) all.fill(0, 0, SHEET); else { all = new Uint8Array(end); pairs = new Uint16Array(all.buffer); }
  const {name: big, long, price: huge, shop, small: plain} = FONTS, beside = RIGHT - 300 - 20 - LEFT; // the room beside the box
  const one = (font, text, room, x, y) => write(font, lines(font, known(font, text), room, 1, true)[0], x, y);
  stamp(OURS, OURS.about.logo, 0, LEFT, 46);
  stamp(OURS, OURS.about.brand, 0, LEFT + 62, 83);
  write(plain, date, Math.round(RIGHT - width(plain, date)), 82);

  const two = lines(big, known(big, name), RIGHT - LEFT, 2);
  if (two) two.forEach((line, n) => write(big, line, LEFT, (two.length > 1 ? 180 : 214) + n * 68));
  else lines(long, known(long, name), RIGHT - LEFT, 3, true).forEach((line, n) => write(long, line, LEFT, 160 + n * 51));

  one(huge, price, beside, LEFT - 4, 412);
  one(shop, where, beside, LEFT, 468);
  one(plain, more, beside, LEFT, 512);
  one(plain, small, beside, LEFT, 580);
  stamp(BOXES[shape], BOXES[shape].about, 0, RIGHT - 300, 292);
  stamp(OURS, OURS.about.address, 0, RIGHT - 218, 580);
  return png(OWN[colour - 1]);
}
