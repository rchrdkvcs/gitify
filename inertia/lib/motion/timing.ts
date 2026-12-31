export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (from: number, to: number, k: number) => from + (to - from) * k;
/** Progress of `t` through the window [from, to], clamped to 0..1. */
export const progress = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const smoothstep = (from: number, to: number, v: number) => smooth(progress(v, from, to));
export const easeOut = (k: number) => 1 - (1 - k) ** 4;
export const easeIn = (k: number) => k ** 3;
export const easeInOut = (k: number) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);

/** Damped spring from 0 to 1, settled after roughly 0.7s. */
export const spring = (seconds: number) =>
  seconds <= 0 ? 0 : 1 - Math.exp(-7.5 * seconds) * Math.cos(13 * seconds);

/** Moves `value` toward `target` at a pace that does not depend on the frame rate. */
export const approach = (value: number, target: number, seconds: number, rate: number) =>
  target + (value - target) * Math.exp(-rate * seconds);

/** Stable pseudo-random number in 0..1 for the given seeds. */
export function hash(a: number, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
