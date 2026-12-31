import { camera, squareOnGround } from "../camera.js";
import {
  type Satellite,
  drawBeam,
  drawOrbits,
  drawSatellites,
  orbitSlots,
  positionInOrbit,
  traceOrbit,
} from "../orbit.js";
import { stagedScene } from "../scene.js";
import { mix, rgba } from "../theme.js";
import { easeInOut, easeOut, progress, smooth, spring } from "../timing.js";

const LEVELS = ["première PR", "quelques PR", "aguerri"];
const LANGUAGES = ["TS", "GO", "PY", "JS", "PHP", "RS", "RB", "C++"];
const LEVEL_SECONDS = 4.2;

/** Each level lights its own orbit and connects "toi" with the languages found on it. */
export const levelOrbitScene = stagedScene(2.6, (brush) => ({ time }) => {
  const { ctx, theme } = brush;
  const level = Math.floor(time / LEVEL_SECONDS) % LEVELS.length;
  const t = time % LEVEL_SECONDS;
  const on = smooth(progress(t, 0.15, 0.5)) * (1 - smooth(progress(t, 3.75, 4.15)));
  const intro = easeOut(progress(time, 0, 1.2));
  const at = camera({ yaw: time * 0.12, pitch: 0.76, distance: 10, zoom: 37, center: [180, 98] });

  drawOrbits(brush, at, time, (orbit, radius) => {
    if (orbit !== level) return;
    const traced = traceOrbit(at, radius, easeInOut(progress(t, 0.1, 0.95)));
    brush.wire(traced, rgba(theme.accent, on), 2);
    const echo = easeOut(progress(t, 0.95, 1.9));
    if (echo > 0 && echo < 1) {
      const grown = squareOnGround(at, radius * (1 + echo * 0.35));
      brush.wire(grown, rgba(theme.accent, (1 - echo) * 0.8), 1.5, true);
    }
  });

  let arrivals = 0;
  const satellites = orbitSlots.map((slot, i): Satellite => {
    const position = positionInOrbit(slot, time);
    const label = LANGUAGES[i]!;
    if (slot.orbit !== level) return { ...position, label, lit: 0 };
    const arrival = 1.05 + arrivals++ * 0.28;
    const satellite = {
      ...position,
      label,
      y: position.y + spring(t - arrival) * 0.34 * on,
      lit: smooth(progress(t, arrival, arrival + 0.18)) * on,
    };
    drawBeam(brush, at, satellite, time, easeOut(progress(t, arrival - 0.4, arrival)), on);
    return satellite;
  });
  drawSatellites(brush, at, satellites, time);

  LEVELS.forEach((label, i) => {
    const x = 68 + i * 112;
    const active = i === level ? on : 0;
    ctx.fillStyle = rgba(mix(theme.neutral700, theme.accent, active), intro);
    ctx.fillRect(x - 48, 257, 96, 2);
    if (active) {
      ctx.fillStyle = rgba(theme.accentLight, on);
      ctx.fillRect(x - 48, 257, 96 * progress(t, 0.1, 3.9), 2);
    }
    const ink = rgba(mix(theme.neutral500, theme.neutral50, active), intro);
    brush.text(label, x, 246, 10, ink);
  });
});
