// Playback engine: one state machine for every way of running a take.
//
//   take     full  — roll the script from the selected line, one clap.
//            line  — record one line at a time, each with its own countdown and clap.
//   advance  timed — lines change on the clock (pace + holds).
//            voice — your lines change when you finish saying them; directions,
//                    wordless lines and other people's lines keep their planned timing.
//            manual— lines change when you press next (keys, clicker, pedal).
//
// Timed lines chain from planned end times, never from when a frame happened
// to run, so a full timed take always lands exactly on the timing sheet.
// Everything a screen needs to draw is in `Snap`, so prompter windows can
// render (and extrapolate timed lines) without running an engine themselves.

import type { Line } from './script.ts';

export type Phase = 'idle' | 'count' | 'play' | 'paused' | 'done';
export type TakeMode = 'full' | 'line';
export type Advance = 'timed' | 'voice' | 'manual';

export interface Policy {
  take: TakeMode;
  advance: Advance;
  readers: ReadonlySet<string> | null;
}

/** Directions belong to everyone; dialogue belongs to the roles you're reading. */
export const mine = (l: Line, p: Policy): boolean => l.kind === 'dir' || !p.readers || p.readers.has(l.role);
/** Lines a take can stop on. Line-by-line only records your own dialogue. */
export const eligible = (l: Line, p: Policy): boolean => (p.take === 'line' ? l.kind === 'say' && mine(l, p) : true);
/** Someone else's line during a full take: hold still, leave room for it. */
export const isGap = (l: Line, p: Policy): boolean => p.take === 'full' && !mine(l, p);
/** Whether a line advances on the clock. */
export const isTimed = (l: Line, p: Policy): boolean =>
  p.advance === 'timed' || (p.advance === 'voice' && (l.kind === 'dir' || l.words === 0 || isGap(l, p)));

export interface Snap {
  idx: number;
  phase: Phase;
  take: TakeMode;
  advance: Advance;
  readers: string[] | null;
  /** Absolute ms the current line started (while playing). */
  lineAt: number;
  /** Seconds into the current line when paused. */
  into: number;
  /** Voice progress through the current line, 0–1. */
  prog: number;
  /** Absolute ms the countdown ends. */
  countEnd: number;
  /** The countdown ends in a clap (a fresh take, not a resume). */
  clap: boolean;
  /** Absolute ms of this take's clap; 0 when no take is running. */
  takeAt: number;
}

export const policyOf = (s: Pick<Snap, 'take' | 'advance' | 'readers'>): Policy => ({
  take: s.take,
  advance: s.advance,
  readers: s.readers ? new Set(s.readers) : null,
});

/**
 * Where a playing take is at `now`, following timed lines past the last
 * snapshot. Prompter windows use this so they stay on time even if the
 * controller's window is in the background.
 */
export function project(s: Snap, lines: Line[], durs: number[], now: number, p = policyOf(s)): { idx: number; lineAt: number; phase: Phase } {
  let { idx, lineAt } = s;
  if (s.phase !== 'play' || !lines.length) return { idx, lineAt, phase: s.phase };
  while (idx < lines.length && isTimed(lines[idx], p)) {
    const end = lineAt + durs[idx] * 1000;
    if (now < end) break;
    if (s.take === 'line' || idx + 1 >= lines.length) return { idx, lineAt, phase: 'done' };
    idx++;
    lineAt = end;
  }
  return { idx, lineAt, phase: 'play' };
}

export interface TakeLine {
  i: number;
  /** Seconds from the clap. */
  start: number;
  end: number;
}

export interface Take {
  at: number;
  take: TakeMode;
  advance: Advance;
  lines: TakeLine[];
}

export type Change = 'state' | 'line' | 'prog' | 'clap';

export class Engine {
  lines: Line[] = [];
  durs: number[] = [];
  take: TakeMode = 'full';
  advance: Advance = 'timed';
  readers: Set<string> | null = null;
  /** Countdown seconds before the clap. */
  countdown = 3;

  idx = 0;
  phase: Phase = 'idle';
  lineAt = 0;
  into = 0;
  prog = 0;
  countEnd = 0;
  clap = false;
  takeAt = 0;

  onChange: (why: Change) => void = () => {};
  onTake: (t: Take) => void = () => {};

  private log: TakeLine[] = [];
  private now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

  get policy(): Policy {
    return { take: this.take, advance: this.advance, readers: this.readers };
  }
  get rolling(): boolean {
    return this.phase === 'count' || this.phase === 'play';
  }
  /** A take is open (rolling or paused mid-take). */
  get live(): boolean {
    return this.rolling || this.phase === 'paused';
  }

  snap(): Snap {
    return {
      idx: this.idx, phase: this.phase, take: this.take, advance: this.advance,
      readers: this.readers ? [...this.readers] : null,
      lineAt: this.lineAt, into: this.into, prog: this.prog,
      countEnd: this.countEnd, clap: this.clap, takeAt: this.takeAt,
    };
  }

  eligible(i: number): boolean {
    return i >= 0 && i < this.lines.length && eligible(this.lines[i], this.policy);
  }
  timed(i = this.idx): boolean {
    return i >= 0 && i < this.lines.length && isTimed(this.lines[i], this.policy);
  }
  /** Next eligible line in direction d, or -1. */
  step(i: number, d: 1 | -1): number {
    for (let j = i + d; j >= 0 && j < this.lines.length; j += d) if (this.eligible(j)) return j;
    return -1;
  }
  first(): number {
    return this.eligible(0) ? 0 : this.step(0, 1);
  }

  /** New script or timing. Ends any take; keeps the selected line when it still exists. */
  load(lines: Line[], durs: number[]): void {
    if (this.live) this.finish();
    this.lines = lines;
    this.durs = durs;
    this.phase = 'idle';
    this.into = 0;
    this.prog = 0;
    this.idx = Math.min(this.idx, Math.max(0, lines.length - 1));
    this.settle();
    this.emit('state');
  }

  /** Change take mode, advance or readers. Only between takes. */
  configure(c: Partial<Pick<Engine, 'take' | 'advance' | 'readers' | 'countdown'>>): void {
    if (this.live) this.finish();
    Object.assign(this, c);
    this.phase = 'idle';
    this.into = 0;
    this.settle();
    this.emit('state');
  }

  /** Make sure the selected line is one this take can stop on. */
  private settle(): void {
    if (!this.lines.length) {
      this.idx = 0;
      return;
    }
    if (this.eligible(this.idx)) return;
    const n = this.step(this.idx, 1);
    const f = n >= 0 ? n : this.step(this.idx, -1);
    this.idx = f >= 0 ? f : 0;
  }

  toggle(): void {
    if (this.rolling) this.pause();
    else this.roll();
  }

  roll(): void {
    if (!this.lines.length || this.rolling) return;
    if (this.phase === 'paused') return this.count(false);
    if (this.phase === 'done') {
      if (this.take === 'full') this.idx = this.first();
      else {
        const n = this.step(this.idx, 1);
        if (n < 0) return; // that was the last line
        this.idx = n;
      }
    }
    if (!this.eligible(this.idx)) return;
    this.into = 0;
    this.prog = 0;
    this.count(true);
  }

  private count(clap: boolean): void {
    this.phase = 'count';
    this.clap = clap;
    this.countEnd = this.now() + this.countdown * 1000;
    this.emit('state');
    this.tick();
  }

  pause(): void {
    const t = this.now();
    if (this.phase === 'count') {
      // Stopped before the clap: nothing was recorded, so it's as if it never rolled.
      this.phase = this.clap ? 'idle' : 'paused';
    } else if (this.phase === 'play') {
      this.into = (t - this.lineAt) / 1000;
      this.phase = 'paused';
    } else return;
    this.emit('state');
  }

  /** End the take where it is (Esc). */
  stop(): void {
    if (!this.live) return;
    this.finish();
    this.phase = 'idle';
    this.into = 0;
    this.emit('state');
  }

  /** Back to the top (R). */
  reset(): void {
    if (this.live) this.finish();
    this.phase = 'idle';
    this.into = 0;
    this.prog = 0;
    this.idx = this.first();
    if (this.idx < 0) this.idx = 0;
    this.emit('state');
  }

  /** Select a line between takes. */
  jump(i: number): void {
    if (this.rolling || i < 0 || i >= this.lines.length) return;
    if (this.live) this.finish();
    this.idx = i;
    this.phase = 'idle';
    this.into = 0;
    this.prog = 0;
    this.settle();
    this.emit('state');
  }

  next(): void {
    this.move(1);
  }
  prev(): void {
    this.move(-1);
  }

  private move(d: 1 | -1): void {
    const t = this.now();
    if (this.phase === 'play') {
      if (d === 1) return this.endLine(t);
      // Back a line mid-take: re-read it (or the one before) from now.
      const at = (t - this.lineAt) / 1000;
      const j = at < 1 ? this.step(this.idx, -1) : this.idx;
      this.close(t);
      if (j >= 0) this.idx = j;
      this.open(t);
      this.emit('line');
      return;
    }
    if (this.phase === 'count') return;
    const j = this.step(this.idx, d);
    if (j < 0) return;
    if (this.live) this.finish();
    this.idx = j;
    this.phase = 'idle';
    this.into = 0;
    this.prog = 0;
    this.emit('state');
  }

  /** Voice progress through the current line. */
  setProg(p: number): void {
    if (this.phase !== 'play' || p === this.prog) return;
    this.prog = p;
    this.emit('prog');
  }

  /** The voice follower heard the end of the line. */
  voiceDone(): void {
    if (this.phase === 'play' && !this.timed()) this.endLine(this.now());
  }

  /** Advance the clock. Returns true while the engine wants more ticks. */
  tick(): boolean {
    const t = this.now();
    if (this.phase === 'count' && t >= this.countEnd) {
      const at = this.countEnd;
      this.phase = 'play';
      if (this.clap) {
        this.takeAt = at;
        this.log = [];
        this.lineAt = at;
        this.open(at);
        this.emit('clap');
      } else {
        this.lineAt = at - this.into * 1000;
        this.emit('state');
      }
    }
    while (this.phase === 'play' && this.timed()) {
      const end = this.lineAt + this.durs[this.idx] * 1000;
      if (t < end) break;
      this.endLine(end);
    }
    return this.rolling;
  }

  /** Finish the current line at absolute time `at` and move on. */
  private endLine(at: number): void {
    this.close(at);
    const n = this.take === 'full' ? this.step(this.idx, 1) : -1;
    if (n < 0) {
      this.finish(at);
      this.phase = 'done';
      this.into = this.durs[this.idx] ?? 0;
      this.emit('state');
      return;
    }
    this.idx = n;
    this.lineAt = at;
    this.into = 0;
    this.prog = 0;
    this.open(at);
    this.emit('line');
  }

  private open(at: number): void {
    this.lineAt = at;
    this.prog = 0;
    this.log.push({ i: this.idx, start: (at - this.takeAt) / 1000, end: -1 });
  }
  private close(at: number): void {
    const last = this.log[this.log.length - 1];
    if (last && last.end < 0) last.end = Math.max(last.start, (at - this.takeAt) / 1000);
  }

  /** Close the take log and hand it out. */
  private finish(at = this.now()): void {
    if (this.phase === 'play') this.close(at);
    else if (this.phase === 'paused' || (this.phase === 'count' && !this.clap)) this.close(this.lineAt + this.into * 1000);
    const lines = this.log.filter((l) => l.end >= 0);
    if (lines.length) this.onTake({ at: Date.now(), take: this.take, advance: this.advance, lines });
    this.log = [];
    this.takeAt = 0;
  }

  private emit(why: Change): void {
    this.onChange(why);
  }
}
