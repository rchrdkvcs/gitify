import type { Brush } from "./brush.js";
import { type Projected, type Projection, pointOnSquare, squareOnGround } from "./camera.js";
import { mix, rgba } from "./theme.js";
import { clamp01, easeOut, lerp, progress } from "./timing.js";

const RADII = [1.3, 1.98, 2.66];
const YOU_HEIGHT = 0.3;

export const orbitSlots = [
  { orbit: 0, at: 0.05 },
  { orbit: 0, at: 0.55 },
  { orbit: 1, at: 0.3 },
  { orbit: 1, at: 0.64 },
  { orbit: 1, at: 0.97 },
  { orbit: 2, at: 0.12 },
  { orbit: 2, at: 0.46 },
  { orbit: 2, at: 0.79 },
] as const;

export type OrbitSlot = (typeof orbitSlots)[number];
export type Satellite = { label: string; x: number; y: number; z: number; lit: number };

export function positionInOrbit(slot: OrbitSlot, time: number) {
  const direction = slot.orbit === 1 ? -1 : 1;
  const [x, z] = pointOnSquare(slot.at + time * 0.035 * direction, RADII[slot.orbit]!);
  return { x, z, y: 0.2 + Math.sin(time * 1.4 + slot.at * 20) * 0.05 };
}

/** Draws the resting orbits, then hands each one over for its own highlight. */
export function drawOrbits(
  brush: Brush,
  at: Projection,
  time: number,
  highlight: (orbit: number, radius: number) => void,
) {
  const alpha = 0.9 * easeOut(progress(time, 0, 1.2));
  RADII.forEach((full, orbit) => {
    const opening = easeOut(progress(time, orbit * 0.12, 1 + orbit * 0.12));
    const radius = full * lerp(0.2, 1, opening);
    brush.wire(squareOnGround(at, radius), rgba(brush.theme.neutral600, alpha), 1, true);
    highlight(orbit, radius);
  });
}

export function traceOrbit(at: Projection, radius: number, share: number): Projected[] {
  return Array.from({ length: 65 }, (_, i) => {
    const [x, z] = pointOnSquare((i / 64) * share, radius);
    return at(x, 0, z);
  });
}

/** Link between "toi" and a satellite, with packets travelling along it. */
export function drawBeam(
  brush: Brush,
  at: Projection,
  satellite: Satellite,
  time: number,
  reach: number,
  alpha: number,
) {
  if (reach <= 0 || alpha <= 0.01) return;
  const along = (k: number) =>
    at(satellite.x * k, lerp(YOU_HEIGHT, satellite.y, k), satellite.z * k);
  brush.wire([along(0), along(reach)], rgba(brush.theme.accent, 0.55 * alpha));
  for (let packet = 0; packet < 3; packet++) {
    const k = (time * 0.9 + packet / 3) % 1;
    if (k > reach) continue;
    const [x, y, scale] = along(k);
    brush.square(x, y, 3.6 * scale, rgba(brush.theme.accentLight, alpha));
  }
}

/** Paints the satellites from back to front, with "toi" standing in the middle. */
export function drawSatellites(
  brush: Brush,
  at: Projection,
  satellites: readonly Satellite[],
  time: number,
) {
  const { ctx, theme } = brush;
  const intro = easeOut(progress(time, 0, 1.2));
  const drawYou = () => {
    const [x, y] = at(0, YOU_HEIGHT, 0);
    brush.you(x, y, intro, Math.exp(-(time % 1.4) * 3) * 4);
  };
  const depthOf = (satellite: Satellite) => at(satellite.x, 0, satellite.z)[2];
  const backToFront = [...satellites].sort((a, b) => depthOf(a) - depthOf(b));

  let youDrawn = false;
  for (const { label, x, y, z, lit } of backToFront) {
    const top = at(x, y, z);
    if (!youDrawn && top[2] > 1) {
      drawYou();
      youDrawn = true;
    }
    brush.wire([at(x, 0, z), top], rgba(mix(theme.neutral600, theme.accent, lit), 0.8 * intro));
    const nearness = clamp01((top[2] - 0.72) / 0.55);
    ctx.globalAlpha = intro * lerp(0.6, 1, Math.max(nearness, lit));
    brush.tag(label, top[0], top[1], top[2], lit);
    ctx.globalAlpha = 1;
  }
  if (!youDrawn) drawYou();
}
