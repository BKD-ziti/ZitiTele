// ZitiTele: two script slots, one prompter.
// Lines run on a timed schedule (full run) or one at a time after a countdown
// (line by line). In a two-voice script you can read one part and the other
// part's lines stay on screen as timed gaps, so separate takes line up.

import { parse, plan, fmt, esc, pretty, plain } from './script.js';
import { SAMPLES } from './samples.js';

const $ = (id) => document.getElementById(id);
const PREFIX = 'zititele:';
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(PREFIX + k);
      return v === null ? d : v;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(PREFIX + k, v);
    } catch {}
  },
};
const num = (v, d, lo, hi) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const COLORS = ['#f6efe2', '#ffb347', '#9fd8a8', '#9cc8ff', '#f5a7b8', '#e3d77a'];
const desk = matchMedia('(min-width: 900px)');

function loadScripts() {
  try {
    const v = JSON.parse(store.get('scripts', 'null'));
    if (Array.isArray(v) && v.length === 2 && v.every((s) => s && typeof s.text === 'string')) {
      return v.map((s, i) => ({ name: String(s.name || '').slice(0, 40) || SAMPLES[i].name, text: s.text }));
    }
  } catch {}
  return SAMPLES.map((s) => ({ ...s }));
}
const saveScripts = () => store.set('scripts', JSON.stringify(S.scripts));

const S = {
  scripts: loadScripts(),
  slot: store.get('slot', '0') === '1' ? 1 : 0,
  pos: [0, 0],
  who: [store.get('who0', 'all'), store.get('who1', 'all')],
  mode: store.get('mode', 'run') === 'line' ? 'line' : 'run',
  pace: num(store.get('pace'), 2.5, 1.6, 3.6),
  fs: num(store.get('fs'), 52, 28, 120),
  mirror: store.get('mirror', '0') === '1',
  idx: 0,
  phase: 'idle', // idle · count · play · paused · done
  el: 0, // seconds into the take (full run) or into the line (line by line)
  t0: 0,
  cEnd: 0,
  off: 0,
};

let L = []; // cue lines of the current script
let speakers = [];
let spIdx = new Map();
let D = []; // planned length of each line
let ST = []; // planned start of each line, from the clap
let total = 0;
let empty = false;

const stage = $('stage');
const prompt = $('prompt');
const bar = $('bar');
const clock = $('clock');
const clockT = $('clockT');
const count = $('count');
const panel = $('panel');

// ---------------------------------------------------------------- policy

const rolling = () => S.phase === 'count' || S.phase === 'play';
const reader = () => {
  const w = S.who[S.slot];
  return spIdx.has(w) ? w : 'all';
};
const mine = (l) => l.kind === 'say' && (reader() === 'all' || l.who === reader());
const eligible = (i) => (S.mode === 'line' ? mine(L[i]) : true);
const isGap = (l) => S.mode === 'run' && l.kind === 'say' && !mine(l);
const offList = (l) => (l.kind === 'dir' ? S.mode === 'line' : !mine(l));
const nameOf = (key) => speakers[spIdx.get(key)]?.name ?? 'you';
const color = (l) => (l.kind === 'dir' ? 'var(--dim)' : COLORS[(spIdx.get(l.who) ?? 0) % COLORS.length]);
const canRoll = () => !empty && L.some((_, i) => eligible(i));

function nb(i, d) {
  let j = i + d;
  if (S.mode === 'line') while (j >= 0 && j < L.length && !eligible(j)) j += d;
  return j >= 0 && j < L.length ? j : -1;
}

function snap() {
  if (!eligible(S.idx)) {
    const j = nb(S.idx, 1);
    S.idx = j >= 0 ? j : Math.max(0, nb(-1, 1));
  }
  S.el = S.mode === 'run' ? ST[S.idx] : 0;
}

// ---------------------------------------------------------------- build

function build() {
  const parsed = parse(S.scripts[S.slot].text);
  L = parsed.lines;
  speakers = parsed.speakers;
  empty = !L.length;
  if (empty) {
    L = [{ kind: 'dir', text: 'this script is empty. paste one in under “edit script”.', hold: 1.5 }];
    speakers = [];
  }
  spIdx = new Map(speakers.map((s, i) => [s.key, i]));
  ({ d: D, st: ST, total } = plan(L, S.pace));
  if (S.idx >= L.length) S.idx = 0;
  snap();
  renderWho();
  renderList();
  render();
}

// ---------------------------------------------------------------- render

function renderWho() {
  const f = $('whoF');
  f.hidden = speakers.length < 2;
  if (f.hidden) return;
  const w = reader();
  const opts = [['all', speakers.length === 2 ? 'both' : 'everyone'], ...speakers.map((s) => [s.key, s.name])];
  $('who').innerHTML = opts
    .map(([v, t]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === w}">${esc(t)}</button>`)
    .join('');
}

let rowOn = null;
function renderList() {
  const solo = speakers.length < 2;
  $('list').innerHTML = L.map((l, i) => {
    const c = l.kind === 'dir' ? 'direction' : nameOf(l.who);
    const cls = `row ${l.kind}${solo ? ' solo' : ''}${offList(l) ? ' off' : ''}`;
    return `<li><button type="button" class="${cls}" data-i="${i}" style="--rc:${color(l)}"><span class="t">${fmt(ST[i])}</span><span class="c">${esc(c)}</span><span class="x">${esc(plain(l.text))}</span><span class="d">${D[i].toFixed(1)}s</span></button></li>`;
  }).join('');
  $('total').textContent = empty ? '' : fmt(total);
  rowOn = null;
}

function markRow() {
  const r = $('list').children[S.idx]?.firstElementChild ?? null;
  if (r === rowOn) return;
  rowOn?.classList.remove('on');
  r?.classList.add('on');
  rowOn = r;
  if (r && rolling() && (desk.matches || panel.classList.contains('open'))) r.scrollIntoView({ block: 'nearest' });
}

function side(el, j) {
  if (j < 0) {
    el.className = 'ln side';
    el.textContent = '';
    return;
  }
  const l = L[j];
  el.className = 'ln side ' + l.kind;
  el.style.setProperty('--rc', color(l));
  el.innerHTML = pretty(l.text);
}

function render() {
  const l = L[S.idx];
  const gap = isGap(l);
  const cur = $('cur');
  cur.className = 'cur ' + l.kind + (gap ? ' gap' : '');
  cur.style.setProperty('--rc', color(l));

  let tag = '';
  if (l.kind === 'dir') tag = empty ? '' : 'direction';
  else if (gap) tag = l.who === 'YOU' ? `your line · ${nameOf(reader())} stays quiet` : `${nameOf(l.who)}’s line · stay quiet`;
  else if (speakers.length > 1) tag = nameOf(l.who);
  $('tag').textContent = tag;
  $('now').innerHTML = pretty(l.text);
  side($('before'), nb(S.idx, -1));
  side($('after'), nb(S.idx, 1));

  const run = S.mode === 'run';
  const last = !run && nb(S.idx, 1) < 0;
  const go = $('go');
  go.textContent = {
    idle: '▶ roll',
    count: '■ stop',
    play: '❚❚ pause',
    paused: '▶ resume',
    done: run || last ? '↺ again' : '▶ next line',
  }[S.phase];
  go.disabled = !rolling() && !canRoll();
  $('hint').textContent = empty
    ? 'paste a script under “edit script” to start.'
    : {
        idle: run
          ? 'roll counts 3, 2, 1 from this line, then flashes. clap on the flash so every take lines up.'
          : 'roll records this line after 3, 2, 1. clap on the flash.',
        count: 'get set',
        play: run ? 'rolling. pause any time.' : 'rolling this line',
        paused: 'paused. resume counts you back in.',
        done: run ? 'that’s a take.' : last ? 'that was the last line.' : 'got it. next line when you’re ready.',
      }[S.phase];

  const busy = rolling();
  $('back').disabled = busy || nb(S.idx, -1) < 0;
  $('fwd').disabled = busy || nb(S.idx, 1) < 0;
  $('pace').disabled = busy;
  $('src').readOnly = busy;
  $('clear').disabled = busy;
  $('restore').disabled = busy;
  for (const b of document.querySelectorAll('#mode button, #who button, #list button')) b.disabled = busy;
  renderSlots();
  markRow();
  updateBars();
  fit();
  wake(busy);
}

function renderSlots() {
  for (const b of $('slots').querySelectorAll('button')) {
    const i = +b.dataset.v;
    b.setAttribute('aria-pressed', String(i === S.slot));
    b.querySelector('span').textContent = S.scripts[i].name;
    b.title = S.scripts[i].name + ' (' + (i + 1) + ')';
    b.disabled = rolling() && i !== S.slot;
  }
}

let clockText = '';
let totText = '';
function updateBars() {
  const run = S.mode === 'run';
  const into = run ? S.el - ST[S.idx] : S.el;
  bar.style.transform = `scaleX(${Math.min(1, Math.max(0, into / D[S.idx]))})`;
  const t = (run ? '' : 'line ') + fmt(S.el);
  if (t !== clockText) clock.textContent = clockText = t;
  const u = empty ? '' : ' / ' + fmt(run ? total : D[S.idx]);
  if (u !== totText) clockT.textContent = totText = u;
}

// Shrink the live line until it fits the screen; long lines on a phone stay readable.
function fit() {
  stage.style.setProperty('--fit', '1');
  const cs = getComputedStyle(stage);
  const room = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let f = 1;
  while (prompt.offsetHeight > room && f > 0.4) {
    f = Math.round((f - 0.08) * 100) / 100;
    stage.style.setProperty('--fit', String(f));
  }
}
let fitQ = 0;
const refit = () => {
  if (!fitQ) fitQ = requestAnimationFrame(() => ((fitQ = 0), fit()));
};

// ---------------------------------------------------------------- take

let countText = '';
let clapT = 0;
function showCount(t, clap) {
  count.hidden = false;
  count.className = 'count' + (clap ? ' clap' : '');
  if (String(t) !== countText) count.textContent = countText = String(t);
}
function hideCount() {
  count.hidden = true;
  countText = '';
}

let raf = 0;
const kick = () => {
  if (!raf) raf = requestAnimationFrame(loop);
};
const halt = () => {
  cancelAnimationFrame(raf);
  raf = 0;
};

function loop(now) {
  raf = 0;
  if (S.phase === 'count') {
    const r = (S.cEnd - now) / 1000;
    if (r > 0) showCount(Math.ceil(r));
    else {
      S.phase = 'play';
      S.t0 = now - S.off * 1000;
      if (S.off === 0) {
        showCount('clap', true);
        clearTimeout(clapT);
        clapT = setTimeout(hideCount, 550);
      } else hideCount();
      render();
    }
  }
  if (S.phase === 'play') {
    S.el = (now - S.t0) / 1000;
    if (S.mode === 'run') {
      let i = S.idx;
      while (i < L.length - 1 && S.el >= ST[i + 1]) i++;
      if (S.el >= total) {
        S.el = total;
        S.phase = 'done';
        i = L.length - 1;
      }
      if (i !== S.idx || S.phase === 'done') {
        S.idx = i;
        render();
      }
    } else if (S.el >= D[S.idx]) {
      S.el = D[S.idx];
      S.phase = 'done';
      render();
    }
    updateBars();
  }
  if (rolling()) kick();
}

function toggle() {
  if (rolling()) {
    S.phase = 'paused';
    hideCount();
    halt();
    render();
    return;
  }
  if (!canRoll()) return;
  if (S.mode === 'run') {
    if (S.phase === 'done') {
      S.idx = 0;
      S.el = 0;
    }
    S.off = S.el;
  } else {
    if (S.phase === 'done') {
      const n = nb(S.idx, 1);
      S.idx = n >= 0 ? n : nb(-1, 1);
    }
    S.el = 0;
    S.off = 0;
  }
  S.phase = 'count';
  S.cEnd = performance.now() + 3000;
  showCount(3);
  setPanel(false);
  render();
  kick();
}

function reset() {
  if (S.mode === 'run') S.idx = 0;
  S.phase = 'idle';
  hideCount();
  halt();
  snap();
  render();
}

function go(i) {
  if (rolling() || i < 0 || i >= L.length) return;
  S.idx = i;
  S.phase = 'idle';
  snap();
  render();
}
const step = (d) => go(nb(S.idx, d));

// Keep the screen awake while rolling.
let lock = null;
let wantLock = false;
async function wake(on) {
  wantLock = on;
  try {
    if (on && !lock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      const l = await navigator.wakeLock.request('screen');
      if (!wantLock) return void l.release();
      lock = l;
      l.addEventListener('release', () => {
        if (lock === l) lock = null;
      });
    } else if (!on && lock) {
      const l = lock;
      lock = null;
      await l.release();
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && rolling()) wake(true);
});

// ---------------------------------------------------------------- settings

function setFs(v) {
  S.fs = Math.min(120, Math.max(28, Math.round(v / 2) * 2));
  document.documentElement.style.setProperty('--fs', S.fs + 'px');
  $('size').value = S.fs;
  $('sizeO').textContent = S.fs;
  store.set('fs', S.fs);
  refit();
}
function setPace(v) {
  S.pace = Math.min(3.6, Math.max(1.6, Math.round(v * 10) / 10));
  $('pace').value = S.pace;
  $('paceO').textContent = S.pace.toFixed(1) + ' w/s';
  store.set('pace', S.pace);
}
function setMirror(v) {
  S.mirror = v;
  stage.classList.toggle('mirror', v);
  $('mirror').setAttribute('aria-pressed', String(v));
  store.set('mirror', v ? '1' : '0');
}
function setSlot(v) {
  if (rolling() || v === S.slot) return;
  flushEdit();
  S.pos[S.slot] = S.idx;
  S.slot = v;
  S.idx = S.pos[v];
  S.phase = 'idle';
  hideCount();
  store.set('slot', v);
  loadEditor();
  build();
}

const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const fullEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function toggleFull() {
  if (!canFull) return;
  try {
    const p = fullEl()
      ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      : (stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage);
    p?.catch?.(() => {});
  } catch {}
}
$('full').hidden = !canFull;

function setPanel(open) {
  if (desk.matches) open = false;
  const was = panel.classList.contains('open');
  if (open === was) return;
  panel.classList.toggle('open', open);
  $('scrim').hidden = !open;
  $('open').setAttribute('aria-expanded', String(open));
  if (open) panel.focus({ preventScroll: true });
  else if (panel.contains(document.activeElement)) $('open').focus({ preventScroll: true });
}
desk.addEventListener('change', () => {
  panel.classList.remove('open');
  $('scrim').hidden = true;
  $('open').setAttribute('aria-expanded', 'false');
});

// ---------------------------------------------------------------- editor

let editT = 0;
function applyEdit() {
  clearTimeout(editT);
  editT = 0;
  const t = $('src').value;
  if (t === S.scripts[S.slot].text) return;
  S.scripts[S.slot].text = t;
  saveScripts();
  if (S.phase !== 'idle') {
    S.phase = 'idle';
    hideCount();
  }
  build();
}
const flushEdit = () => editT && applyEdit();
function loadEditor() {
  $('src').value = S.scripts[S.slot].text;
  $('name').value = S.scripts[S.slot].name;
}

$('src').addEventListener('input', () => {
  clearTimeout(editT);
  editT = setTimeout(applyEdit, 250);
});
$('src').addEventListener('blur', flushEdit);
$('name').addEventListener('input', () => {
  S.scripts[S.slot].name = $('name').value.trim() || `script ${S.slot + 1}`;
  saveScripts();
  renderSlots();
});
$('name').addEventListener('blur', () => ($('name').value = S.scripts[S.slot].name));
$('clear').addEventListener('click', () => {
  const sc = S.scripts[S.slot];
  if (sc.text.trim() && !confirm(`Clear “${sc.name}”? This can’t be undone.`)) return;
  $('src').value = '';
  applyEdit();
  $('src').focus();
});
$('restore').addEventListener('click', () => {
  const sc = S.scripts[S.slot];
  const sample = SAMPLES[S.slot].text;
  if (sc.text === sample) return;
  if (sc.text.trim() && !confirm(`Replace “${sc.name}” with the sample script? Your text will be lost.`)) return;
  $('src').value = sample;
  applyEdit();
});

// ---------------------------------------------------------------- wiring

$('go').addEventListener('click', toggle);
$('back').addEventListener('click', () => step(-1));
$('fwd').addEventListener('click', () => step(1));
$('full').addEventListener('click', toggleFull);
$('open').addEventListener('click', () => setPanel(true));
$('shut').addEventListener('click', () => setPanel(false));
$('scrim').addEventListener('click', () => setPanel(false));
$('mirror').addEventListener('click', () => setMirror(!S.mirror));
stage.addEventListener('click', () => fullEl() && toggle()); // in fullscreen, tap anywhere to roll or pause

$('slots').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setSlot(+b.dataset.v);
});
$('mode').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || rolling() || b.dataset.v === S.mode) return;
  S.mode = b.dataset.v;
  store.set('mode', S.mode);
  for (const x of $('mode').children) x.setAttribute('aria-pressed', String(x === b));
  S.phase = 'idle';
  hideCount();
  snap();
  renderList();
  render();
});
$('who').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || rolling()) return;
  S.who[S.slot] = b.dataset.v;
  store.set('who' + S.slot, b.dataset.v);
  S.phase = 'idle';
  hideCount();
  snap();
  renderWho();
  renderList();
  render();
});
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('.row');
  if (!b || rolling()) return;
  go(+b.dataset.i);
  setPanel(false);
});
$('pace').addEventListener('input', (e) => {
  setPace(+e.target.value);
  build();
});
$('size').addEventListener('input', (e) => setFs(+e.target.value));

$('copy').addEventListener('click', async () => {
  const sc = S.scripts[S.slot];
  const rows = L.map((l, i) =>
    [fmt(ST[i]), D[i].toFixed(1) + 's', (l.kind === 'dir' ? 'direction' : nameOf(l.who)).toUpperCase(), plain(l.text)].join('\t'),
  );
  const text = `${sc.name}: timing sheet (from the clap, pace ${S.pace.toFixed(1)} words/sec, total ${fmt(total)})\n${rows.join('\n')}`;
  const b = $('copy');
  try {
    await navigator.clipboard.writeText(text);
    b.textContent = 'copied';
  } catch {
    b.textContent = 'copy blocked';
  }
  setTimeout(() => (b.textContent = 'copy'), 1400);
});

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  const tag = t.tagName;
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && t.type !== 'range')) return;
  const k = e.key;
  if (k === 'Escape') {
    if (panel.classList.contains('open')) {
      e.preventDefault();
      setPanel(false);
    }
    return;
  }
  // Space, and the B / . that presentation clickers send from their blank-screen button.
  if (k === ' ' || k === 'b' || k === 'B' || k === '.') {
    e.preventDefault();
    if (tag === 'BUTTON') t.blur();
    toggle();
    return;
  }
  if (tag === 'INPUT') return; // a slider keeps its arrow keys
  const act = {
    ArrowRight: () => step(1),
    ArrowDown: () => step(1),
    PageDown: () => step(1),
    ArrowLeft: () => step(-1),
    ArrowUp: () => step(-1),
    PageUp: () => step(-1),
    r: reset,
    R: reset,
    m: () => setMirror(!S.mirror),
    M: () => setMirror(!S.mirror),
    f: toggleFull,
    F: toggleFull,
    1: () => setSlot(0),
    2: () => setSlot(1),
    '-': () => setFs(S.fs - 4),
    _: () => setFs(S.fs - 4),
    '=': () => setFs(S.fs + 4),
    '+': () => setFs(S.fs + 4),
  }[k];
  if (act) {
    e.preventDefault();
    act();
  }
});

// ---------------------------------------------------------------- start

setFs(S.fs);
setPace(S.pace);
setMirror(S.mirror);
for (const x of $('mode').children) x.setAttribute('aria-pressed', String(x.dataset.v === S.mode));
loadEditor();
build();
new ResizeObserver(refit).observe(stage);
document.fonts?.ready.then(refit);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
