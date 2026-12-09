import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokens, follow, lineDone, similar } from '../src/match.ts';

const line = tokens("I've been in a 400 degree oven for forty minutes. Don't talk to me about work.");

test('tokens normalise case, accents and punctuation', () => {
  assert.deepEqual(tokens("Café, don't — STOP!"), ['cafe', 'dont', 'stop']);
});

test('follows a clean read to the end', () => {
  const r = follow(line, tokens("i've been in a 400 degree oven for forty minutes don't talk to me about work"));
  assert.equal(r.matched, line.length);
  assert.equal(r.used, 16);
});

test('tolerates dropped, misheard and spelled-out words', () => {
  const r = follow(line, tokens('been in a four hundred degree often for 40 minutes dont talk to me about work'));
  assert.equal(r.matched, line.length);
});

test('extra words after the line are left for the next one', () => {
  const short = tokens('have what.');
  const r = follow(short, tokens('have what and you got it'));
  assert.deepEqual(r, { matched: 2, used: 2 });
});

test('partial reads report progress, not completion', () => {
  const r = follow(line, tokens("i've been in a 400 degree"));
  assert.equal(r.matched, 6);
  assert.equal(lineDone(r.matched, line.length, 0), false);
  assert.equal(lineDone(r.matched, line.length, 5000), false);
});

test('done at the last word, the second-to-last on long lines, or a pause near the end', () => {
  assert.equal(lineDone(2, 2, 0), true);
  assert.equal(lineDone(1, 2, 0), false);
  assert.equal(lineDone(15, 16, 0), true);
  assert.equal(lineDone(12, 16, 0), false);
  assert.equal(lineDone(12, 16, 1500), true);
  assert.equal(lineDone(0, 0, 700), true);
});

test('short words need an exact match', () => {
  assert.equal(similar('the', 'then'), false);
  assert.equal(similar('minutes', 'minute'), true);
  assert.equal(similar('generosity', 'generousity'), true);
});
