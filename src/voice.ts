// Voice follow, on the browser's speech recognizer (Chrome, Edge, Safari).
// It keeps a running list of heard words; the controller matches the words
// heard since the current line began against that line (see match.ts).
// Note: Chrome and Edge send the audio to their speech service to recognise it.

import { tokens } from './match.ts';
import { now } from './clock.ts';

interface Alt { transcript: string }
interface Result { isFinal: boolean; 0: Alt }
interface ResultEvent { resultIndex: number; results: ArrayLike<Result> }
interface Recognizer {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

const Ctor: (new () => Recognizer) | undefined =
  (globalThis as unknown as { SpeechRecognition?: new () => Recognizer }).SpeechRecognition ??
  (globalThis as unknown as { webkitSpeechRecognition?: new () => Recognizer }).webkitSpeechRecognition;

export const voiceSupported = !!Ctor;

const BLOCKED = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

export class Voice {
  /** Absolute ms of the last recognizer update. */
  lastHeard = 0;
  onWords: () => void = () => {};
  onError: (why: string) => void = () => {};

  private rec: Recognizer | null = null;
  private on = false;
  private lang = 'en-US';
  private finals: string[] = [];
  private interim: string[] = [];
  /** Results of the current session already moved into `finals`. */
  private done = 0;
  /** Index in the heard words where the current line begins. */
  private base = 0;

  get listening(): boolean {
    return this.on;
  }

  start(lang: string): void {
    if (!Ctor || this.on) return;
    this.on = true;
    this.lang = lang;
    this.finals = [];
    this.interim = [];
    this.base = 0;
    this.lastHeard = now();
    this.begin();
  }

  stop(): void {
    this.on = false;
    const r = this.rec;
    this.rec = null;
    if (r) {
      r.onend = r.onresult = r.onerror = null;
      try {
        r.abort();
      } catch {
        /* not started */
      }
    }
  }

  /** Words heard since the current line began. */
  heard(): string[] {
    const all = this.finals.length + this.interim.length;
    if (this.base >= all) return [];
    return this.finals.concat(this.interim).slice(this.base);
  }

  /** A new line starts now: forget what came before. */
  mark(): void {
    this.base = this.finals.length + this.interim.length;
  }

  /** The current line used `n` heard words; the rest carry over to the next line. */
  consume(n: number): void {
    this.base += n;
  }

  private begin(): void {
    const r = new Ctor!();
    r.continuous = true;
    r.interimResults = true;
    r.lang = this.lang;
    r.onresult = (e) => {
      const res = e.results;
      const interim: string[] = [];
      for (let i = this.done; i < res.length; i++) {
        const w = tokens(res[i][0].transcript);
        if (res[i].isFinal && i === this.done) {
          this.finals.push(...w);
          this.done++;
        } else interim.push(...w);
      }
      this.interim = interim;
      this.lastHeard = now();
      this.onWords();
    };
    r.onerror = (e) => {
      if (!BLOCKED.has(e.error)) return; // no-speech, network blips: onend restarts it
      this.stop();
      this.onError(e.error === 'language-not-supported' ? 'That language isn’t available for voice follow.' : 'The microphone is blocked. Allow it from the address bar, or switch to Timer or Clicker.');
    };
    // Recognizers end on their own after silence or about a minute; keep listening until told to stop.
    r.onend = () => {
      this.finals.push(...this.interim);
      this.interim = [];
      this.done = 0;
      if (this.on) setTimeout(() => this.on && this.rec === r && this.restart(r), 60);
    };
    this.rec = r;
    this.done = 0;
    try {
      r.start();
    } catch {
      /* already starting */
    }
  }

  private restart(r: Recognizer): void {
    try {
      r.start();
    } catch {
      this.begin();
    }
  }
}
