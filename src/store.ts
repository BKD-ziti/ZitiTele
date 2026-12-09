// Everything lives in this browser (localStorage): the script library, takes
// and preferences. Nothing is uploaded.

import { LOOK, type Look } from './look.ts';
import type { Advance, TakeMode } from './engine.ts';
import type { Sound } from './slate.ts';

export interface Entry {
  id: string;
  title: string;
  text: string;
  /** Words per second. Kept per script so its timing sheet stays the same between sessions. */
  pace: number;
  /** Role keys you're reading, or null for all. */
  readers: string[] | null;
  updated: number;
}

export interface TakeRow {
  i: number;
  start: number;
  end: number;
  kind: 'say' | 'dir';
  role: string;
  cam: string;
  text: string;
}

export interface SavedTake {
  n: number;
  at: number;
  take: TakeMode;
  advance: Advance;
  pace: number;
  rows: TakeRow[];
}

export type Tab = 'run' | 'script' | 'screens' | 'takes';

export interface Prefs {
  look: Look;
  take: TakeMode;
  advance: Advance;
  countdown: number;
  sound: Sound;
  lang: string;
  tab: Tab;
  clean: boolean;
}

export const PREFS: Prefs = {
  look: LOOK,
  take: 'full',
  advance: 'timed',
  countdown: 3,
  sound: 'pips',
  lang: typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US',
  tab: 'run',
  clean: false,
};

/** Per prompter window: which camera it serves and how its screen is mounted. */
export interface Local {
  cam: string;
  mirror: boolean;
  flip: boolean;
  scale: number;
}

const K = {
  lib: 'zt.library',
  cur: 'zt.current',
  prefs: 'zt.prefs',
  takes: (id: string) => 'zt.takes.' + id,
  local: (name: string) => 'zt.window.' + name,
};

function read<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
}

function write(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

export const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const loadLibrary = (): Entry[] => read<Entry[]>(K.lib, []);
export const saveLibrary = (lib: Entry[]): void => write(K.lib, lib);
export const loadCurrent = (): string => read(K.cur, '');
export const saveCurrent = (id: string): void => write(K.cur, id);

export function loadPrefs(): Prefs {
  const p = read<Partial<Prefs>>(K.prefs, {});
  return { ...PREFS, ...p, look: { ...LOOK, ...(p.look ?? {}), sides: { ...(p.look?.sides ?? {}) } } };
}
export const savePrefs = (p: Prefs): void => write(K.prefs, p);

const MAX_TAKES = 100;
export const loadTakes = (id: string): SavedTake[] => read<SavedTake[]>(K.takes(id), []);
export const saveTakes = (id: string, t: SavedTake[]): void => write(K.takes(id), t.slice(-MAX_TAKES));
export function dropTakes(id: string): void {
  try {
    localStorage.removeItem(K.takes(id));
  } catch {
    /* ignore */
  }
}

export const loadLocal = (name: string, d: Local): Local => ({ ...d, ...read<Partial<Local>>(K.local(name), {}) });
export const saveLocal = (name: string, l: Local): void => write(K.local(name), l);
