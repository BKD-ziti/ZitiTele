/**
 * Wall-clock ms with sub-millisecond precision. Every window on the same
 * computer shares this timeline, so the controller and the prompter windows
 * agree on when a line started.
 */
export const now = (): number => performance.timeOrigin + performance.now();
