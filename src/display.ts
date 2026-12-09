// A prompter window: put one in front of each camera. It draws whatever the
// main window is running; a camera's window shows that camera's lines and
// counts you back to it while the other camera has the line.

import './css/base.css';
import './css/stage.css';
import './css/display.css';
import { Stage } from './stage.ts';
import { channel } from './channel.ts';
import { actionFor } from './keys.ts';
import { keepAwake } from './awake.ts';
import { now } from './clock.ts';
import { LOOK, type Look } from './look.ts';
import { loadLocal, saveLocal, type Local } from './store.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

const hashCam = new URLSearchParams(location.hash.slice(1)).get('cam')?.toUpperCase() ?? '';
const key = window.name || 'zititele-' + (hashCam || 'all');
const local: Local = loadLocal(key, { cam: hashCam, mirror: false, flip: false, scale: 1 });
if (hashCam && local.cam !== hashCam) local.cam = hashCam;

const stage = new Stage($('screen'), { cam: local.cam });
let look: Look = LOOK;
let cams: string[] = [];
let title = '';
let rolling = false;
let heard = false;

const send = channel((m) => {
  heard = true;
  $('wait').hidden = true;
  switch (m.t) {
    case 'script':
      stage.setScript(m.script, m.timing);
      cams = m.script.cams;
      title = m.title;
      renderMenu();
      break;
    case 'look':
      look = m.look;
      apply();
      break;
    case 'state':
      stage.setState(m.snap);
      rolling = m.snap.phase === 'count' || m.snap.phase === 'play';
      keepAwake(rolling || m.snap.phase === 'paused');
      animate();
      break;
    case 'bye':
      $('wait').hidden = false;
      keepAwake(false);
      break;
  }
});
send({ t: 'hello' });
setTimeout(() => {
  if (!heard) $('wait').hidden = false;
}, 1200);

/** The main window's look, with this screen's own mounting and size. */
function apply(): void {
  stage.setLook({ ...look, mirror: local.mirror, flip: local.flip, size: Math.round(look.size * local.scale) });
  $('scale').textContent = Math.round(local.scale * 100) + '%';
  ($('mirror') as HTMLInputElement).checked = local.mirror;
  ($('flip') as HTMLInputElement).checked = local.flip;
}

function save(): void {
  saveLocal(key, local);
  apply();
}

function renderMenu(): void {
  const sel = $('cam') as HTMLSelectElement;
  const opts = ['', ...new Set([...cams, ...(local.cam ? [local.cam] : [])])];
  sel.innerHTML = opts.map((c) => `<option value="${c}"${c === local.cam ? ' selected' : ''}>${c ? 'Camera ' + c : 'Every line'}</option>`).join('');
  $('who').textContent = title || 'ZitiTele';
  document.title = `${local.cam ? 'CAM ' + local.cam : 'Prompter'} · ${title || 'ZitiTele'}`;
}

let raf = 0;
function loop(): void {
  raf = stage.frame(now()) || rolling ? requestAnimationFrame(loop) : 0;
}
function animate(): void {
  if (!raf) raf = requestAnimationFrame(loop);
}

// Local menu.
const box = $('menuBox');
$('menuBtn').addEventListener('click', () => {
  box.hidden = !box.hidden;
  $('menuBtn').setAttribute('aria-expanded', String(!box.hidden));
  $('menu').classList.toggle('open', !box.hidden);
});
$('cam').addEventListener('change', (e) => {
  local.cam = (e.target as HTMLSelectElement).value;
  stage.setCam(local.cam);
  save();
  renderMenu();
});
$('mirror').addEventListener('change', (e) => {
  local.mirror = (e.target as HTMLInputElement).checked;
  save();
});
$('flip').addEventListener('change', (e) => {
  local.flip = (e.target as HTMLInputElement).checked;
  save();
});
const scaleBy = (d: number) => {
  local.scale = Math.round(Math.min(3, Math.max(0.4, local.scale + d)) * 10) / 10;
  save();
};
$('smaller').addEventListener('click', () => scaleBy(-0.1));
$('bigger').addEventListener('click', () => scaleBy(0.1));
const full = () => {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen?.().catch(() => {});
};
$('full').addEventListener('click', full);

// Keys: run actions go to the main window; mounting is local to this screen.
document.addEventListener('keydown', (e) => {
  const a = actionFor(e);
  if (!a) return;
  e.preventDefault();
  if ((e.target as HTMLElement).tagName === 'BUTTON') (e.target as HTMLElement).blur();
  if (a === 'mirror') {
    local.mirror = !local.mirror;
    save();
  } else if (a === 'full') full();
  else if (a === 'bigger') scaleBy(0.1);
  else if (a === 'smaller') scaleBy(-0.1);
  else if (a === 'toggle' || a === 'next' || a === 'prev' || a === 'stop' || a === 'reset') send({ t: 'act', a });
});

// The menu and cursor show while the mouse moves, then get out of the shot.
let idle = 0;
document.addEventListener('pointermove', () => {
  document.body.classList.add('moved');
  document.body.classList.remove('hide-cursor');
  clearTimeout(idle);
  idle = window.setTimeout(() => {
    document.body.classList.remove('moved');
    if (box.hidden) document.body.classList.add('hide-cursor');
  }, 2000);
});
document.addEventListener('visibilitychange', animate);

apply();
renderMenu();
