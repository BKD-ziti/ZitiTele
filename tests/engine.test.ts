import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine, project, type Take } from '../src/engine.ts';
import { parse, timing } from '../src/script.ts';
import { clock, srtTime, toSRT, toCSV, slug } from '../src/format.ts';

const SCRIPT = `[open] (1s)
ME: one two three four five
NOODLE: have what
ME: it
[cut] (1s)`;

function rig(src = SCRIPT, pace = 2.5) {
  let t = 1000;
  const e = new Engine(() => t);
  const s = parse(src);
  const tm = timing(s.lines, pace);
  e.load(s.lines, tm.durs);
  const takes: Take[] = [];
  e.onTake = (k) => takes.push(k);
  return { e, s, tm, takes, at: (ms: number) => { t = ms; e.tick(); }, get t() { return t; } };
}

test('a timed full take lands exactly on the timing sheet', () => {
  const r = rig();
  r.e.roll();
  assert.equal(r.e.phase, 'count');
  r.at(3999);
  assert.equal(r.e.phase, 'count');
  r.at(4000); // clap
  assert.equal(r.e.phase, 'play');
  assert.equal(r.e.takeAt, 4000);
  // Skip far ahead in one tick: every line still starts on its planned time.
  r.at(4000 + r.tm.total * 1000 + 50);
  assert.equal(r.e.phase, 'done');
  assert.equal(r.takes.length, 1);
  assert.deepEqual(r.takes[0].lines.map((l) => l.start), r.tm.starts);
  assert.equal(r.takes[0].lines.at(-1)!.end, r.tm.total);
});

test('project() agrees with the engine for prompter windows', () => {
  const r = rig();
  r.e.roll();
  r.at(4000);
  const snap = r.e.snap();
  for (const ms of [4000, 5500, 7000, 9000, 11000, 20000]) {
    const p = project(snap, r.s.lines, r.tm.durs, ms);
    r.at(ms);
    assert.equal(p.idx, r.e.idx, `idx at ${ms}`);
    assert.equal(p.phase, r.e.phase === 'done' ? 'done' : 'play');
  }
});

test('voice mode: your lines wait for you, other lines and directions keep time', () => {
  const r = rig();
  r.e.configure({ advance: 'voice', readers: new Set(['ME']) });
  r.e.roll();
  r.at(4000);
  assert.equal(r.e.idx, 0); // [open] is timed
  r.at(5000);
  assert.equal(r.e.idx, 1); // ME's line now waits for the voice
  r.at(60000);
  assert.equal(r.e.idx, 1);
  r.e.voiceDone();
  assert.equal(r.e.idx, 2); // NOODLE is a gap: timed from the moment ME finished
  assert.equal(r.e.lineAt, 60000);
  r.at(60000 + r.tm.durs[2] * 1000);
  assert.equal(r.e.idx, 3);
});

test('line by line: only your lines, each its own take with a clap', () => {
  const r = rig();
  r.e.configure({ take: 'line', readers: new Set(['ME']) });
  assert.equal(r.e.idx, 1);
  r.e.roll();
  r.at(4000);
  r.at(4000 + r.tm.durs[1] * 1000);
  assert.equal(r.e.phase, 'done');
  assert.equal(r.takes.length, 1);
  r.e.roll(); // next line: skips NOODLE
  assert.equal(r.e.idx, 3);
  assert.equal(r.e.phase, 'count');
  r.at(r.t + 3000);
  assert.equal(r.e.takeAt, r.t);
  r.e.next(); // manual finish
  assert.equal(r.e.phase, 'done');
  assert.equal(r.takes.length, 2);
  assert.deepEqual(r.takes[1].lines.map((l) => [l.i, l.start]), [[3, 0]]);
});

test('pause, resume without a new clap, and stop logs the take', () => {
  const r = rig();
  r.e.configure({ advance: 'manual' });
  r.e.roll();
  r.at(4000);
  r.at(4500);
  r.e.pause();
  assert.equal(r.e.phase, 'paused');
  assert.equal(r.e.into, 0.5);
  r.e.roll();
  assert.equal(r.e.clap, false);
  r.at(r.t + 3000);
  assert.equal(r.e.phase, 'play');
  assert.equal(r.e.takeAt, 4000);
  r.e.next();
  r.e.stop();
  assert.equal(r.takes.length, 1);
  assert.equal(r.takes[0].lines.length, 2);
  assert.equal(r.takes[0].lines[1].i, 1);
});

test('stopping during the countdown records nothing', () => {
  const r = rig();
  r.e.roll();
  r.at(2000);
  r.e.pause();
  assert.equal(r.e.phase, 'idle');
  r.e.stop();
  assert.equal(r.takes.length, 0);
});

test('time formats and exports', () => {
  assert.equal(clock(83.42), '1:23.4');
  assert.equal(clock(59.97), '1:00.0');
  assert.equal(srtTime(3723.5), '01:02:03,500');
  assert.equal(toSRT([{ start: 0, end: 1.25, text: 'hi' }]), '1\n00:00:00,000 --> 00:00:01,250\nhi\n');
  assert.equal(toCSV([['a', 'b,c', 'say "hi"', 1.5]]), 'a,"b,c","say ""hi""",1.5\r\n');
  assert.equal(slug('Corner Piece!'), 'corner-piece');
});

test('voice mode keeps time on wordless lines like [laughs]', () => {
  const r = rig('ME: hello there\nME: [laughs] (2s)\nME: and we are back');
  r.e.configure({ advance: 'voice' });
  r.e.roll();
  r.at(4000);
  r.e.voiceDone();
  assert.equal(r.e.idx, 1);
  assert.equal(r.e.timed(), true);
  r.at(4000 + 2000);
  assert.equal(r.e.idx, 2);
  assert.equal(r.e.timed(), false);
});
