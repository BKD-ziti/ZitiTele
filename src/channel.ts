// Controller ⇄ prompter windows. BroadcastChannel reaches every window of this
// app in the same browser, with no server.

import type { Script, Timing } from './script.ts';
import type { Snap } from './engine.ts';
import type { Look } from './look.ts';
import type { Action } from './keys.ts';

export type Msg =
  | { t: 'hello' }
  | { t: 'script'; script: Script; timing: Timing; title: string }
  | { t: 'look'; look: Look }
  | { t: 'state'; snap: Snap }
  | { t: 'act'; a: Action }
  | { t: 'bye' };

export function channel(on: (m: Msg) => void): (m: Msg) => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const bc = new BroadcastChannel('zititele');
  bc.onmessage = (e: MessageEvent<Msg>) => on(e.data);
  return (m) => bc.postMessage(m);
}
