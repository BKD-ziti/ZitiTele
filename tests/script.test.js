import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, plan, autoTime, setHold, fmt, pretty, plain, countWords, beatTime, DIR_HOLD, BEAT, MIN_LINE } from '../script.js';

// Real scripts to test against: the two-hander ZitiTele grew out of, and a piece to camera.
const CORNER = `[warm clean light. you on the left third, empty space on the right for the noodle] (1s)
ME: some people just have it. you can tell.
NOODLE: have what.
ME: it. you know. the thing.
NOODLE: and you've got it.
ME: i've got some of it.
NOODLE: how'd you get it?
ME: worked for it.
NOODLE: i've been in a 400 degree oven for forty minutes. don't talk to me about work.
ME: look, there's only so much to go around.
NOODLE: there's plenty of cheese. it's just all on top.
ME: so climb up.
NOODLE: through what? the guys already up there?
NOODLE: everything i've got down here is just what dripped off you.
ME: so... you're welcome?
NOODLE: that's not generosity. that's gravity.
ME: you'd do the exact same thing if you were up here.
NOODLE: [beat] yeah. that's the part that gets me.
NOODLE: not that you have it. that the whole pan's built around who does.
[SWAP: harsh overhead light on you, noodle now in the warm frame] (1.5s)
NOODLE: ...huh. nice up here.
[you just stare at it] (2s)
NOODLE: i mean. i did kinda work for this.
[cut to black] (1s)`;
const MONO = `[settle in, find the lens] (2s)
Most people don't remember what they ate.
They remember where they were, who was there, and how it felt.
That's the part we design for. [beat]
The light, the plate, the music, the story on the menu.
So today: one dish, start to finish, and every choice behind it.
Let's cook.
[hold on the wide] (2s)`;

test('two voices: ME and NOODLE become you and noodle', () => {
  const { lines, speakers } = parse('ME: hi there.\nNOODLE: have what.\nME: it.');
  assert.deepEqual(speakers, [{ key: 'YOU', name: 'you' }, { key: 'NOODLE', name: 'noodle' }]);
  assert.deepEqual(lines.map((l) => l.who), ['YOU', 'NOODLE', 'YOU']);
  assert.equal(lines[1].text, 'have what.');
});

test('a plain script is all yours, one cue per line', () => {
  const { lines, speakers } = parse('Most people forget.\n\n  They remember how it felt.  \n');
  assert.deepEqual(speakers, [{ key: 'YOU', name: 'you' }]);
  assert.deepEqual(lines.map((l) => [l.kind, l.who, l.text]), [
    ['say', 'YOU', 'Most people forget.'],
    ['say', 'YOU', 'They remember how it felt.'],
  ]);
});

test('directions hold for their time, or 1.5 s', () => {
  const { lines } = parse('[warm light] (2s)\n[SWAP: harsh light on you] (1.5s)\n[cut]');
  assert.deepEqual(lines.map((l) => [l.kind, l.text, l.hold]), [
    ['dir', 'warm light', 2],
    ['dir', 'SWAP: harsh light on you', 1.5],
    ['dir', 'cut', null],
  ]);
  assert.deepEqual(plan(lines, 2.5).d, [2, 1.5, DIR_HOLD]);
});

test('a sentence with a colon is not a speaker', () => {
  const { lines, speakers } = parse("Here's the thing: it works.\nSo today: one dish.\nTip: salt the water.");
  assert.equal(speakers.length, 1);
  assert.deepEqual(lines.map((l) => l.text), ["Here's the thing: it works.", 'So today: one dish.', 'Tip: salt the water.']);
});

test('capitals, or a name used twice, make a speaker', () => {
  assert.deepEqual(parse('BIG ZITI: hello\nyou: hi').speakers.map((s) => s.name), ['big ziti', 'you']);
  assert.deepEqual(parse('Noodle: a\nMe: b\nNoodle: c').speakers.map((s) => s.name), ['noodle', 'you']);
});

test('unlabeled lines continue the last speaker; a name alone switches', () => {
  const { lines } = parse('NOODLE: one\ntwo\nME:\nthree');
  assert.deepEqual(lines.map((l) => [l.who, l.text]), [['NOODLE', 'one'], ['NOODLE', 'two'], ['YOU', 'three']]);
});

test('timing: words at pace, plus a breath and beats; a held line is exact', () => {
  const { lines } = parse('ME: one two three four five\nME: wait [beat] there\nME: hold this (4s)\nME: hi');
  const p = plan(lines, 2.5);
  assert.deepEqual(p.d, [2.5, 2.2, 4, MIN_LINE]);
  assert.deepEqual(p.st, [0, 2.5, 4.7, 8.7]);
  assert.equal(p.total, 9.8);
  assert.equal(beatTime('a [beat] b [beat 2s] c'), BEAT + 2);
  assert.equal(countWords('wait [beat] — there!'), 2);
});

test('long paragraphs become cues at sentence ends', () => {
  const s = 'This is one sentence with exactly ten words in it. ';
  const { lines } = parse(s.repeat(5).trim());
  assert.ok(lines.length >= 2);
  assert.ok(lines.every((l) => countWords(l.text) <= 24));
  assert.equal(lines.map((l) => l.text).join(' '), s.repeat(5).trim());
});

test('the timing sheet adds up to the total', () => {
  for (const text of [CORNER, MONO]) {
    const { lines } = parse(text);
    const p = plan(lines, 2.5);
    const end = p.st.at(-1) + p.d.at(-1);
    assert.equal(Math.round(end * 10) / 10, p.total);
  }
});

test('a two-hander keeps its lines, voices and directions', () => {
  const { lines, speakers } = parse(CORNER);
  assert.equal(lines.length, 24);
  assert.deepEqual(speakers.map((s) => s.name), ['you', 'noodle']);
  assert.equal(lines.filter((l) => l.kind === 'dir').length, 4);
});

test('a piece to camera: one voice, no names needed', () => {
  const { lines, speakers } = parse(MONO);
  assert.equal(speakers.length, 1);
  assert.equal(lines.filter((l) => l.kind === 'say').length, 6);
  assert.ok(lines.some((l) => l.text.startsWith('So today: one dish')));
});

test('an empty script has no lines', () => {
  assert.deepEqual(parse('').lines, []);
  assert.deepEqual(parse('  \n\n  ').lines, []);
});

test('formatting', () => {
  assert.equal(fmt(0), '0:00.0');
  assert.equal(fmt(70.84), '1:10.8');
  assert.equal(pretty('a <b> [beat] c [whisper]'), 'a &lt;b&gt; <span class="beat">beat</span> c <span class="aside">whisper</span>');
  assert.equal(plain('yeah [beat] that  part'), 'yeah that part');
});

// ---------------------------------------------------------------- editing times from the timing sheet

const words = (n, w = 'word') => Array.from({ length: n }, () => w).join(' ');

test('each cue knows which line of the text it came from', () => {
  const { lines } = parse('\nME: one\n\n[look up] (2s)\n  two\n');
  assert.deepEqual(lines.map((l) => l.src), [1, 3, 4]);
});

test('with no time set, a line runs for its automatic time', () => {
  const { lines } = parse('ME: one two three four five\n[walk in]\nME: hi');
  assert.deepEqual(plan(lines, 2.5).d, lines.map((l) => Math.round(autoTime(l, 2.5) * 10) / 10));
  assert.equal(autoTime(lines[1], 2.5), DIR_HOLD);
  assert.equal(autoTime(lines[2], 2.5), MIN_LINE);
});

test('setting a time writes it at the end of the line; auto takes it off', () => {
  const t = 'ME: hello there\n\nNOODLE: what. (2s)';
  const set = setHold(t, 0, 3);
  assert.equal(set, 'ME: hello there (3s)\n\nNOODLE: what. (2s)');
  assert.equal(parse(set).lines[0].hold, 3);
  assert.equal(setHold(t, 1, 4.25), 'ME: hello there\n\nNOODLE: what. (4.3s)');
  assert.equal(setHold(t, 1, null), 'ME: hello there\n\nNOODLE: what.');
  assert.equal(setHold(t, 1, 2), t, 'same time: text unchanged');
  assert.equal(setHold(t, 0, null), t, 'already automatic: text unchanged');
});

test('a direction takes a time the same way', () => {
  assert.equal(setHold('[walk in]\nME: hi', 0, 2.5), '[walk in] (2.5s)\nME: hi');
  assert.equal(setHold('[walk in] (4s)\nME: hi', 0, null), '[walk in]\nME: hi');
});

test('Windows line endings are read and written as plain newlines', () => {
  assert.equal(setHold('ME: one\r\nME: two', 1, 2), 'ME: one\nME: two (2s)');
});

test('timing part of a long line gives each of its cues a line of its own', () => {
  const s1 = 'First ' + words(14) + '.';
  const s2 = 'Second ' + words(14) + '.';
  const s3 = 'Third ' + words(14) + '.';
  const t = `[open]\n  NOODLE: ${s1} ${s2} ${s3}\nME: done`;
  const before = parse(t).lines;
  assert.equal(before.length, 5);
  const out = setHold(t, 2, 6);
  assert.equal(out, `[open]\n  NOODLE: ${s1}\n  ${s2} (6s)\n  ${s3}\nME: done`);
  const after = parse(out).lines;
  assert.deepEqual(after.map((l) => [l.who, l.text]), before.map((l) => [l.who, l.text]));
  assert.deepEqual(after.map((l) => l.hold), [null, null, 6, null, null]);
});

test('a time that would change any other line is refused', () => {
  // On a line of its own, the second sentence would read as a new speaker, LATER.
  const t = `NOODLE: Start ${words(24)}. LATER: we eat ${words(12)}.`;
  assert.equal(parse(t).lines.length, 2);
  assert.equal(setHold(t, 1, 3), null);
  assert.equal(setHold(t, 9, 3), null, 'no such line');
  assert.equal(setHold(t, 0, 0), null, 'no time is not a time');
});
