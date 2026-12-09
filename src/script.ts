// ZitiTele script format → timed cue lines.
//
//   YOU: Dialogue starts with a name and a colon.
//   Lines without a name keep the last speaker.
//   [A direction on its own line] (2s)      ← optional hold time
//   Add [beat] or [beat 2s] inside a line for a pause; other [notes] aren't timed.
//   End any line with (4s) to hold it exactly that long.
//   @B                  every line from here goes to camera B (@- clears it)
//   @A YOU: Hey.        this line only, to camera A
//   @cast YOU=A NOODLE=B   each role's camera (can change mid-script)
//   # comment           ignored
//
// Camera for a line: inline @X  >  section @X  >  the role's @cast camera  >  none.

export type Kind = 'say' | 'dir';

export interface Line {
  kind: Kind;
  /** Role key (upper case) for 'say'; '' for directions. */
  role: string;
  /** As written, inline [notes] kept, for display. */
  text: string;
  /** Spoken words only. */
  plain: string;
  words: number;
  /** Seconds of written pauses ([beat]). */
  beats: number;
  /** Fixed duration written as (Ns). */
  hold: number | null;
  /** Camera key, '' = any camera. */
  cam: string;
  /** 0-based line in the source text. */
  src: number;
}

export interface Role {
  key: string;
  name: string;
  color: number;
  lines: number;
  words: number;
}

export interface Script {
  lines: Line[];
  roles: Role[];
  cams: string[];
  /** The first @cast line, which the Cast editor reads and writes. */
  cast: Record<string, string>;
}

export interface Timing {
  durs: number[];
  starts: number[];
  total: number;
}

export const DEFAULT_ROLE = 'YOU';
export const DIR_HOLD = 1.5;
export const BEAT = 0.9;
export const MIN_LINE = 1.1;
/** Breath around each line. */
export const LEAD = 0.45;

const RE_COMMENT = /^(#|\/\/)/;
const RE_CAST = /^@cast\b\s*(.*)$/i;
const RE_CAM_ONLY = /^@([a-z0-9]+|-)\s*$/i;
const RE_CAM_PREFIX = /^@([a-z0-9]+)\s+(.+)$/i;
const RE_DIR = /^\[([^\]]*)\]\s*(?:\((\d+(?:\.\d+)?)\s*s\))?$/i;
const RE_HOLD = /\s*\((\d+(?:\.\d+)?)\s*s\)\s*$/i;
const RE_ROLE = /^(\p{L}[\p{L}\p{N} .'’_-]{0,23}?)\s*:(?!\/\/)\s*(.*)$/u;
const RE_NOTE = /\[([^\]]*)\]/g;
const RE_BEAT = /^(?:beat|pause)(?:\s+(\d+(?:\.\d+)?)\s*s?)?$/i;
const RE_CAST_PAIR = /([^=,\s][^=,]*?)\s*=\s*([a-z0-9]+|-)/gi;

export const roleKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toUpperCase();

/** "NOODLE" → "Noodle"; mixed case is kept as written. */
export function roleName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  if (n !== n.toUpperCase()) return n;
  return n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * A "Name:" prefix counts as a speaker when the name is already known, written
 * in capitals (screenplay style), or a single word. That keeps sentences like
 * "Here's the thing: …" as dialogue.
 */
function isRoleName(name: string, known: Map<string, Role>, cast: Record<string, string>): boolean {
  const k = roleKey(name);
  if (known.has(k) || k in cast) return true;
  if (/\p{L}/u.test(name) && name === name.toUpperCase()) return true;
  return !/\s/.test(name.trim());
}

export function parseCast(rest: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of rest.matchAll(RE_CAST_PAIR)) out[roleKey(m[1])] = m[2] === '-' ? '' : m[2].toUpperCase();
  return out;
}

/** Spoken words and written pauses of one line. */
export function spoken(text: string): { plain: string; beats: number } {
  let beats = 0;
  const plain = text
    .replace(RE_NOTE, (_, inner: string) => {
      const b = RE_BEAT.exec(inner.trim());
      if (b) beats += b[1] ? +b[1] : BEAT;
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { plain, beats };
}

export const countWords = (plain: string): number => plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export function parse(src: string): Script {
  const lines: Line[] = [];
  const roles = new Map<string, Role>();
  const cams: string[] = [];
  const live: Record<string, string> = {};
  let cast: Record<string, string> | null = null;
  let section = '';
  let speaker = '';

  const addCam = (c: string) => {
    if (c && !cams.includes(c)) cams.push(c);
  };
  const ensureRole = (key: string, name: string) => {
    if (!roles.has(key)) roles.set(key, { key, name: roleName(name), color: roles.size, lines: 0, words: 0 });
  };

  const rows = src.split(/\r?\n/);
  for (let n = 0; n < rows.length; n++) {
    let s = rows[n].trim();
    if (!s || RE_COMMENT.test(s)) continue;
    let m: RegExpExecArray | null;

    if ((m = RE_CAST.exec(s))) {
      const pairs = parseCast(m[1]);
      Object.assign(live, pairs);
      if (!cast) cast = { ...pairs };
      Object.values(pairs).forEach(addCam);
      continue;
    }
    if ((m = RE_CAM_ONLY.exec(s))) {
      section = m[1] === '-' ? '' : m[1].toUpperCase();
      addCam(section);
      continue;
    }
    let cam = '';
    if ((m = RE_CAM_PREFIX.exec(s))) {
      cam = m[1].toUpperCase();
      addCam(cam);
      s = m[2].trim();
    }
    if ((m = RE_DIR.exec(s))) {
      lines.push({
        kind: 'dir', role: '', text: m[1].trim(), plain: '', words: 0, beats: 0,
        hold: m[2] != null ? +m[2] : null, cam: cam || section, src: n,
      });
      continue;
    }
    let role = speaker;
    if ((m = RE_ROLE.exec(s)) && isRoleName(m[1], roles, live)) {
      role = roleKey(m[1]);
      ensureRole(role, m[1]);
      speaker = role;
      s = m[2].trim();
      if (!s) continue; // screenplay style: name on its own line, words below
    }
    if (!role) {
      role = speaker = DEFAULT_ROLE;
      ensureRole(role, 'You');
    }
    let hold: number | null = null;
    const h = RE_HOLD.exec(s);
    if (h) {
      hold = +h[1];
      s = s.slice(0, h.index).trim();
    }
    if (!s) continue;
    const { plain, beats } = spoken(s);
    const words = countWords(plain);
    const r = roles.get(role)!;
    r.lines++;
    r.words += words;
    lines.push({ kind: 'say', role, text: s, plain, words, beats, hold, cam: cam || section || live[role] || '', src: n });
  }
  return { lines, roles: [...roles.values()], cams, cast: cast ?? {} };
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Planned seconds for a line, rounded to 0.1 s so the timing sheet always adds up. */
export function lineDur(l: Line, pace: number): number {
  if (l.hold !== null) return r1(l.hold);
  if (l.kind === 'dir') return DIR_HOLD;
  return r1(Math.max(MIN_LINE, l.words / pace + LEAD + l.beats));
}

export function timing(lines: Line[], pace: number): Timing {
  const durs: number[] = [];
  const starts: number[] = [];
  let t = 0;
  for (const l of lines) {
    const d = lineDur(l, pace);
    starts.push(r1(t));
    durs.push(d);
    t += d;
  }
  return { durs, starts, total: r1(t) };
}

/**
 * Write a role → camera map back into the script as its first @cast line
 * (inserted after any leading comments when there isn't one yet).
 */
export function setCast(src: string, cast: Record<string, string>): string {
  const pairs = Object.entries(cast).filter(([, c]) => c);
  const line = pairs.length ? '@cast ' + pairs.map(([r, c]) => `${r}=${c}`).join(' ') : '';
  const rows = src.split(/\r?\n/);
  const at = rows.findIndex((r) => RE_CAST.test(r.trim()));
  if (at >= 0) {
    if (line) rows[at] = line;
    else rows.splice(at, 1);
    return rows.join('\n');
  }
  if (!line) return src;
  let i = 0;
  while (i < rows.length && (RE_COMMENT.test(rows[i].trim()) || !rows[i].trim())) i++;
  // Keep blank lines after the header comments where they were.
  while (i > 0 && !rows[i - 1].trim()) i--;
  rows.splice(i, 0, line);
  return rows.join('\n');
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Display HTML for a line: [beat] becomes a pause chip, other [notes] go quiet. */
export function pretty(text: string): string {
  return esc(text).replace(/\[([^\]]*)\]/g, (_, inner: string) =>
    RE_BEAT.test(inner.trim()) ? '<span class="beat">beat</span>' : `<span class="note">${inner}</span>`,
  );
}
