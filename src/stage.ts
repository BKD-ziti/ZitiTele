// The prompter itself. One renderer for the controller and every prompter
// window. Text and classes change only when the line or the take changes;
// each animation frame touches nothing but transforms and a few numbers, so
// it stays smooth on a laptop driving two extra screens.

import { pretty, type Line, type Script, type Timing } from './script.ts';
import { eligible, isGap, isTimed, policyOf, project, type Phase, type Policy, type Snap } from './engine.ts';
import { LOOK, roleColor, sideOf, type Look, type Side } from './look.ts';

export interface StageOpts {
  /** Serve one camera: lines for other cameras turn into "look at CAM X". */
  cam?: string;
  /** Show operator hints (controller only). */
  hints?: boolean;
}

export const IDLE: Snap = {
  idx: 0, phase: 'idle', take: 'full', advance: 'timed', readers: null,
  lineAt: 0, into: 0, prog: 0, countEnd: 0, clap: false, takeAt: 0,
};

const ARROW: Record<Side, [string, string]> = { left: ['← ', ''], right: ['', ' →'], top: ['↑ ', ''], none: ['', ''] };
/** Seconds before a camera change when the next camera's tally starts blinking. */
const PRE_CUE = 1.2;
const FLASH_MS = 600;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.append(e);
  return e;
}

export class Stage {
  readonly el: HTMLElement;
  private st: HTMLElement;
  private cue: HTMLElement;
  private prevEl: HTMLElement;
  private cur: HTMLElement;
  private tag: HTMLElement;
  private camEl: HTMLElement;
  private nowEl: HTMLElement;
  private bar: HTMLElement;
  private etaEl: HTMLElement;
  private nextEl: HTMLElement;
  private roll: HTMLElement;
  private rollIn: HTMLElement;
  private countEl: HTMLElement;
  private hintEl: HTMLElement | null;
  private tallies = new Map<string, HTMLElement>();
  private rows: HTMLElement[] = [];
  private tops: number[] = [];
  private eyePx = 0;
  private measured = false;

  private script: Script = { lines: [], roles: [], cams: [], cast: {} };
  private timing: Timing = { durs: [], starts: [], total: 0 };
  private html: string[] = [];
  private look: Look = LOOK;
  private snap: Snap = IDLE;
  private pol: Policy = policyOf(IDLE);
  private opts: StageOpts;

  // What's on screen, so frames only write what changed.
  private shownKey = '';
  private shownIdx = -1;
  private shownPhase: Phase = 'idle';
  private barX = -1;
  private scrollY = NaN;
  private countTxt = '';
  private tallyKey = '';
  private etaTxt = '';

  constructor(root: HTMLElement, opts: StageOpts = {}) {
    this.opts = opts;
    this.el = el('div', 'stage', root);
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Prompter');
    this.st = el('div', 'st', this.el);

    this.cue = el('div', 'cue', this.st);
    this.prevEl = el('p', 'side prev', this.cue);
    this.cur = el('div', 'cur', this.cue);
    const head = el('div', 'head', this.cur);
    this.tag = el('span', 'tag', head);
    this.camEl = el('span', 'cam', head);
    this.nowEl = el('p', 'now', this.cur);
    this.nowEl.setAttribute('aria-live', 'polite');
    this.etaEl = el('p', 'eta', this.cur);
    const track = el('div', 'track', this.cur);
    this.bar = el('i', '', track);
    this.nextEl = el('p', 'side next', this.cue);

    this.roll = el('div', 'roll', this.st);
    this.rollIn = el('div', 'roll-in', this.roll);
    el('div', 'eye', this.st);

    this.countEl = el('div', 'count', this.st);
    this.countEl.hidden = true;
    this.hintEl = opts.hints ? el('p', 'hint', this.st) : null;

    new ResizeObserver(() => {
      this.measured = false;
      this.frame(performance.timeOrigin + performance.now());
    }).observe(this.el);
  }

  setScript(script: Script, timing: Timing): void {
    this.script = script;
    this.timing = timing;
    this.html = script.lines.map((l) => pretty(l.text));
    this.rollIn.replaceChildren(
      ...script.lines.map((l, i) => {
        const p = el('p', 'rl');
        if (l.kind === 'say' && script.roles.length > 1) {
          const r = script.roles.find((x) => x.key === l.role);
          p.innerHTML = `<span class="who">${r?.name ?? ''}${l.cam ? ' · ' + l.cam : ''}</span>${this.html[i]}`;
        } else p.innerHTML = this.html[i];
        p.style.setProperty('--rc', this.color(l));
        return p;
      }),
    );
    this.rows = [...(this.rollIn.children as HTMLCollectionOf<HTMLElement>)];
    this.buildTallies();
    this.measured = false;
    this.shownKey = '';
    this.render();
  }

  /** New pace: same lines, new durations. */
  setTiming(timing: Timing): void {
    this.timing = timing;
    this.render();
  }

  /** Serve one camera (prompter windows), or '' for every line. */
  setCam(cam: string): void {
    this.opts.cam = cam || undefined;
    this.buildTallies();
    this.shownKey = '';
    this.render();
  }

  setLook(look: Look): void {
    const relayout = look.size !== this.look.size || look.width !== this.look.width || look.view !== this.look.view || look.dirs !== this.look.dirs || look.eye !== this.look.eye;
    this.look = look;
    const s = this.el.style;
    s.setProperty('--fs', look.size + 'px');
    s.setProperty('--w', String(look.width));
    s.setProperty('--eye', String(look.eye));
    this.cue.style.gridTemplateRows = `${look.eye}fr auto ${100 - look.eye}fr`;
    const c = this.el.classList;
    c.toggle('mx', look.mirror);
    c.toggle('my', look.flip);
    c.toggle('t-black', look.theme === 'black');
    c.toggle('v-scroll', look.view === 'scroll');
    c.toggle('no-dirs', !look.dirs);
    this.buildTallies();
    if (relayout) this.measured = false;
    this.shownKey = '';
    this.render();
  }

  setState(snap: Snap): void {
    if (snap.take !== this.snap.take || snap.advance !== this.snap.advance || String(snap.readers) !== String(this.snap.readers)) {
      this.pol = policyOf(snap);
      this.shownKey = '';
    }
    this.snap = snap;
    this.render();
  }

  /** Re-draw text and classes if the line or phase changed. */
  render(): void {
    const t = performance.timeOrigin + performance.now();
    const p = this.at(t);
    this.draw(p.idx, p.phase);
    this.frame(t);
  }

  /** Where the take is at time t, kept inside the script while a new one loads. */
  private at(t: number): { idx: number; lineAt: number; phase: Phase } {
    const L = this.script.lines;
    const p = project(this.snap, L, this.timing.durs, t, this.pol);
    p.idx = Math.max(0, Math.min(p.idx, L.length - 1));
    return p;
  }

  private color(l: Line): string {
    const r = this.script.roles.find((x) => x.key === l.role);
    return roleColor(r ? r.color : 0);
  }

  private side(cam: string): Side {
    return sideOf(this.look, cam, this.script.cams);
  }

  private buildTallies(): void {
    // A camera's own window sits in front of that lens: its tally is a frame
    // around the whole screen. Elsewhere each camera glows on its own edge.
    const own = this.opts.cam;
    const want = own ? [own] : this.script.cams.filter((c) => this.side(c) !== 'none');
    const key = own ? 'frame:' + own : want.map((c) => c + this.side(c)).join();
    if (this.st.dataset.tallies === key) return;
    this.st.dataset.tallies = key;
    for (const t of this.tallies.values()) t.remove();
    this.tallies.clear();
    for (const c of want) {
      const t = el('div', 'tally ' + (own ? 'frame' : this.side(c)), this.st);
      t.innerHTML = `<b>${c}</b>`;
      t.setAttribute('aria-hidden', 'true');
      this.tallies.set(c, t);
    }
    this.tallyKey = '';
  }

  /** Neighbouring line worth showing: skips lines this take won't stop on and hidden directions. */
  private nb(i: number, d: 1 | -1): number {
    const L = this.script.lines;
    for (let j = i + d; j >= 0 && j < L.length; j += d) {
      if (this.snap.take === 'line' && !eligible(L[j], this.pol)) continue;
      if (!this.look.dirs && L[j].kind === 'dir') continue;
      return j;
    }
    return -1;
  }

  /** The line on screen for line i: hidden directions show the line they lead into. */
  private visible(i: number): { at: number; waiting: boolean } {
    const L = this.script.lines;
    if (this.look.dirs || !L[i] || L[i].kind !== 'dir') return { at: i, waiting: false };
    const j = this.nb(i, 1);
    return j >= 0 ? { at: j, waiting: true } : { at: i, waiting: false };
  }

  private away(l: Line): boolean {
    return !!this.opts.cam && !!l.cam && l.cam !== this.opts.cam;
  }

  private draw(idx: number, phase: Phase): void {
    const key = idx + '|' + phase;
    if (key === this.shownKey) return;
    const lineChanged = idx !== this.shownIdx || !this.shownKey;
    this.shownKey = key;
    this.shownIdx = idx;
    this.shownPhase = phase;
    const L = this.script.lines;
    const c = this.el.classList;
    c.toggle('rolling', phase === 'play' || phase === 'count');
    c.toggle('empty', !L.length);

    if (!L.length) {
      this.cur.className = 'cur dir';
      this.tag.textContent = '';
      this.camEl.textContent = '';
      this.nowEl.textContent = 'Nothing to read yet. Write or import a script in the Script tab.';
      this.prevEl.textContent = this.nextEl.textContent = '';
      this.drawHint();
      return;
    }

    const { at, waiting } = this.visible(idx);
    const l = L[at];
    if (lineChanged) {
      const gap = isGap(l, this.pol);
      const away = this.away(l);
      this.cur.className = `cur ${l.kind}${gap ? ' gap' : ''}${waiting ? ' wait' : ''}${away ? ' away' : ''}`;
      this.cur.style.setProperty('--rc', this.color(l));
      const role = this.script.roles.find((r) => r.key === l.role);
      const many = this.script.roles.length > 1;
      this.tag.textContent = waiting ? 'up next' : l.kind === 'dir' ? 'direction' : gap ? `${role?.name ?? ''} · stay quiet` : many ? role?.name ?? '' : '';
      this.tag.hidden = !this.tag.textContent;
      if (l.cam) {
        const [a, b] = ARROW[this.side(l.cam)];
        this.camEl.textContent = away ? `look at ${a}CAM ${l.cam}${b}` : `${a}CAM ${l.cam}${b}`;
      } else this.camEl.textContent = '';
      this.camEl.hidden = !l.cam;
      this.nowEl.innerHTML = this.html[at];
      // Lean toward the camera on a shared screen; a camera's own window stays centred on its lens.
      this.cue.dataset.lean = this.look.lean && l.cam && !this.opts.cam ? this.side(l.cam) : '';
      this.drawSide(this.prevEl, this.nb(at, -1));
      this.drawSide(this.nextEl, this.nb(at, 1), l.cam);
      this.etaTxt = '';
      this.etaEl.textContent = '';
      this.etaEl.hidden = !away;
      this.scrollY = NaN;
    }
    // Scroll view: past lines fade, the live one lights up.
    for (let j = 0; j < this.rows.length; j++) {
      const lj = L[j];
      const cls = `rl ${lj.kind}${j < at ? ' past' : j === at ? ' on' : ''}${isGap(lj, this.pol) || (this.snap.take === 'line' && !eligible(lj, this.pol)) ? ' off' : ''}${this.away(lj) ? ' off' : ''}`;
      if (this.rows[j].className !== cls) this.rows[j].className = cls;
    }
    this.drawHint();
  }

  private drawSide(e: HTMLElement, j: number, fromCam?: string): void {
    const base = e === this.prevEl ? 'side prev' : 'side next';
    if (j < 0) {
      e.className = base;
      e.textContent = '';
      return;
    }
    const l = this.script.lines[j];
    let note = '';
    if (fromCam !== undefined && l.cam && l.cam !== fromCam) {
      const [a, b] = ARROW[this.side(l.cam)];
      note = `<span class="to">${a}CAM ${l.cam}${b}</span> `;
    }
    e.className = `${base} ${l.kind}${isGap(l, this.pol) ? ' gap' : ''}`;
    e.style.setProperty('--rc', this.color(l));
    e.innerHTML = note + this.html[j];
  }

  private drawHint(): void {
    const h = this.hintEl;
    if (!h) return;
    const { phase, take, advance } = this.snap;
    const full = take === 'full';
    const go = advance === 'manual' ? ' Next line: → or your clicker.' : advance === 'voice' ? ' Just read; it follows you.' : '';
    const hints: Record<Phase, string> = {
      idle: !this.script.lines.length ? '' : full ? 'Roll starts here after the countdown. Clap on the flash so every camera lines up.' : 'Record starts this line after the countdown. Clap on the flash.',
      count: 'Get set.',
      play: (full ? 'Rolling. Pause any time; Esc ends the take.' : 'Rolling this line.') + go,
      paused: 'Paused. Resume counts you back in; Esc ends the take.',
      done: full ? 'That’s a take. Roll again, or R for the top.' : this.nb(this.snap.idx, 1) < 0 ? 'Last line done. R goes back to the first.' : 'Got it. Next line when you’re ready; ← redoes this one.',
    };
    h.textContent = hints[phase];
  }

  private measure(): void {
    if (this.look.view !== 'scroll') return;
    this.tops = this.rows.map((r) => r.offsetTop);
    this.tops.push(this.rollIn.offsetHeight);
    this.eyePx = (this.el.clientHeight * this.look.eye) / 100;
    this.measured = true;
    this.scrollY = NaN;
  }

  /** Per-frame work. Returns true while it wants more frames. */
  frame(t: number): boolean {
    const L = this.script.lines;
    const s = this.snap;
    if (!L.length) return false;
    const p = this.at(t);
    if (p.idx !== this.shownIdx || p.phase !== this.shownPhase) this.draw(p.idx, p.phase);
    const l = L[p.idx];
    const d = this.timing.durs[p.idx] || 1;
    const timed = isTimed(l, this.pol);

    // Progress through the line: the clock for timed lines (and as a guide in
    // manual), what you've said for voice lines.
    let frac = 0;
    if (p.phase === 'play') frac = timed || s.advance === 'manual' ? (t - p.lineAt) / 1000 / d : s.prog;
    else if (p.phase === 'paused' || (p.phase === 'count' && !s.clap)) frac = s.into / d;
    else if (p.phase === 'done') frac = 1;
    frac = Math.min(1, Math.max(0, frac));
    if (Math.abs(frac - this.barX) > 0.001) {
      this.barX = frac;
      this.bar.style.transform = `scaleX(${frac})`;
    }

    // Countdown and clap flash.
    let txt = '';
    let clapOn = false;
    if (p.phase === 'count') txt = String(Math.max(1, Math.ceil((s.countEnd - t) / 1000)));
    else if (s.clap && p.phase === 'play' && t - s.countEnd < FLASH_MS && t >= s.countEnd) {
      clapOn = this.look.flash;
      txt = clapOn ? 'clap' : '';
    }
    if (txt !== this.countTxt) {
      this.countTxt = txt;
      this.countEl.hidden = !txt;
      this.countEl.textContent = txt;
      this.countEl.classList.toggle('clap', clapOn);
    }

    // Tally: the live camera glows; the next one blinks just before you turn to it.
    const live = p.phase === 'play' || p.phase === 'count';
    let soon = '';
    if (p.phase === 'play' && s.take === 'full') {
      const nx = L[this.visible(p.idx + 1).at];
      if (nx && nx.cam && nx.cam !== l.cam) {
        const left = timed ? (p.lineAt + d * 1000 - t) / 1000 : s.advance === 'voice' && s.prog >= 0.75 ? 0 : Infinity;
        if (left <= PRE_CUE) soon = nx.cam;
      }
    }
    const shown = L[this.visible(p.idx).at];
    const tallyKey = `${shown.cam}|${live}|${soon}`;
    if (tallyKey !== this.tallyKey) {
      this.tallyKey = tallyKey;
      for (const [cam, e] of this.tallies) {
        e.classList.toggle('on', cam === shown.cam);
        e.classList.toggle('live', cam === shown.cam && live);
        e.classList.toggle('soon', cam === soon);
      }
    }

    // A camera's own window: when it's another camera's turn, count down to this one's next line.
    if (this.opts.cam && this.away(shown)) {
      const eta = this.eta(p.idx, p.lineAt, p.phase, t);
      if (eta !== this.etaTxt) {
        this.etaTxt = eta;
        this.etaEl.textContent = eta;
      }
    }

    // Scroll view: glide so the live line sits on the eye line.
    if (this.look.view === 'scroll') {
      if (!this.measured) this.measure();
      const v = this.visible(p.idx).at;
      let n = v + 1;
      while (n < L.length && !this.look.dirs && L[n].kind === 'dir') n++;
      const top = this.tops[v] ?? 0;
      const nextTop = this.tops[n] ?? top;
      const glide = timed && p.phase === 'play' ? frac : s.advance === 'voice' && p.phase === 'play' ? s.prog : 0;
      const fs = Math.min(this.look.size, this.el.clientWidth * 0.11);
      const y = Math.round((this.eyePx - (top + (nextTop - top) * glide) - fs * 0.6) * 2) / 2;
      if (y !== this.scrollY) {
        this.roll.classList.toggle('ease', !(timed && p.phase === 'play'));
        this.scrollY = y;
        this.rollIn.style.transform = `translate3d(0,${y}px,0)`;
      }
    }
    return live || this.countTxt !== '';
  }

  /** "Your next line here in 3.2s" for a camera's own window. */
  private eta(idx: number, lineAt: number, phase: Phase, t: number): string {
    const L = this.script.lines;
    const cam = this.opts.cam!;
    let secs = phase === 'play' ? lineAt / 1000 + this.timing.durs[idx] - t / 1000 : this.timing.durs[idx] - (phase === 'paused' ? this.snap.into : 0);
    let known = isTimed(L[idx], this.pol);
    for (let j = idx + 1; j < L.length; j++) {
      if (L[j].kind === 'say' && (!L[j].cam || L[j].cam === cam)) {
        return known && phase !== 'idle' ? `your next line here in ${Math.max(0, secs).toFixed(1)}s` : 'your next line comes back here';
      }
      known = known && isTimed(L[j], this.pol);
      secs += this.timing.durs[j];
    }
    return 'no more lines on this camera';
  }
}
