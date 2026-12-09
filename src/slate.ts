// The audio slate: countdown pips and a 1 kHz sync tone on the clap. Both
// cameras' microphones hear it, so their audio waveforms line up on the same
// spike in the editor. Tones are scheduled on the audio clock, compensated for
// output latency, so the beep lands with the on-screen flash.

import { now } from './clock.ts';

export type Sound = 'off' | 'beep' | 'pips';

export class Slate {
  private ctx: AudioContext | null = null;
  private live = new Set<OscillatorNode>();

  /** Call from a click or key press the first time: browsers only start audio after a gesture. */
  unlock(): void {
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Audio-clock time for an absolute wall-clock ms. */
  private at(abs: number): number {
    const ctx = this.ctx!;
    const ts = ctx.getOutputTimestamp?.();
    if (ts && ts.performanceTime && ts.contextTime !== undefined) {
      return ts.contextTime + (abs - performance.timeOrigin - ts.performanceTime) / 1000;
    }
    return ctx.currentTime + (abs - now()) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0);
  }

  schedule(countEnd: number, countdown: number, sound: Sound, clap: boolean): void {
    this.cancel();
    if (sound === 'off' || !this.ctx) return;
    const base = this.at(countEnd);
    if (sound === 'pips') for (let k = 1; k <= Math.min(countdown, 5); k++) this.tone(base - k, 880, 0.07, 0.22);
    if (clap) this.tone(base, 1000, 0.16, 0.5);
  }

  cancel(): void {
    for (const o of this.live) {
      try {
        o.stop();
      } catch {
        /* already stopped */
      }
    }
    this.live.clear();
  }

  private tone(at: number, hz: number, len: number, vol: number): void {
    const ctx = this.ctx!;
    if (at < ctx.currentTime) return;
    const osc = new OscillatorNode(ctx, { frequency: hz });
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.003);
    g.gain.setValueAtTime(vol, at + len - 0.004);
    g.gain.linearRampToValueAtTime(0, at + len);
    osc.connect(g).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + len + 0.01);
    this.live.add(osc);
    osc.onended = () => {
      this.live.delete(osc);
      g.disconnect();
    };
  }
}
