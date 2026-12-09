// Time formats and exports: timing sheet text, CSV for spreadsheets, SRT for
// editors (Premiere, Resolve, Final Cut, CapCut, ZitiCap all import it).

/** 83.42 → "1:23.4" */
export function clock(x: number): string {
  x = Math.max(0, x);
  let m = Math.floor(x / 60);
  let s = Math.round((x - m * 60) * 10) / 10;
  if (s >= 60) {
    m++;
    s -= 60;
  }
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

/** 83.42 → "00:01:23,420" */
export function srtTime(x: number): string {
  const ms = Math.max(0, Math.round(x * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(ms % 1000, 3)}`;
}

export interface Cue {
  start: number;
  end: number;
  text: string;
}

export function toSRT(cues: Cue[]): string {
  return cues
    .filter((c) => c.text.trim())
    .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(Math.max(c.end, c.start + 0.1))}\n${c.text.trim()}\n`)
    .join('\n');
}

const cell = (v: string | number): string => {
  const s = typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : v;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export const toCSV = (rows: (string | number)[][]): string => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

/** Save text as a file, without a server. */
export function download(name: string, text: string, type = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file name from a title: "Corner Piece!" → "corner-piece". */
export const slug = (s: string): string =>
  s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'script';
