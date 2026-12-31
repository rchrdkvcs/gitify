import type { ContributionType } from "@shared/types/index";
import { STAGE_WIDTH, stagedScene } from "../scene.js";
import { SelectionTracker } from "../selection.js";
import { mix, rgba } from "../theme.js";
import { easeOut, hash, lerp, progress, spring } from "../timing.js";

const LANES: { id: ContributionType; label: string }[] = [
  { id: "code", label: "code" },
  { id: "documentation", label: "docs" },
  { id: "tests", label: "tests" },
  { id: "translation", label: "i18n" },
  { id: "design", label: "design" },
  { id: "triage", label: "triage" },
];
const DEPTH = 5;
const COMET_SPEED = 3.4;
const COMET_GAP = 7;
const TRAIL_PIECES = 12;

const scaleAt = (z: number) => 1 / (1 + 0.42 * z);
const floorAt = (lane: number, z: number) => {
  const scale = scaleAt(z);
  const x = STAGE_WIDTH / 2 + (lane - (LANES.length - 1) / 2) * 58 * scale;
  return [x, 34 + 194 * scale, scale] as const;
};

/** One lane per way to help, all leading to the same project at the end of the corridor. */
export const contributionLanesScene = stagedScene<{ contributionTypes: ContributionType[] }>(
  3,
  (brush) => {
    const { ctx, theme } = brush;
    const selections = new SelectionTracker();

    const wallAt = (z: number) => {
      const scale = scaleAt(z);
      const top = 34 - 30 * scale;
      const bottom = 34 + 194 * scale;
      return { x: STAGE_WIDTH / 2, y: (top + bottom) / 2, w: 352 * scale, h: bottom - top };
    };

    return ({ time, elapsed }, { contributionTypes }) => {
      const intro = easeOut(progress(time, 0, 0.9));
      for (let i = 0; i < 7; i++) {
        const z = (((i + time * 0.35) % 7) / 7) * DEPTH;
        const fade = Math.min(1, z / 0.8) * Math.min(1, (DEPTH - z) / 0.6);
        const { x, y, w, h } = wallAt(z);
        brush.box(x, y, w, h, rgba(theme.neutral600, 0.42 * fade * intro));
      }
      const [near, far] = [wallAt(0), wallAt(DEPTH)];
      for (const side of [-1, 1]) {
        for (const edge of [-1, 1]) {
          const corners = [near, far].map(
            ({ x, y, w, h }) => [x + (side * w) / 2, y + (edge * h) / 2] as const,
          );
          brush.wire(corners, rgba(theme.neutral700, 0.8 * intro));
        }
      }

      let impact = 0;
      let helping = 0;
      LANES.forEach(({ id }, lane) => {
        const active = contributionTypes.includes(id);
        const { lit, changed } = selections.update(id, active, elapsed);
        const reach = DEPTH * easeOut(progress(time, lane * 0.07, 0.9 + lane * 0.07));
        const start = floorAt(lane, 0);
        brush.wire([start, floorAt(lane, reach)], rgba(theme.neutral500, 0.55 * intro));
        if (lit < 0.01) return;
        helping = Math.max(helping, lit);
        const traced = DEPTH * easeOut(progress(changed, 0, 0.8));
        const lane3d = [start, floorAt(lane, active ? traced : DEPTH)];
        brush.wire(lane3d, rgba(theme.accent, 0.75 * lit), 1.75);

        const travelled = (time * COMET_SPEED + hash(lane, 3) * COMET_GAP) % COMET_GAP;
        const sinceLanding = (travelled - DEPTH) / COMET_SPEED;
        if (sinceLanding > 0) impact += Math.exp(-sinceLanding * 6) * lit;
        for (let i = 0; i < TRAIL_PIECES; i++) {
          const z = travelled - i * 0.13;
          if (z < 0 || z > DEPTH) continue;
          const [x, y, scale] = floorAt(lane, z);
          const color = i ? theme.accent : theme.accentLight;
          brush.square(x, y, (9 - i * 0.5) * scale, rgba(color, (1 - i / TRAIL_PIECES) * lit));
        }
      });

      const pulse = Math.min(1, impact);
      const { x, y, w, h } = far;
      ctx.fillStyle = rgba(mix(theme.background, theme.accent, 0.08 * helping + 0.22 * pulse));
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      const frame = mix(theme.neutral500, theme.accent, helping);
      brush.box(x, y, w, h, rgba(frame, intro), 1.5);
      if (pulse > 0.02) {
        const grown = (1 - pulse) * 34;
        brush.box(x, y, w + grown, h + grown, rgba(theme.accent, pulse * 0.8), 1.5);
      }
      brush.text("projet", x, y, 12, rgba(mix(theme.neutral300, theme.neutral50, helping), intro));

      LANES.forEach(({ id, label }, lane) => {
        const { lit, changed, active } = selections.update(id, contributionTypes.includes(id), 0);
        const appear = easeOut(progress(time, lane * 0.07, 0.6 + lane * 0.07));
        const [labelX, labelY] = floorAt(lane, 0);
        const lift = active ? spring(changed) * 9 : lit * 9;
        ctx.globalAlpha = appear;
        brush.tag(label, labelX, labelY + lerp(14, 4, appear) - lift, 0.98, lit, 53);
        const echo = easeOut(progress(changed, 0, 0.6));
        if (active && echo < 1) {
          const size = echo * 14;
          const color = rgba(theme.accent, 1 - echo);
          brush.box(labelX, labelY + 4 - lift, 53 + size, 20 + size, color, 1.5);
        }
        ctx.globalAlpha = 1;
      });
    };
  },
);
