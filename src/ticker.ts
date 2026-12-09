// A metronome in a worker. Background windows pause animation frames and
// throttle timers to once a second, but a worker's timer keeps its pace, so a
// timed take keeps time even when the controller sits behind a fullscreen
// prompter window on the same monitor.

const SRC = 'let id=0;onmessage=e=>{clearInterval(id);if(e.data>0)id=setInterval(()=>postMessage(0),e.data)}';

export class Ticker {
  private worker: Worker | null = null;
  private running = false;
  private fn: () => void;

  constructor(fn: () => void) {
    this.fn = fn;
  }

  start(ms = 40): void {
    if (this.running) return;
    this.running = true;
    try {
      if (!this.worker) {
        const url = URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }));
        this.worker = new Worker(url);
        URL.revokeObjectURL(url);
        this.worker.onmessage = () => this.fn();
      }
      this.worker.postMessage(ms);
    } catch {
      this.worker = null; // no workers: animation frames still drive it while visible
    }
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.worker?.postMessage(0);
  }
}
