import type { SceneFactory } from "../scene.js";
import { Brush } from "../brush.js";
import { mix, rgba } from "../theme.js";
import { easeIn, easeOut, hash, progress } from "../timing.js";

export const ARRIVAL_BURST_SECONDS = 2.6;

const STREAKS = 130;
const RINGS = 5;

/** Leaves the tunnel at full speed: commits and rings rush past from the vanishing point. */
export const arrivalBurstScene: SceneFactory = (ctx, theme) => {
  const brush = new Brush(ctx, theme);
  return {
    still: ARRIVAL_BURST_SECONDS,
    draw({ time, width, height, pixelRatio }) {
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const [originX, originY] = [width / 2, height * 0.36];
      const reach = Math.hypot(width, height) * 0.75;

      for (let i = 0; i < RINGS; i++) {
        const k = easeIn(progress(time, i * 0.16, 1.2 + i * 0.16));
        if (k <= 0 || k >= 1) continue;
        const color = rgba(theme.accent, 0.75 * (1 - k));
        brush.box(originX, originY, 40 + width * 1.6 * k, 30 + height * 1.6 * k, color, 1 + k * 3);
      }

      for (let i = 0; i < STREAKS; i++) {
        const departure = hash(i, 1) * 0.9;
        const flight = progress(time, departure, departure + 0.7 + hash(i, 2) * 0.8);
        if (flight <= 0 || flight >= 1) continue;
        const angle = hash(i, 3) * Math.PI * 2;
        const along = (k: number) => {
          const distance = 24 + reach * easeIn(k);
          return [
            originX + Math.cos(angle) * distance,
            originY + Math.sin(angle) * distance,
          ] as const;
        };
        const tone = hash(i, 4);
        const color =
          tone < 0.6 ? mix(theme.accent, theme.accentLight, hash(i, 5)) : theme.neutral400;
        const alpha = easeOut(progress(flight, 0, 0.2)) * (1 - progress(flight, 0.75, 1));
        const head = along(flight);
        brush.wire([along(Math.max(0, flight - 0.09)), head], rgba(color, alpha), 1 + flight * 3);
        brush.square(...head, 2 + flight * 9, rgba(color, alpha));
      }
    },
  };
};
