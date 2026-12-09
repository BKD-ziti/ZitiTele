// ZitiTele controller: the script library, the run controls, and the
// conductor for every prompter window.

import './css/base.css';
import './css/stage.css';
import './css/app.css';
import { parse, timing, setCast, esc, type Script, type Timing, type Role } from './script.ts';
import { Engine, eligible, isGap, type Advance, type Take, type TakeMode } from './engine.ts';
import { Stage } from './stage.ts';
import { now } from './clock.ts';
import { channel, type Msg } from './channel.ts';
import { actionFor, KEY_HELP, type Action } from './keys.ts';
import { keepAwake } from './awake.ts';
import { Ticker } from './ticker.ts';
import { Slate, type Sound } from './slate.ts';
import { Voice, voiceSupported } from './voice.ts';
import { follow, lineDone, tokens } from './match.ts';
import { clock, toCSV, toSRT, download, slug, type Cue } from './format.ts';
import { roleColor, sideOf, type Look, type Side } from './look.ts';
import * as store from './store.ts';
import { SAMPLES } from './samples.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const app = $('app');

// ---------------------------------------------------------------- state

const prefs = store.loadPrefs();
let lib = store.loadLibrary();
if (!lib.length) {
  lib = SAMPLES.map((s, i) => ({ id: store.uid() + i, title: s.title, text: s.text, pace: s.pace, readers: null, updated: Date.now() - i }));
  store.saveLibrary(lib);
}
let entry = lib.find((e) => e.id === store.loadCurrent()) ?? lib[0];
let script: Script = parse('');
let tm: Timing = timing([], 2.5);
let takes: store.SavedTake[] = [];

const engine = new Engine(now);
engine.take = prefs.take;
engine.advance = prefs.advance === 'voice' && !voiceSupported ? 'timed' : prefs.advance;
engine.countdown = prefs.countdown;

const stage = new Stage($('stageWrap'), { hints: true });
const slate = new Slate();
const voice = new Voice();
const ticker = new Ticker(() => pump());
const send = channel(onMsg);

const role = (key: string): Role | undefined => script.roles.find((r) => r.key === key);

// ---------------------------------------------------------------- script → everything

/** Re-read the current script's text and update every view. */
function compile(): void {
  if (engine.live) engine.stop(); // log the open take against the script it was read from
  script = parse(entry.text);
  tm = timing(script.lines, entry.pace);
  const keys = new Set(script.roles.map((r) => r.key));
  const readers = entry.readers?.filter((k) => keys.has(k)) ?? null;
  engine.readers = readers && readers.length && readers.length < keys.size ? new Set(readers) : null;
  stage.setScript(script, tm);
  engine.load(script.lines, tm.durs);
  send({ t: 'script', script, timing: tm, title: entry.title });
  renderSheet();
  renderReaders();
  renderCast();
  renderScreens();
  renderInfo();
}

/** Pace changed: same lines, new timing. */
function retime(): void {
  tm = timing(script.lines, entry.pace);
  stage.setTiming(tm);
  engine.load(script.lines, tm.durs);
  send({ t: 'script', script, timing: tm, title: entry.title });
  renderSheet();
  renderInfo();
}

function saveEntry(): void {
  entry.updated = Date.now();
  store.saveLibrary(lib);
}

function switchTo(id: string): void {
  if (engine.live) engine.stop();
  entry = lib.find((e) => e.id === id) ?? lib[0];
  store.saveCurrent(entry.id);
  takes = store.loadTakes(entry.id);
  engine.idx = 0;
  ($('src') as HTMLTextAreaElement).value = entry.text;
  ($('title') as HTMLInputElement).value = entry.title;
  ($('pace') as HTMLInputElement).value = String(entry.pace);
  $('paceOut').textContent = paceLabel();
  renderLibrary();
  compile();
  renderTakes();
}

const paceLabel = () => `${entry.pace.toFixed(1)} w/s · ${Math.round(entry.pace * 60)} wpm`;

// ---------------------------------------------------------------- engine → screens

let carry = false; // the last voice line finished on words that already belong to the next one
let lastPhase = engine.phase;

engine.onChange = (why) => {
  const snap = engine.snap();
  stage.setState(snap);
  send({ t: 'state', snap });
  if (why === 'prog') return;
  if (why === 'line' || why === 'clap') {
    if (!carry) voice.mark();
    carry = false;
  }
  if (engine.phase === 'count' && lastPhase !== 'count') slate.schedule(engine.countEnd, engine.countdown, prefs.sound, engine.clap);
  if (lastPhase === 'count' && engine.phase !== 'play') slate.cancel();
  lastPhase = engine.phase;
  if (engine.advance === 'voice' && engine.live) voice.start(prefs.lang);
  else voice.stop();
  keepAwake(engine.live);
  syncControls();
  animate();
};

engine.onTake = (t: Take) => {
  const rows = t.lines.map((x) => {
    const l = script.lines[x.i];
    return { i: x.i, start: x.start, end: x.end, kind: l.kind, role: l.kind === 'say' ? role(l.role)?.name ?? '' : '', cam: l.cam, text: l.kind === 'dir' ? l.text : l.plain };
  });
  const n = (takes.at(-1)?.n ?? 0) + 1;
  takes.push({ n, at: t.at, take: t.take, advance: t.advance, pace: entry.pace, rows });
  store.saveTakes(entry.id, takes);
  renderTakes();
  if (t.take === 'full') toast(`Take ${n} logged · ${rows.length} line${rows.length === 1 ? '' : 's'}`);
};

// Voice follow: match what was heard since the line began against the line.
let words: string[] = [];
let wordsFor = -1;
function listen(): void {
  if (engine.phase !== 'play' || engine.timed()) return;
  for (let guard = 0; guard < 8; guard++) {
    if (wordsFor !== engine.idx || words.length === 0) {
      words = tokens(engine.lines[engine.idx].plain);
      wordsFor = engine.idx;
    }
    const { matched, used } = follow(words, voice.heard());
    engine.setProg(words.length ? matched / words.length : 0);
    if (!lineDone(matched, words.length, now() - voice.lastHeard)) return;
    voice.consume(used);
    carry = true;
    engine.voiceDone();
    carry = false;
    if (engine.phase !== 'play' || engine.timed()) return;
  }
}
voice.onWords = listen;
voice.onError = (why) => {
  toast(why);
  setAdvance('timed');
};

let raf = 0;
function pump(): void {
  engine.tick();
  if (engine.advance === 'voice') listen();
  drawClock();
}
function loop(): void {
  // `raf` stays set while this frame runs, so engine events fired from pump()
  // can't start a second loop.
  pump();
  raf = stage.frame(now()) || engine.rolling ? requestAnimationFrame(loop) : 0;
}
function animate(): void {
  if (!raf) raf = requestAnimationFrame(loop);
  if (engine.rolling) ticker.start();
  else ticker.stop();
}

// ---------------------------------------------------------------- header

let clockTxt = '';
function drawClock(): void {
  const t = now();
  const { phase, take } = engine;
  let s: string;
  if (!script.lines.length) s = '0:00.0';
  else if (phase === 'count') s = `−${Math.max(1, Math.ceil((engine.countEnd - t) / 1000))} · ${clock(take === 'full' && engine.clap ? tm.starts[engine.idx] : 0)}`;
  else if (take === 'line') {
    const d = tm.durs[engine.idx];
    const into = phase === 'play' ? (t - engine.lineAt) / 1000 : phase === 'done' ? d : engine.into;
    s = `line ${clock(into)} / ${clock(d)}`;
  } else {
    const el = phase === 'play' ? (t - engine.takeAt) / 1000 : phase === 'paused' ? (engine.lineAt - engine.takeAt) / 1000 + engine.into : phase === 'done' ? tm.total : tm.starts[engine.idx];
    s = `${clock(el)} / ${clock(tm.total)}`;
  }
  if (s !== clockTxt) $('clock').textContent = clockTxt = s;
}

function syncControls(): void {
  const { phase, take } = engine;
  const go = $('go');
  const label: Record<typeof phase, string> = {
    idle: take === 'full' ? '▶ Roll' : '▶ Record line',
    count: '■ Cancel',
    play: '❚❚ Pause',
    paused: '▶ Resume',
    done: take === 'full' ? '↺ Again' : '▶ Next line',
  };
  go.textContent = label[phase];
  go.classList.toggle('live', engine.rolling);
  const busy = engine.rolling;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#take button, #advance button')) b.disabled = busy || (b.dataset.v === 'voice' && !voiceSupported);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#readers button')) b.disabled = busy;
  ($('pace') as HTMLInputElement).disabled = busy;
  ($('src') as HTMLTextAreaElement).readOnly = busy;
  ($('scriptSel') as HTMLSelectElement).disabled = busy;
  markSheet();
  drawClock();
}

function act(a: Action): void {
  switch (a) {
    case 'toggle':
      slate.unlock();
      return engine.toggle();
    case 'next':
      return engine.next();
    case 'prev':
      return engine.prev();
    case 'stop':
      return engine.stop();
    case 'reset':
      return engine.reset();
    case 'mirror':
      return setLook({ mirror: !prefs.look.mirror });
    case 'full':
      return toggleFull();
    case 'clean':
      return setClean(!prefs.clean);
    case 'bigger':
      return setLook({ size: Math.min(160, prefs.look.size + 4) });
    case 'smaller':
      return setLook({ size: Math.max(24, prefs.look.size - 4) });
    case 'faster':
    case 'slower':
      if (engine.rolling) return;
      entry.pace = Math.round(Math.min(4, Math.max(1.5, entry.pace + (a === 'faster' ? 0.1 : -0.1))) * 10) / 10;
      ($('pace') as HTMLInputElement).value = String(entry.pace);
      $('paceOut').textContent = paceLabel();
      saveEntry();
      retime();
      return toast(`Pace ${paceLabel()}`);
    case 'view':
      return setLook({ view: prefs.look.view === 'cue' ? 'scroll' : 'cue' });
    case 'help':
      return ($('keys') as HTMLDialogElement).showModal();
  }
}

$('go').addEventListener('click', () => act('toggle'));
$('prev').addEventListener('click', () => act('prev'));
$('next').addEventListener('click', () => act('next'));
$('clean').addEventListener('click', () => act('clean'));
$('exitClean').addEventListener('click', () => setClean(false));
$('full').addEventListener('click', () => act('full'));
$('help').addEventListener('click', () => act('help'));
$('keyList').innerHTML = KEY_HELP.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');

document.addEventListener('keydown', (e) => {
  const a = actionFor(e);
  if (!a) return;
  if ((e.target as HTMLElement).closest?.('dialog') && a !== 'help') return;
  e.preventDefault();
  if ((e.target as HTMLElement).tagName === 'BUTTON') (e.target as HTMLElement).blur();
  act(a);
});
// Browsers start audio only after a gesture: unlock the slate on the first one.
for (const ev of ['pointerdown', 'keydown'] as const) document.addEventListener(ev, () => slate.unlock(), { once: true, capture: true });

function toggleFull(): void {
  const wrap = $('stageWrap');
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else if (wrap.requestFullscreen) void wrap.requestFullscreen().catch(() => setClean(true));
  else setClean(!prefs.clean); // iPhone: no element fullscreen, so hide the controls instead
}

let movedTimer = 0;
function setClean(on: boolean): void {
  prefs.clean = on;
  store.savePrefs(prefs);
  app.classList.toggle('clean', on);
  $('clean').setAttribute('aria-pressed', String(on));
}
app.addEventListener('pointermove', () => {
  if (!prefs.clean) return;
  app.classList.add('moved');
  clearTimeout(movedTimer);
  movedTimer = window.setTimeout(() => app.classList.remove('moved'), 1800);
});

// ---------------------------------------------------------------- library

function renderLibrary(): void {
  const sel = $('scriptSel') as HTMLSelectElement;
  sel.innerHTML = [...lib]
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((e) => `<option value="${e.id}"${e.id === entry.id ? ' selected' : ''}>${esc(e.title || 'Untitled')}</option>`)
    .join('');
}

$('scriptSel').addEventListener('change', (e) => switchTo((e.target as HTMLSelectElement).value));

function addEntry(title: string, text: string, pace = entry?.pace ?? 2.5): void {
  const e: store.Entry = { id: store.uid(), title, text, pace, readers: null, updated: Date.now() };
  lib.push(e);
  store.saveLibrary(lib);
  switchTo(e.id);
}

$('newScript').addEventListener('click', () => {
  addEntry('Untitled script', '');
  setTab('script');
  $('src').focus();
});
$('dupScript').addEventListener('click', () => addEntry(entry.title + ' (copy)', entry.text));
$('exportScript').addEventListener('click', () => download(slug(entry.title) + '.txt', entry.text));
$('delScript').addEventListener('click', () => {
  if (!confirm(`Delete “${entry.title}” and its takes? This can’t be undone.`)) return;
  if (engine.live) engine.stop();
  store.dropTakes(entry.id);
  lib = lib.filter((e) => e.id !== entry.id);
  store.saveLibrary(lib);
  if (!lib.length) addEntry('Untitled script', '');
  else switchTo(lib[0].id);
});

async function importFiles(files: Iterable<File>): Promise<void> {
  let n = 0;
  for (const f of files) {
    if (f.size > 2_000_000 || !(/^text\//.test(f.type) || /\.(txt|md|text|fountain)$/i.test(f.name))) continue;
    addEntry(f.name.replace(/\.[^.]+$/, '') || 'Imported', (await f.text()).replace(/\r\n?/g, '\n'));
    n++;
  }
  toast(n ? `Imported ${n} script${n === 1 ? '' : 's'}` : 'Only plain-text scripts (.txt, .md) can be imported');
}
$('importScript').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.files) void importFiles(input.files).then(() => (input.value = ''));
});
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  dragDepth++;
  app.classList.add('drop');
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) app.classList.remove('drop');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  app.classList.remove('drop');
  if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files);
});

$('title').addEventListener('input', (e) => {
  entry.title = (e.target as HTMLInputElement).value;
  saveEntry();
  renderLibrary();
  send({ t: 'script', script, timing: tm, title: entry.title });
});

let typing = 0;
$('src').addEventListener('input', (e) => {
  entry.text = (e.target as HTMLTextAreaElement).value;
  clearTimeout(typing);
  typing = window.setTimeout(() => {
    saveEntry();
    compile();
  }, 220);
});

function renderInfo(): void {
  const say = script.lines.filter((l) => l.kind === 'say').length;
  const parts = [`${say} line${say === 1 ? '' : 's'}`];
  if (script.roles.length > 1) parts.push(script.roles.map((r) => r.name).join(', '));
  if (script.cams.length) parts.push(`camera${script.cams.length > 1 ? 's' : ''} ${script.cams.join(', ')}`);
  parts.push(`about ${clock(tm.total)} at ${entry.pace.toFixed(1)} words a second`);
  $('parseInfo').textContent = script.lines.length ? parts.join(' · ') : 'Start typing, or import a .txt file. The syntax guide is below.';
}

// Cast: each role's camera, written back into the script's @cast line.
function renderCast(): void {
  const box = $('cast');
  const roles = script.roles;
  $('castBox').hidden = !roles.length;
  const cams = [...new Set([...script.cams, 'A', 'B'])];
  box.innerHTML = roles
    .map((r) => {
      const cur = script.cast[r.key] ?? '';
      const opts = ['', ...cams].map((c) => `<option value="${c}"${c === cur ? ' selected' : ''}>${c ? 'Camera ' + c : 'Any camera'}</option>`).join('');
      return `<label style="--rc:${roleColor(r.color)}"><span><i></i>${esc(r.name)}</span><select data-role="${esc(r.key)}">${opts}</select></label>`;
    })
    .join('');
}
$('cast').addEventListener('change', (e) => {
  const sel = e.target as HTMLSelectElement;
  if (!sel.dataset.role) return;
  const cast = { ...script.cast, [sel.dataset.role]: sel.value };
  entry.text = setCast(entry.text, cast);
  ($('src') as HTMLTextAreaElement).value = entry.text;
  saveEntry();
  compile();
});

// ---------------------------------------------------------------- run panel

function seg(id: string, value: string, onPick: (v: string) => void): void {
  const box = $(id);
  for (const b of box.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.v === value));
  box.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || b.disabled) return;
    for (const x of box.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
    onPick(b.dataset.v!);
  };
}

const TAKE_HELP: Record<TakeMode, string> = {
  full: 'Roll the script top to bottom with one clap. Lines you aren’t reading hold their time so the other part fits later.',
  line: 'Record one of your lines at a time, each with its own countdown and clap. Good for retakes and tricky lines.',
};
const ADV_HELP: Record<Advance, string> = {
  timed: 'Lines change on the clock, so every take matches the timing sheet. Pace sets the speed; (4s) holds a line.',
  voice: 'Your lines change when you finish saying them. Directions and other roles keep their timing. Uses this browser’s speech service.',
  manual: 'Lines change when you press → , PageDown, a presentation clicker or a foot pedal. The bar still shows the planned time.',
};

function setTake(v: TakeMode): void {
  prefs.take = v;
  store.savePrefs(prefs);
  engine.configure({ take: v });
  $('takeHelp').textContent = TAKE_HELP[v];
  renderSheetMarks();
}
function setAdvance(v: Advance): void {
  prefs.advance = v;
  store.savePrefs(prefs);
  engine.configure({ advance: v });
  seg('advance', v, (x) => setAdvance(x as Advance));
  $('advHelp').textContent = ADV_HELP[v];
  $('langRow').hidden = v !== 'voice';
}

function renderReaders(): void {
  const box = $('readers');
  const roles = script.roles;
  box.closest('.grp')!.toggleAttribute('hidden', roles.length < 2);
  const all = !engine.readers;
  box.innerHTML =
    `<button class="chip" data-k="" aria-pressed="${all}">Everyone</button>` +
    roles
      .map((r) => `<button class="chip" data-k="${esc(r.key)}" style="--rc:${roleColor(r.color)}" aria-pressed="${!all && engine.readers!.has(r.key)}"><i></i>${esc(r.name)} <small>${r.lines}</small></button>`)
      .join('');
}
$('readers').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b || b.disabled) return;
  const keys = script.roles.map((r) => r.key);
  let set = engine.readers ? new Set(engine.readers) : new Set<string>();
  if (!b.dataset.k) set = new Set();
  else if (!engine.readers) set = new Set([b.dataset.k]);
  else if (set.has(b.dataset.k)) set.delete(b.dataset.k);
  else set.add(b.dataset.k);
  const readers = set.size && set.size < keys.length ? set : null;
  entry.readers = readers ? [...readers] : null;
  saveEntry();
  engine.configure({ readers });
  renderReaders();
  renderSheetMarks();
});

$('pace').addEventListener('input', (e) => {
  entry.pace = +(e.target as HTMLInputElement).value;
  $('paceOut').textContent = paceLabel();
  saveEntry();
  retime();
});
$('countdown').addEventListener('change', (e) => {
  prefs.countdown = +(e.target as HTMLSelectElement).value;
  store.savePrefs(prefs);
  engine.configure({ countdown: prefs.countdown });
});
$('sound').addEventListener('change', (e) => {
  prefs.sound = (e.target as HTMLSelectElement).value as Sound;
  store.savePrefs(prefs);
});
$('flash').addEventListener('change', (e) => setLook({ flash: (e.target as HTMLInputElement).checked }));
$('lang').addEventListener('change', (e) => {
  prefs.lang = (e.target as HTMLInputElement).value.trim() || navigator.language || 'en-US';
  store.savePrefs(prefs);
});

// Timing sheet.
let sheetRows: HTMLElement[] = [];
let sheetOn = -1;
function renderSheet(): void {
  const many = script.roles.length > 1;
  $('sheet').innerHTML =
    script.lines
      .map((l, i) => {
        const r = role(l.role);
        const who = l.kind === 'dir' ? 'dir' : many ? esc(r?.name ?? '') : '';
        return `<li><button class="row ${l.kind}" data-i="${i}" style="--rc:${roleColor(r?.color ?? 0)}"><span class="t">${clock(tm.starts[i])}</span><span class="c">${who}${l.cam ? `<b>${l.cam}</b>` : ''}</span><span class="x">${esc(l.kind === 'dir' ? l.text : l.plain || l.text)}</span><span class="d">${tm.durs[i].toFixed(1)}s</span></button></li>`;
      })
      .join('') || '<li class="empty-note">No lines yet. Write one in the Script tab.</li>';
  sheetRows = [...$('sheet').querySelectorAll<HTMLElement>('.row')];
  sheetOn = -1;
  $('total').textContent = clock(tm.total);
  renderSheetMarks();
}
function renderSheetMarks(): void {
  const p = engine.policy;
  sheetRows.forEach((b, i) => {
    const l = script.lines[i];
    b.classList.toggle('off', !eligible(l, p) || isGap(l, p));
  });
  markSheet();
}
function markSheet(): void {
  const i = engine.idx;
  if (i === sheetOn) return;
  sheetRows[sheetOn]?.classList.remove('on');
  const row = sheetRows[i];
  row?.classList.add('on');
  sheetOn = i;
  // Follow the take in the panel, without scrolling the page under the prompter.
  const pane = $('p-run');
  if (row && engine.rolling && !pane.hidden && pane.scrollHeight > pane.clientHeight + 1) {
    const rr = row.getBoundingClientRect();
    const pr = pane.getBoundingClientRect();
    if (rr.top < pr.top || rr.bottom > pr.bottom) pane.scrollTop += rr.top - pr.top - pr.height / 3;
  }
}
$('sheet').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.row');
  if (b) engine.jump(+b.dataset.i!);
});

function sheetCues(): Cue[] {
  const many = script.roles.length > 1;
  return script.lines.flatMap((l, i) => (l.kind === 'say' ? [{ start: tm.starts[i], end: tm.starts[i] + tm.durs[i], text: (many ? role(l.role)?.name + ': ' : '') + l.plain }] : []));
}
$('copySheet').addEventListener('click', () => {
  const head = `${entry.title}: timing sheet (from the clap, ${paceLabel()}, total ${clock(tm.total)})`;
  const body = script.lines.map((l, i) => [clock(tm.starts[i]), tm.durs[i].toFixed(1) + 's', l.cam ? 'CAM ' + l.cam : '', l.kind === 'dir' ? 'DIRECTION' : (role(l.role)?.name ?? '').toUpperCase(), l.kind === 'dir' ? `[${l.text}]` : l.plain].filter(Boolean).join('\t'));
  navigator.clipboard?.writeText([head, ...body].join('\n')).then(
    () => toast('Timing sheet copied'),
    () => toast('Copy was blocked; use CSV instead'),
  );
});
$('csvSheet').addEventListener('click', () => {
  const rows: (string | number)[][] = [['line', 'start', 'duration', 'end', 'kind', 'role', 'camera', 'text']];
  script.lines.forEach((l, i) => rows.push([i + 1, tm.starts[i], tm.durs[i], tm.starts[i] + tm.durs[i], l.kind === 'dir' ? 'direction' : 'line', l.kind === 'say' ? role(l.role)?.name ?? '' : '', l.cam, l.kind === 'dir' ? l.text : l.plain]));
  download(`${slug(entry.title)}-timing.csv`, toCSV(rows), 'text/csv');
});
$('srtSheet').addEventListener('click', () => download(`${slug(entry.title)}-timing.srt`, toSRT(sheetCues()), 'application/x-subrip'));

// ---------------------------------------------------------------- screens

function setLook(patch: Partial<Look>): void {
  prefs.look = { ...prefs.look, ...patch };
  store.savePrefs(prefs);
  stage.setLook(prefs.look);
  send({ t: 'look', look: prefs.look });
  syncLookInputs();
}

function syncLookInputs(): void {
  const L = prefs.look;
  seg('view', L.view, (v) => setLook({ view: v as Look['view'] }));
  seg('theme', L.theme, (v) => setLook({ theme: v as Look['theme'] }));
  for (const k of ['size', 'width', 'eye'] as const) ($(k) as HTMLInputElement).value = String(L[k]);
  $('sizeOut').textContent = L.size + ' px';
  $('widthOut').textContent = L.width + '%';
  $('eyeOut').textContent = L.eye + '% down';
  for (const k of ['mirror', 'flip', 'lean', 'dirs'] as const) ($(k) as HTMLInputElement).checked = L[k];
  ($('flash') as HTMLInputElement).checked = L.flash;
}
for (const k of ['size', 'width', 'eye'] as const) $(k).addEventListener('input', (e) => setLook({ [k]: +(e.target as HTMLInputElement).value }));
for (const k of ['mirror', 'flip', 'lean', 'dirs'] as const) $(k).addEventListener('change', (e) => setLook({ [k]: (e.target as HTMLInputElement).checked }));

const SIDES: [Side, string][] = [['left', 'Left'], ['right', 'Right'], ['top', 'Above'], ['none', 'No tally']];
function renderScreens(): void {
  const cams = script.cams;
  $('sides').innerHTML = cams
    .map((c) => {
      const cur = sideOf(prefs.look, c, cams);
      return `<label><span>Camera ${c}</span><select data-cam="${c}">${SIDES.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    })
    .join('');
  $('sidesHelp').textContent = cams.length
    ? 'Where each camera sits around this screen. Its tally bar glows on that edge, and the text leans toward it.'
    : 'No cameras in this script yet. Add @A / @B lines or set a camera per role in the Script tab.';
  $('openWins').innerHTML =
    `<button class="btn sm" data-cam="">Open prompter: every line</button>` + cams.map((c) => `<button class="btn sm" data-cam="${c}">Camera ${c} window</button>`).join('');
}
$('sides').addEventListener('change', (e) => {
  const s = e.target as HTMLSelectElement;
  setLook({ sides: { ...prefs.look.sides, [s.dataset.cam!]: s.value as Side } });
});
$('openWins').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  slate.unlock();
  const cam = b.dataset.cam ?? '';
  const w = window.open(`./display.html#cam=${encodeURIComponent(cam)}`, 'zititele-' + (cam || 'all'), 'popup=yes,width=1280,height=760');
  if (!w) toast('The browser blocked the window. Allow pop-ups for this site.');
});

// ---------------------------------------------------------------- takes

function takeCues(t: store.SavedTake): Cue[] {
  const many = new Set(t.rows.filter((r) => r.kind === 'say').map((r) => r.role)).size > 1;
  return t.rows.filter((r) => r.kind === 'say').map((r) => ({ start: r.start, end: r.end, text: (many ? r.role + ': ' : '') + r.text }));
}
const TAKE_HEAD = ['take', 'mode', 'advance', 'line', 'start', 'end', 'duration', 'kind', 'role', 'camera', 'text'];
const takeRows = (t: store.SavedTake) =>
  t.rows.map((r) => [t.n, t.take, t.advance, r.i + 1, r.start, r.end, r.end - r.start, r.kind === 'dir' ? 'direction' : 'line', r.role, r.cam, r.text]);

function renderTakes(): void {
  $('takeCount').textContent = takes.length ? String(takes.length) : '';
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  $('takes').innerHTML = takes.length
    ? [...takes]
        .reverse()
        .map((t) => {
          const last = t.rows.at(-1)!;
          const lines = t.rows.filter((r) => r.kind === 'say');
          const what = t.take === 'line' ? `Line ${t.rows[0].i + 1}${lines[0]?.role ? ' · ' + esc(lines[0].role) : ''}` : `Full take · ${lines.length} lines`;
          return `<li class="take" data-n="${t.n}"><b>Take ${t.n}</b><div class="mini"><button class="btn sm" data-do="srt">SRT</button><button class="btn sm" data-do="csv">CSV</button><button class="btn sm danger" data-do="del" aria-label="Delete take ${t.n}">✕</button></div><span>${what} · ${clock(last.end)} · ${time.format(t.at)}</span></li>`;
        })
        .join('')
    : '<li class="empty-note">No takes yet. Roll one and it shows up here.</li>';
}
$('takes').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  const li = b?.closest<HTMLElement>('.take');
  if (!b || !li) return;
  const t = takes.find((x) => x.n === +li.dataset.n!);
  if (!t) return;
  const name = `${slug(entry.title)}-take-${t.n}`;
  if (b.dataset.do === 'srt') download(name + '.srt', toSRT(takeCues(t)), 'application/x-subrip');
  else if (b.dataset.do === 'csv') download(name + '.csv', toCSV([TAKE_HEAD, ...takeRows(t)]), 'text/csv');
  else {
    takes = takes.filter((x) => x !== t);
    store.saveTakes(entry.id, takes);
    renderTakes();
  }
});
$('takesCsv').addEventListener('click', () => {
  if (!takes.length) return toast('No takes yet');
  download(`${slug(entry.title)}-takes.csv`, toCSV([TAKE_HEAD, ...takes.flatMap(takeRows)]), 'text/csv');
});
$('takesClear').addEventListener('click', () => {
  if (!takes.length || !confirm(`Clear all ${takes.length} takes of “${entry.title}”?`)) return;
  takes = [];
  store.dropTakes(entry.id);
  renderTakes();
});

// ---------------------------------------------------------------- tabs, toast, windows

function setTab(tab: store.Tab): void {
  prefs.tab = tab;
  store.savePrefs(prefs);
  for (const b of document.querySelectorAll<HTMLElement>('.tabs button')) {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    $('p-' + b.dataset.tab).hidden = !on;
  }
}
document.querySelector('.tabs')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (b?.dataset.tab) setTab(b.dataset.tab as store.Tab);
});

let toastTimer = 0;
function toast(msg: string): void {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('on'), 2600);
}

function onMsg(m: Msg): void {
  if (m.t === 'hello') {
    send({ t: 'script', script, timing: tm, title: entry.title });
    send({ t: 'look', look: prefs.look });
    send({ t: 'state', snap: engine.snap() });
  } else if (m.t === 'act') act(m.a);
}

window.addEventListener('pagehide', () => send({ t: 'bye' }));
window.addEventListener('beforeunload', (e) => {
  if (engine.live) e.preventDefault();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') animate();
});

// ---------------------------------------------------------------- boot

stage.setLook(prefs.look);
syncLookInputs();
seg('take', engine.take, (v) => setTake(v as TakeMode));
$('takeHelp').textContent = TAKE_HELP[engine.take];
setAdvance(engine.advance);
if (!voiceSupported) $('advance').querySelector<HTMLButtonElement>('[data-v=voice]')!.title = 'Voice follow needs Chrome, Edge or Safari';
($('countdown') as HTMLSelectElement).value = String(prefs.countdown);
($('sound') as HTMLSelectElement).value = prefs.sound;
($('lang') as HTMLInputElement).value = prefs.lang;
setTab(prefs.tab);
setClean(prefs.clean);
switchTo(entry.id);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
