// Keep the screen on while rolling. The lock drops whenever the window is
// hidden, so it is asked for again when the window comes back.

let lock: WakeLockSentinel | null = null;
let want = false;
let pending = false;

async function grab(): Promise<void> {
  if (lock || pending || !want || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  pending = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => (lock = null));
    if (!want) release();
  } catch {
    // Not allowed (battery saver, iframe): the screen just follows its own timeout.
  } finally {
    pending = false;
  }
}

function release(): void {
  lock?.release().catch(() => {});
  lock = null;
}

export function keepAwake(on: boolean): void {
  if (on === want) return;
  want = on;
  if (on) void grab();
  else release();
}

document.addEventListener('visibilitychange', () => void grab());
