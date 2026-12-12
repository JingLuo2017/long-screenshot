'use strict';
const assert = require('node:assert/strict');
require('../core.js');

// An independent exhaustive reference guards the edge sampling grid, the
// early-exit bound, and the closest three rows excluded from the runner-up.
function exhaustive(a, b, width, height, max) {
 const scores = [];
 for (let d = 0; d < max; d++) {
  let sum = 0, count = 0;
  const stop = Math.min(height - d - 1, Math.round(height * .95) - d);
  for (let y = Math.max(1, Math.round(height * .05)); y < stop; y += 3) {
   for (let x = 5; x < width - 5; x += 3) {
    const i = (y * width + x) * 4, j = i + d * width * 4;
    const edge = Math.abs(a[j] - a[j+4]) + Math.abs(a[j] - a[j+width*4]);
    if (edge < 8) continue;
    const delta = [0,1,2].reduce((n, c) => n + Math.abs(a[j+c] - b[i+c]), 0);
    sum += Math.min(delta, 120);
    count++;
   }
  }
  scores.push(count < 18 ? 999 : sum / count / 3);
 }
 const best = Math.min(...scores), shift = scores.indexOf(best);
 const next = Math.min(...scores.filter((v, i) => Math.abs(i - shift) > 3));
 return {best, shift, ambiguous:shift >= 2 && next - best < 1 && (next === 0 || next < best * 1.1)};
}
let seed = 863;
function pixel() {
 seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
 return seed >>> 24;
}
for (const [w,h] of [[59,99],[63,111],[77,134],[160,267]]) {
 const max = Math.floor(h * .45);
 for (const d of [0,1,2,3,16,max-1]) {
  const a = Uint8Array.from({length:w*h*4},pixel);
  const b = a.slice();
  b.set(a.subarray(d*w*4));
  for (let i = 0; i < b.length; i += 13) b[i] = pixel();
  const expected = exhaustive(a,b,w,h,max);
  const actual = ScrollshotCore.match(a,b,w,h,max);
  assert.equal(actual.shift,expected.shift);
  assert.equal(actual.ambiguous,expected.ambiguous);
  assert(Math.abs(actual.best - expected.best) < 1e-10);
 }
}
const tile = Uint8Array.from({length:64*16*4},pixel);
const list = new Uint8Array(tile.length * 8);
for (let y = 0; y < list.length; y += tile.length) list.set(tile,y);
const moved = list.slice();
moved.set(list.subarray(64*7*4));
assert(ScrollshotCore.match(list, moved, 64, 128, 50).ambiguous, 'two perfect alignments must be rechecked');
console.log('PASS 24 exact search comparisons and an equally plausible repeating-row match');
