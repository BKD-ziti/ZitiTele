// ZitiTele: two script slots, one prompter.
// Lines run on a timed schedule (full run) or one at a time after a countdown
// (line by line). In a two-voice script you can read one part and the other
// part's lines stay on screen as timed gaps, so separate takes line up.

import { parse, plan, autoTime, setHold, fmt, esc, pretty, plain } from './script.js';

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
const finePointer = matchMedia('(pointer: fine)');

// Both slots start empty. A slot still holding one of the sample scripts an
// earlier version shipped with is emptied too.
const defaultName = (i) => `script ${i + 1}`;
const OLD_SAMPLES = [
  ['corner piece', '[warm clean light. you on the left third, empty space on the right for the noodle] (1s)\nME: some people just have it.'],
  ['script 2', "[settle in, find the lens] (2s)\nMost people don't remember what they ate."],
];
function loadScripts() {
  try {
    const v = JSON.parse(store.get('scripts', 'null'));
    if (Array.isArray(v) && v.length === 2 && v.every((s) => s && typeof s.text === 'string')) {
      return v.map((s, i) => {
        const name = String(s.name || '').slice(0, 40) || defaultName(i);
        const [oldName, oldStart] = OLD_SAMPLES[i];
        return name === oldName && s.text.startsWith(oldStart) ? { name: defaultName(i), text: '' } : { name, text: s.text };
      });
    }
  } catch {}
  return [0, 1].map((i) => ({ name: defaultName(i), text: '' }));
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
    L = [{ kind: 'dir', text: '', hold: 0 }]; // keeps the take logic simple; the start card covers it
    speakers = [];
  }
  stage.classList.toggle('empty', empty);
  $('startH').textContent = `${S.scripts[S.slot].name} is empty`;
  spIdx = new Map(speakers.map((s, i) => [s.key, i]));
  ({ d: D, st: ST, total } = plan(L, S.pace));
  if (S.idx >= L.length) S.idx = 0;
  snap();
  renderWho();
  renderList();
  render();
}

// ---------------------------------------------------------------- timing sheet: changing a line's time

// − and + move a time to the next half second; typing sets it to the tenth.
const T_STEP = 0.5;
const T_MIN = 0.2;
const T_MAX = 120;
const tenth = (x) => Math.round(x * 10) / 10;

function timeEditor() {
  return `<div class="tedit" role="group" aria-label="How long this line stays up">
<div class="tset"><button type="button" class="tstep" data-t="-" aria-label="Shorter, by half a second">−</button><label class="tval"><input id="tval" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="Seconds"><span aria-hidden="true">s</span></label><button type="button" class="tstep" data-t="+" aria-label="Longer, by half a second">+</button></div>
<div class="tact"><button type="button" class="tauto" data-t="auto"></button><button type="button" class="tdone" data-t="done">done</button></div>
</div>`;
}

// Refresh the open editor from the current times (after any change, or a new pace).
function syncEditor() {
  const box = editAt >= 0 && $('list').children[editAt]?.querySelector('.tedit');
  if (!box) return;
  const i = editAt;
  $('tval').value = D[i].toFixed(1);
  const a = box.querySelector('.tauto');
  a.textContent = `auto ${tenth(autoTime(L[i], S.pace)).toFixed(1)}s`;
  a.setAttribute('aria-pressed', String(L[i].hold == null));
  a.title = L[i].hold == null ? 'Timed from the words and your pace' : 'Go back to the time from the words and your pace';
  box.querySelector('[data-t="-"]').disabled = D[i] <= T_MIN;
  box.querySelector('[data-t="+"]').disabled = D[i] >= T_MAX;
}

// Start times and lengths changed but the lines didn't: update the rows in place so focus stays put.
function retimeList() {
  const rows = $('list').children;
  L.forEach((l, i) => {
    const li = rows[i];
    if (!li) return;
    li.querySelector('.t').textContent = fmt(ST[i]);
    const d = li.querySelector('.dur');
    d.textContent = D[i].toFixed(1) + 's';
    d.setAttribute('aria-label', durLabel(i));
    li.classList.toggle('set', l.hold != null);
  });
  $('total').textContent = fmt(total);
  syncEditor();
}

// Write a line's time into the script (seconds, or null for automatic) and retime everything after it.
function setTime(i, seconds) {
  if (rolling() || i < 0 || i >= L.length) return;
  if (seconds != null) seconds = Math.min(T_MAX, Math.max(T_MIN, tenth(seconds)));
  flushEdit();
  const sc = S.scripts[S.slot];
  const out = setHold(sc.text, i, seconds);
  if (out === null) {
    alert('That line can’t take its own time as it is. In the script editor, put it on a line of its own, then try again.');
    syncEditor();
    return;
  }
  if (out === sc.text) return syncEditor();
  sc.text = out;
  saveScripts();
  $('src').value = out;
  if (S.phase !== 'idle') {
    S.phase = 'idle';
    hideCount();
  }
  L = parse(out).lines; // same lines and voices as before; only the times moved
  ({ d: D, st: ST, total } = plan(L, S.pace));
  snap();
  retimeList();
  render();
}

function openTime(i) {
  editAt = editAt === i ? -1 : i;
  renderList();
  markRow();
  const li = $('list').children[i];
  if (editAt === i) li?.scrollIntoView({ block: 'nearest' });
  if (editAt === i && finePointer.matches) {
    $('tval').focus();
    $('tval').select();
  } else li?.querySelector('.dur')?.focus({ preventScroll: true });
}

function closeTime() {
  const i = editAt;
  if (i < 0) return;
  editAt = -1;
  renderList();
  markRow();
  $('list').children[i]?.querySelector('.dur')?.focus({ preventScroll: true });
}

function typedTime(input) {
  if (editAt < 0 || !input.isConnected) return;
  const v = input.value.trim().toLowerCase().replace(',', '.').replace(/\s*s(ec(ond)?s?)?$/, '');
  if (v === '' || v === 'auto') return setTime(editAt, null);
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) setTime(editAt, n);
  else input.value = D[editAt].toFixed(1);
}

function timeAction(t) {
  const i = editAt;
  if (i < 0) return;
  if (t === 'done') return closeTime();
  if (t === 'auto') return setTime(i, null);
  const steps = D[i] / T_STEP;
  setTime(i, t === '+' ? (Math.floor(steps + 1e-6) + 1) * T_STEP : (Math.ceil(steps - 1e-6) - 1) * T_STEP);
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
let editAt = -1; // the row whose time is open for editing
const durLabel = (i) => `${D[i].toFixed(1)} seconds${L[i].hold != null ? ', set by you' : ''}. Change`;

function renderList() {
  const solo = speakers.length < 2;
  if (empty || editAt >= L.length) editAt = -1;
  $('list').innerHTML = empty ? '' : L.map((l, i) => {
    const c = l.kind === 'dir' ? 'direction' : nameOf(l.who);
    const cls = `row ${l.kind}${solo ? ' solo' : ''}${offList(l) ? ' off' : ''}${l.hold != null ? ' set' : ''}${i === editAt ? ' editing' : ''}`;
    return `<li class="${cls}" style="--rc:${color(l)}"><button type="button" class="jump" data-i="${i}"><span class="t">${fmt(ST[i])}</span><span class="c">${esc(c)}</span><span class="x">${esc(plain(l.text))}</span></button><button type="button" class="dur" data-e="${i}" aria-expanded="${i === editAt}" aria-label="${durLabel(i)}" title="Change how long this line stays up">${D[i].toFixed(1)}s</button>${i === editAt ? timeEditor() : ''}</li>`;
  }).join('');
  $('total').textContent = empty ? '' : fmt(total);
  rowOn = null;
  syncEditor();
}

function markRow() {
  const r = $('list').children[S.idx] ?? null;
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
  go.innerHTML = {
    idle: '▶ roll',
    count: '■ stop',
    play: '❚❚ pause',
    paused: '▶ resume',
    done: run || last ? '▶ again' : '▶ next<span class="wd"> line</span>',
  }[S.phase];
  go.disabled = !rolling() && !canRoll();
  $('hint').textContent = empty
    ? ''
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
  $('reset').disabled = $('fsReset').disabled = empty || atStart();
  $('back').disabled = busy || nb(S.idx, -1) < 0;
  $('fwd').disabled = busy || nb(S.idx, 1) < 0;
  $('pace').disabled = busy;
  $('src').readOnly = busy;
  $('clear').disabled = busy;
  for (const b of document.querySelectorAll('.load')) b.disabled = busy;
  for (const b of document.querySelectorAll('#mode button, #who button, #list button, #list input')) b.disabled = busy;
  if (!busy) syncEditor(); // its − and + have their own limits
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
  if (editAt >= 0) {
    editAt = -1;
    renderList();
  }
  S.phase = 'count';
  S.cEnd = performance.now() + 3000;
  showCount(3);
  setPanel(false);
  render();
  kick();
}

// Back to how the script looked before the first roll: stopped, on the first line, clock at zero.
// Works mid-take too, so a fluffed take can start over in one tap.
const first = () => Math.max(0, nb(-1, 1));
const atStart = () => S.phase === 'idle' && S.idx === first();
function reset() {
  S.idx = 0;
  S.phase = 'idle';
  clearTimeout(clapT);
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
  S.scripts[S.slot].name = $('name').value.trim() || defaultName(S.slot);
  $('startH').textContent = `${S.scripts[S.slot].name} is empty`;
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

// ---------------------------------------------------------------- getting a script in

// Put text into the current slot, from a file, the clipboard or a drop.
function loadText(text, name) {
  if (rolling()) return;
  const sc = S.scripts[S.slot];
  const what = name ? `“${name}”` : 'what you pasted';
  if (sc.text.trim() && !confirm(`Replace “${sc.name}” with ${what}?`)) return;
  if (name && sc.name === defaultName(S.slot)) sc.name = name.slice(0, 40);
  clearTimeout(editT);
  editT = 0;
  sc.text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  saveScripts();
  loadEditor();
  S.idx = 0;
  S.phase = 'idle';
  hideCount();
  build();
  setPanel(false);
}

const TEXT_FILE = /\.(txt|text|md|markdown|fountain)$/i;
async function loadFile(file) {
  if (!file) return;
  const ext = (file.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
  const looksText = TEXT_FILE.test(file.name) || (!ext && /^text\//.test(file.type)) || file.type === 'text/plain';
  if (!looksText) {
    alert(`ZitiTele reads plain text files (.txt). To use a ${ext ? '.' + ext : 'this'} file, save it as plain text, or open it, copy the script and paste it in.`);
    return;
  }
  if (file.size > 2_000_000) return alert('That file is too big to be a script.');
  const text = await file.text();
  if (text.includes('\u0000')) return alert('That file isn’t plain text. Save it as .txt, or copy the script and paste it in.');
  loadText(text, file.name.replace(/\.[^.]+$/, ''));
}

async function pasteIn() {
  try {
    const t = await navigator.clipboard.readText();
    if (t.trim()) return loadText(t);
  } catch {}
  typeIn(); // no clipboard access: open the box so they can paste with the keyboard or a long-press
}

function typeIn() {
  if (rolling()) return;
  setPanel(true);
  $('edit').open = true;
  requestAnimationFrame(() => {
    $('src').focus();
    $('edit').scrollIntoView({ block: 'nearest' });
  });
}

const pickFile = () => !rolling() && $('file').click();
$('file').addEventListener('change', (e) => {
  loadFile(e.target.files[0]);
  e.target.value = '';
});
for (const id of ['sFile', 'eFile']) $(id).addEventListener('click', pickFile);
for (const id of ['sPaste', 'ePaste']) $(id).addEventListener('click', pasteIn);
$('sType').addEventListener('click', typeIn);

// Drop a text file anywhere on the window.
let drags = 0;
const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
const endDrag = () => {
  drags = 0;
  document.body.classList.remove('drop');
};
addEventListener('dragenter', (e) => {
  if (!hasFile(e) || rolling()) return;
  e.preventDefault();
  drags++;
  document.body.classList.add('drop');
});
addEventListener('dragover', (e) => hasFile(e) && e.preventDefault());
addEventListener('dragleave', (e) => hasFile(e) && --drags <= 0 && endDrag());
addEventListener('drop', (e) => {
  if (!hasFile(e)) return;
  e.preventDefault();
  endDrag();
  if (!rolling()) loadFile(e.dataTransfer.files[0]);
});

// ---------------------------------------------------------------- wiring

$('go').addEventListener('click', toggle);
$('reset').addEventListener('click', reset);
$('fsReset').addEventListener('click', (e) => {
  e.stopPropagation(); // a tap here resets; it shouldn't also roll or pause
  reset();
});
$('back').addEventListener('click', () => step(-1));
$('fwd').addEventListener('click', () => step(1));
$('full').addEventListener('click', toggleFull);
$('open').addEventListener('click', () => setPanel(true));
$('shut').addEventListener('click', () => setPanel(false));
$('scrim').addEventListener('click', () => setPanel(false));
$('mirror').addEventListener('click', () => setMirror(!S.mirror));
// In fullscreen, tap anywhere to roll or pause (the corner button resets instead).
stage.addEventListener('click', (e) => fullEl() && !e.target.closest('button') && toggle());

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
  if (rolling()) return;
  const j = e.target.closest('.jump');
  if (j) {
    if (editAt >= 0) {
      editAt = -1;
      renderList();
    }
    go(+j.dataset.i);
    markRow();
    setPanel(false);
    return;
  }
  const d = e.target.closest('.dur');
  if (d) return openTime(+d.dataset.e);
  const t = e.target.closest('[data-t]');
  if (t) timeAction(t.dataset.t);
});
$('list').addEventListener('change', (e) => e.target.id === 'tval' && typedTime(e.target));
$('list').addEventListener('keydown', (e) => {
  if (e.target.id !== 'tval') return;
  if (e.key === 'Enter') {
    e.preventDefault();
    typedTime(e.target);
    closeTime();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.target.value = D[editAt].toFixed(1);
    closeTime();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    setTime(editAt, D[editAt] + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 1 : 0.1));
    e.target.select();
  }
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
