// The script format, and how long each line takes.
//
//   NOODLE: words        a spoken line (ME: and YOU: are both "you")
//   words                a spoken line by the last speaker (or you, if none yet)
//   [direction] (2s)     a direction on its own line, held 2 s (1.5 s with no time)
//   ... [beat] ...       a pause inside a line (0.9 s, or [beat 2s])
//   ... (4s)             a spoken line held exactly 4 s
//
// The timing sheet edits these times by rewriting the script (setHold), so a
// time you set stays with the script text.
//
// No imports and no DOM, so the app and the tests share it as-is.

export const DIR_HOLD = 1.5;
export const BEAT = 0.9;
export const MIN_LINE = 1.1;
export const BREATH = 0.45;
const LONG = 32; // spoken lines longer than this many words...
const CHUNK = 24; // ...become cues of about this many words, split at sentence ends

const DIR = /^\[(.+)\]\s*(?:\(\s*(\d+(?:\.\d+)?)\s*s\s*\))?$/i;
const HOLD = /\s*\(\s*(\d+(?:\.\d+)?)\s*s\s*\)\s*$/i;
const LABEL = /^([A-Za-z][\w'’.\- ]{0,23}?)\s*:\s*(.*)$/;
const BEATS = /\[\s*beat(?:\s+(\d+(?:\.\d+)?)\s*s?)?\s*\]/gi;
const YOU = new Set(['ME', 'YOU']);

const round = (x) => Math.round(x * 10) / 10;

export function countWords(text) {
  const bare = String(text).replace(/\[[^\]]*\]/g, ' ');
  return (bare.match(/\S+/g) || []).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

export function beatTime(text) {
  let t = 0;
  for (const m of String(text).matchAll(BEATS)) t += m[1] ? +m[1] : BEAT;
  return t;
}

// "NOODLE:", "BIG ZITI:", "Me:" are speakers. "Here's the thing:" is a sentence.
// A one-word name in mixed case ("Noodle:") counts once it's used twice, so a
// single "Tip:" or "Note:" stays part of the line.
function speakerKey(raw, counts) {
  const name = raw.trim();
  const key = name.toUpperCase();
  if (YOU.has(key)) return 'YOU';
  const words = name.split(/\s+/);
  if (words.length > 3) return null;
  if (name === key && /[A-Z]/.test(name)) return key;
  if (words.length === 1 && (counts.get(key) || 0) >= 2) return key;
  return null;
}

function split(text) {
  if (countWords(text) <= LONG) return [text];
  const out = [];
  let buf = '';
  let n = 0;
  for (const s of text.split(/(?<=[.!?…]["'”’)\]]*)\s+/)) {
    const w = countWords(s);
    if (buf && n + w > CHUNK) {
      out.push(buf);
      buf = '';
      n = 0;
    }
    buf = buf ? buf + ' ' + s : s;
    n += w;
  }
  if (buf) out.push(buf);
  return out;
}

// → { lines: [{ kind: 'dir'|'say', text, hold, who? }], speakers: [{ key, name }] }
export function parse(text) {
  // [trimmed line, its index in the text]: the index lets setHold write a time back.
  const rows = [];
  String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach((s, i) => (s = s.trim()) && rows.push([s, i]));

  const counts = new Map();
  for (const [r] of rows) {
    const m = !DIR.test(r) && r.match(LABEL);
    if (m) {
      const k = m[1].trim().toUpperCase();
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }

  const lines = [];
  const speakers = [];
  const seen = new Set();
  let who = null;
  const meet = (key, raw) => {
    if (!seen.has(key)) {
      seen.add(key);
      speakers.push({ key, name: key === 'YOU' ? 'you' : raw.trim().toLowerCase() });
    }
    return key;
  };

  for (const [r, src] of rows) {
    const d = r.match(DIR);
    if (d) {
      lines.push({ kind: 'dir', text: d[1].trim(), hold: d[2] ? +d[2] : null, src });
      continue;
    }
    let body = r;
    const m = r.match(LABEL);
    const key = m && speakerKey(m[1], counts);
    if (key) {
      who = meet(key, m[1]);
      body = m[2].trim();
      if (!body) continue; // a name on its own line: the lines below are theirs
    }
    if (!who) who = meet('YOU', 'you');
    let hold = null;
    const h = body.match(HOLD);
    if (h) {
      hold = +h[1];
      body = body.slice(0, h.index).trim();
    }
    if (!body) continue;
    const parts = hold === null ? split(body) : [body];
    // A long line shown as several cues also records its place and its speaker label.
    const pre = parts.length > 1 ? r.slice(0, r.length - body.length) : '';
    parts.forEach((part, k) =>
      lines.push(parts.length > 1 ? { kind: 'say', who, text: part, hold, src, part: k, of: parts.length, pre } : { kind: 'say', who, text: part, hold, src }),
    );
  }
  return { lines, speakers };
}

// Planned length and start of every line at `pace` words a second, rounded
// to 0.1 s so the timing sheet always adds up.
// How long a line stays up when no time is set: its words at your pace, plus a breath and any beats.
export function autoTime(l, pace) {
  return l.kind === 'dir' ? DIR_HOLD : Math.max(MIN_LINE, countWords(l.text) / pace + BREATH + beatTime(l.text));
}

export function plan(lines, pace) {
  const d = [];
  const st = [];
  let t = 0;
  for (const l of lines) {
    const x = l.hold ?? autoTime(l, pace);
    st.push(t);
    d.push(round(x));
    t = round(t + round(x));
  }
  return { d, st, total: t };
}

// Set how long cue i stays up (seconds), or put it back to automatic (null), by
// rewriting the script: "(3s)" at the end of its line. A long line the prompter
// splits into several cues is first broken into one line per cue. Returns the new
// text, or null when the change would alter any other cue; the caller keeps the old text.
export function setHold(text, i, seconds) {
  const src = String(text ?? '').replace(/\r\n?/g, '\n');
  const { lines } = parse(src);
  const l = lines[i];
  if (!l) return null;
  const want = seconds == null ? null : round(seconds);
  if (want !== null && !(want > 0)) return null;
  if (l.hold === want) return src;
  const rows = src.split('\n');
  const mark = want === null ? '' : ` (${want}s)`;
  if (!l.of) {
    rows[l.src] = rows[l.src].replace(HOLD, '').trimEnd() + mark;
  } else {
    const indent = rows[l.src].match(/^\s*/)[0];
    const parts = lines.filter((x) => x.src === l.src);
    rows.splice(l.src, 1, ...parts.map((p, k) => indent + (k === 0 ? l.pre : '') + p.text + (k === l.part ? mark : '')));
  }
  const out = rows.join('\n');
  const after = parse(out).lines;
  const same =
    after.length === lines.length &&
    after.every((a, k) => a.kind === lines[k].kind && a.text === lines[k].text && a.who === lines[k].who && a.hold === (k === i ? want : lines[k].hold));
  return same ? out : null;
}

export function fmt(x) {
  x = Math.max(0, x);
  const m = Math.floor(x / 60);
  return m + ':' + (x - m * 60).toFixed(1).padStart(4, '0');
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

// Line → HTML for the prompter: beats and other [notes] become quiet chips.
export function pretty(text) {
  return esc(text).replace(/\[([^\]]*)\]/g, (_, inner) => {
    const b = inner.trim().match(/^beat(?:\s+(\d+(?:\.\d+)?)\s*s?)?$/i);
    return b
      ? `<span class="beat">beat${b[1] ? ' ' + b[1] + 's' : ''}</span>`
      : `<span class="aside">${inner.trim()}</span>`;
  });
}

// Line → plain text for the timing sheet and the clipboard.
export const plain = (text) =>
  String(text).replace(BEATS, '').replace(/\s{2,}/g, ' ').trim();
