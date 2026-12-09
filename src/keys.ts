// Keyboard, presentation clickers and foot pedals. Clickers send PageDown /
// PageUp (or arrows), "b" or "." for their blank-screen button and F5 / Esc
// for start / stop; pedals usually send arrows or PageDown.

export type Action =
  | 'toggle' | 'next' | 'prev' | 'stop' | 'reset'
  | 'mirror' | 'full' | 'clean' | 'bigger' | 'smaller' | 'faster' | 'slower' | 'view' | 'help';

const MAP: Record<string, Action> = {
  ' ': 'toggle', b: 'toggle', B: 'toggle', '.': 'toggle', F5: 'toggle', MediaPlayPause: 'toggle',
  ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', MediaTrackNext: 'next',
  ArrowLeft: 'prev', ArrowUp: 'prev', PageUp: 'prev', MediaTrackPrevious: 'prev',
  Escape: 'stop', r: 'reset', R: 'reset',
  m: 'mirror', M: 'mirror', f: 'full', F: 'full', h: 'clean', H: 'clean',
  '+': 'bigger', '=': 'bigger', '-': 'smaller', _: 'smaller',
  ']': 'faster', '[': 'slower', v: 'view', V: 'view', '?': 'help',
};

/** The action for a key press, or null while typing or with a modifier held (Ctrl+R still reloads). */
export function actionFor(e: KeyboardEvent): Action | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat && e.key === ' ') return null;
  const t = e.target as HTMLElement | null;
  const tag = t?.tagName;
  if (t?.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT') return null;
  if (tag === 'INPUT') {
    const type = (t as HTMLInputElement).type;
    // Sliders keep their arrows; Space still rolls.
    if (type === 'range') return e.key === ' ' ? 'toggle' : null;
    if (type !== 'checkbox' && type !== 'radio' && type !== 'button') return null;
  }
  return MAP[e.key] ?? null;
}

export const KEY_HELP: [string, string][] = [
  ['Space · B · .', 'Roll / pause'],
  ['→ ↓ PageDown', 'Next line (or finish the line while rolling)'],
  ['← ↑ PageUp', 'Previous line (or re-read it while rolling)'],
  ['Esc', 'Stop the take'],
  ['R', 'Back to the top'],
  ['[  ]', 'Slower / faster pace'],
  ['−  +', 'Smaller / bigger text'],
  ['V', 'Cue / scroll view'],
  ['M', 'Mirror'],
  ['F', 'Fullscreen'],
  ['H', 'Clean view (hide controls)'],
  ['?', 'This list'],
];
