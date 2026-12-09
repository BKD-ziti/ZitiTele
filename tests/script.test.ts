import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, timing, lineDur, setCast, pretty, roleName, MIN_LINE, DIR_HOLD } from '../src/script.ts';

test('dialogue, directions, holds and beats', () => {
  const s = parse(`# a comment
[warm light] (1s)
ME: some people just have it.
NOODLE: [beat] yeah. that's the part (3s)
[cut]`);
  assert.equal(s.lines.length, 4);
  const [d, a, b, c] = s.lines;
  assert.deepEqual([d.kind, d.text, d.hold], ['dir', 'warm light', 1]);
  assert.deepEqual([a.kind, a.role, a.words, a.plain], ['say', 'ME', 5, 'some people just have it.']);
  assert.equal(b.role, 'NOODLE');
  assert.equal(b.beats, 0.9);
  assert.equal(b.hold, 3);
  assert.equal(b.plain, "yeah. that's the part");
  assert.equal(c.hold, null);
  assert.equal(s.roles.map((r) => r.name).join(), 'Me,Noodle');
});

test('lines without a name keep the speaker; solo scripts default to You', () => {
  const solo = parse('First line.\nSecond line.');
  assert.deepEqual(solo.lines.map((l) => l.role), ['YOU', 'YOU']);
  const s = parse('NOODLE:\nhave what.\nand you?\nME: it.');
  assert.deepEqual(s.lines.map((l) => l.role), ['NOODLE', 'NOODLE', 'ME']);
});

test('sentences with a colon stay dialogue', () => {
  const s = parse("YOU: hi\nHere's the thing: nobody remembers the food.\nhttps://bkdziti.com is the link");
  assert.equal(s.lines.length, 3);
  assert.ok(s.lines.every((l) => l.role === 'YOU'));
  assert.equal(s.lines[1].text, "Here's the thing: nobody remembers the food.");
  // Capitals read as a name (screenplay style).
  assert.equal(parse('BIG ZITI: yo').lines[0].role, 'BIG ZITI');
});

test('cameras: inline beats section beats cast', () => {
  const s = parse(`@cast YOU=A NOODLE=B
YOU: one
NOODLE: two
@A NOODLE: three
@C
YOU: four
[look up]
@-
NOODLE: five
@cast NOODLE=A
NOODLE: six
[no camera]`);
  assert.deepEqual(s.lines.map((l) => l.cam), ['A', 'B', 'A', 'C', 'C', 'B', 'A', '']);
  assert.deepEqual(s.cams, ['A', 'B', 'C']);
  assert.deepEqual(s.cast, { YOU: 'A', NOODLE: 'B' });
});

test('timing follows pace, beats and holds, rounded to 0.1 s', () => {
  const s = parse('ME: one two three four five\n[dir]\nME: hi\nME: held (2.5s)\nME: wait [beat 2s] go');
  const t = timing(s.lines, 2.5);
  assert.deepEqual(t.durs, [2.5, DIR_HOLD, MIN_LINE, 2.5, 3.3]);
  assert.deepEqual(t.starts, [0, 2.5, 4, 5.1, 7.6]);
  assert.equal(t.total, 10.9);
  assert.equal(lineDur(s.lines[0], 5), 1.5);
});

test('setCast writes, replaces and removes the @cast line', () => {
  const src = '# title\n\nYOU: hi';
  const a = setCast(src, { YOU: 'A', NOODLE: 'B' });
  assert.equal(a, '# title\n@cast YOU=A NOODLE=B\n\nYOU: hi');
  const b = setCast(a, { YOU: 'B', NOODLE: '' });
  assert.equal(b, '# title\n@cast YOU=B\n\nYOU: hi');
  assert.equal(setCast(b, {}), '# title\n\nYOU: hi');
  assert.deepEqual(parse(b).lines[0].cam, 'B');
});

test('display text escapes HTML and marks beats', () => {
  assert.equal(pretty('a <b> [beat] c [laughs]'), 'a &lt;b&gt; <span class="beat">beat</span> c <span class="note">laughs</span>');
  assert.equal(roleName('BIG ZITI'), 'Big Ziti');
  assert.equal(roleName('DeShawn'), 'DeShawn');
});
