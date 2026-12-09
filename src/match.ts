// Voice follow: line up what the speech recognizer heard with the words of
// the current line. Recognizers drop, merge and mishear words, so this is a
// forgiving, in-order match with a short look-ahead, never a strict compare.

export const norm = (w: string): string =>
  w.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

export const tokens = (s: string): string[] => s.split(/\s+/).map(norm).filter(Boolean);

const NUM_WORDS = new Set(
  ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen ' +
    'seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million first second third')
    .split(' '),
);
const isNum = (w: string) => /^\d+(st|nd|rd|th|s)?$/.test(w);

/** Edit distance, stopping early once it passes `max`. */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export function similar(line: string, heard: string): boolean {
  if (line === heard) return true;
  // "400" in the script, "four hundred" from the recognizer (or the other way round).
  if (isNum(line)) return isNum(heard) || NUM_WORDS.has(heard);
  if (NUM_WORDS.has(line) && isNum(heard)) return true;
  const n = Math.min(line.length, heard.length);
  if (n >= 4 && (line.startsWith(heard) || heard.startsWith(line))) return true;
  if (n >= 8) return within(line, heard, 2);
  if (n >= 5) return within(line, heard, 1);
  return false;
}

/** How far ahead a heard word may match, skipping words the recognizer missed. */
const AHEAD = 3;
const AHEAD_LONG = 8;

/**
 * Walk the heard words through the line in order.
 * matched: line words covered so far. used: heard words consumed up to the last match.
 */
export function follow(line: readonly string[], heard: readonly string[]): { matched: number; used: number } {
  let j = 0;
  let used = 0;
  for (let k = 0; k < heard.length && j < line.length; k++) {
    const h = heard[k];
    const reach = h.length >= 5 ? AHEAD_LONG : AHEAD;
    for (let a = 0; a <= reach && j + a < line.length; a++) {
      if (similar(line[j + a], h)) {
        j += a + 1;
        used = k + 1;
        break;
      }
    }
  }
  return { matched: j, used };
}

/** Seconds of quiet that finish a mostly-read line. */
export const QUIET_MS = 1200;

/**
 * A line is done at its last word, at its second-to-last on longer lines (so
 * the next line is up as you land the last word), or after a pause once most
 * of it has been said.
 */
export function lineDone(matched: number, total: number, quietMs: number): boolean {
  if (total === 0) return quietMs >= 600;
  if (matched >= total) return true;
  if (total >= 4 && matched >= total - 1) return true;
  return matched / total >= 0.7 && quietMs >= QUIET_MS;
}
