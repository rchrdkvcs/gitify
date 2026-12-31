import type { ExperienceLevel } from "@shared/types/index";
import { camera, squareOnGround } from "../camera.js";
import { stagedScene } from "../scene.js";
import { SelectionTracker } from "../selection.js";
import { mix, rgba } from "../theme.js";
import { approach, easeOut, lerp, progress, smooth, spring } from "../timing.js";

const START_X = -3;
const END_X = 3;
const LANDINGS: { id: ExperienceLevel; label: string; x: number; height: number }[] = [
  { id: "first_contribution", label: "première PR", x: -1.75, height: 0.35 },
  { id: "some_contributions", label: "quelques PR", x: 0.1, height: 1.15 },
  { id: "experienced", label: "aguerri", x: 1.95, height: 1.95 },
];
const PIECES = 96;
const COMET_SECONDS = 2.8;

function heightAt(x: number) {
  let height = 0;
  for (const landing of LANDINGS) {
    height = lerp(height, landing.height, smooth(progress(x, landing.x - 1.15, landing.x - 0.25)));
  }
  return height;
}

/** A path climbing above the ground, travelled up to the chosen level. */
export const levelClimbScene = stagedScene<{ level: ExperienceLevel | null }>(4, (brush) => {
  const { ctx, theme } = brush;
  const selections = new SelectionTracker();
  let reached = START_X;

  return ({ time, elapsed }, { level }) => {
    const target = LANDINGS.find((landing) => landing.id === level)?.x ?? START_X;
    reached = approach(reached, target, elapsed, 4.5);
    const intro = easeOut(progress(time, 0, 0.9));
    const yaw = -0.34 + Math.sin(time * 0.35) * 0.16;
    const at = camera({ yaw, pitch: 0.42, distance: 8.5, zoom: 49, center: [174, 194] });
    const onPath = (x: number) => at(x, heightAt(x), 0);

    for (let i = -4; i <= 4; i++) {
      const shade = rgba(theme.neutral700, 0.62 * intro * (1 - Math.abs(i) / 6));
      brush.wire([at(i * 0.75, 0, -1.8), at(i * 0.75, 0, 1.8)], shade);
      if (Math.abs(i) < 4) brush.wire([at(START_X, 0, i * 0.6), at(END_X, 0, i * 0.6)], shade);
    }

    const drawnTo = lerp(START_X, END_X, easeOut(progress(time, 0, 1.4)));
    for (let i = 0; i < PIECES; i++) {
      const x = lerp(START_X, END_X, i / PIECES);
      if (x > drawnTo) break;
      const from = onPath(x);
      const to = onPath(lerp(START_X, END_X, (i + 1) / PIECES));
      const travelled = x < reached;
      const heat = travelled ? Math.exp(-(reached - x) / 0.5) : 0;
      const color = travelled ? mix(theme.accent, theme.accentLight, heat) : theme.neutral500;
      brush.wire([from, to], rgba(color, intro), (travelled ? 2.4 + heat * 1.6 : 1.5) * from[2]);
      if (i % 4) continue;
      const drop = rgba(travelled ? theme.accent : theme.neutral600, travelled ? 0.28 : 0.4);
      brush.wire([from, at(x, 0, 0)], drop);
    }

    const cometRange = (level ? reached : END_X) - START_X;
    const lead = START_X + cometRange * 1.15 * ((time % COMET_SECONDS) / COMET_SECONDS);
    for (let i = 0; i < 9; i++) {
      const x = lead - i * 0.08;
      if (x < START_X || x > Math.min(drawnTo, START_X + cometRange)) continue;
      const [sx, sy, scale] = onPath(x);
      const color = level ? theme.accentLight : theme.neutral400;
      brush.square(sx, sy, (6.5 - i * 0.6) * scale, rgba(color, (1 - i / 9) * intro));
    }

    for (const landing of LANDINGS) {
      const { active, changed, lit } = selections.update(landing.id, landing.id === level, elapsed);
      const passed = smooth(progress(reached, landing.x - 0.3, landing.x));
      const [x, y, scale] = onPath(landing.x);
      ctx.globalAlpha = easeOut(progress(time, 0.3 + landing.x * 0.12, 1 + landing.x * 0.12));
      const echo = easeOut(progress(changed, 0.35, 1.5));
      if (active && echo > 0 && echo < 1) {
        const wave = squareOnGround(at, echo * 1.3, landing.x);
        brush.wire(wave, rgba(theme.accent, 1 - echo), 2, true);
        brush.box(x, y, 14 + echo * 34, 14 + echo * 34, rgba(theme.accent, 1 - echo), 1.5);
      }
      const color = mix(theme.neutral400, theme.accent, passed);
      brush.node(x, y, (11 + lit * 5) * scale, color, passed > 0.5);
      const lift = 26 + (active ? spring(changed - 0.2) : lit) * 8;
      brush.wire([[x, y - 10], [x, y - lift + 10]], rgba(theme.neutral600)); // prettier-ignore
      brush.tag(landing.label, x, y - lift, 0.95, lit);
      ctx.globalAlpha = 1;
    }
  };
});
