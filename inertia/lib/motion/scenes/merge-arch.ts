import { camera, squareOnGround } from "../camera.js";
import { stagedScene } from "../scene.js";
import { mix, rgba } from "../theme.js";
import { easeOut, lerp, progress, smooth, spring } from "../timing.js";

const LOOP_SECONDS = 5.2;
const START_X = -3.1;
const END_X = 3.3;
const FORK_X = -1.75;
const MERGE_X = 1.55;
const DEPARTS_AT = 0.25;
const LEAVES_AT = 3;
const SPEED = (END_X - START_X) / (LEAVES_AT - DEPARTS_AT);
const MERGES_AT = DEPARTS_AT + (MERGE_X - START_X) / SPEED;
const MAIN_COMMITS = [-2.6, FORK_X, 2.5];
const BRANCH_COMMITS = [-0.55, 0.35];
const PIECES = 90;

function pointOnBranch(x: number): [x: number, y: number, z: number] {
  const k = (x - FORK_X) / (MERGE_X - FORK_X);
  if (k <= 0 || k >= 1) return [x, 0, 0];
  const height = smooth(Math.min(1, k / 0.34)) * smooth(Math.min(1, (1 - k) / 0.34));
  return [x, height * 1.55, -height * 0.55];
}

/** A branch leaves main, arches over the ground and lands back as a merged pull request. */
export const mergeArchScene = (title: string) =>
  stagedScene(3.4, (brush) => ({ time }) => {
    const { ctx, theme } = brush;
    const t = time % LOOP_SECONDS;
    const fade = 1 - smooth(progress(t, 4.6, 5.1));
    const intro = easeOut(progress(time, 0, 0.9));
    const head = lerp(START_X, END_X, progress(t, DEPARTS_AT, LEAVES_AT));
    const sinceMerge = t - MERGES_AT;
    const yaw = -0.5 + Math.sin(time * 0.35) * 0.22;
    const at = camera({ yaw, pitch: 0.46, distance: 8, zoom: 55, center: [176, 168] });

    for (let i = -4; i <= 4; i++) {
      const shade = rgba(theme.neutral700, 0.62 * intro * (1 - Math.abs(i) / 6));
      brush.wire([at(i * 0.75, 0, -2.2), at(i * 0.75, 0, 2.2)], shade);
      if (Math.abs(i) < 4) brush.wire([at(-3, 0, i * 0.73), at(3, 0, i * 0.73)], shade);
    }
    brush.wire([at(-3, 0, 0), at(3, 0, 0)], rgba(theme.neutral400, intro), 2);

    for (let i = 0; i < 4; i++) {
      const k = easeOut(progress(sinceMerge, i * 0.14, 1.5 + i * 0.14));
      if (k <= 0 || k >= 1) continue;
      const wave = squareOnGround(at, k * (2 - i * 0.22), MERGE_X);
      brush.wire(wave, rgba(theme.accent, (1 - k) * (1 - i * 0.18)), 2.2, true);
    }

    for (let i = 0; i < PIECES; i++) {
      const x = lerp(FORK_X, MERGE_X, i / PIECES);
      if (x > head) break;
      const heat = Math.exp(-(head - x) / 0.55);
      const [px, py, pz] = pointOnBranch(x);
      const from = at(px, py, pz);
      const to = at(...pointOnBranch(lerp(FORK_X, MERGE_X, (i + 1) / PIECES)));
      const color = rgba(mix(theme.accent, theme.accentLight, heat), fade);
      brush.wire([from, to], color, (2 + heat * 3.5) * from[2]);
      if (i % 5) continue;
      const ground = at(px, 0, pz);
      brush.wire([from, ground], rgba(theme.accent, 0.22 * fade));
      brush.square(ground[0], ground[1], 2, rgba(theme.accent, 0.5 * fade));
    }

    ctx.globalAlpha = intro;
    for (const commit of MAIN_COMMITS) {
      const [x, y, scale] = at(...pointOnBranch(commit));
      brush.node(x, y, 10 * scale, theme.neutral400, false);
    }
    ctx.globalAlpha = fade;
    for (const commit of BRANCH_COMMITS) {
      if (head <= commit) continue;
      const age = (head - commit) / SPEED;
      const [x, y, scale] = at(...pointOnBranch(commit));
      brush.node(x, y, 12 * scale * spring(age), theme.accent, true);
      const echo = easeOut(progress(age, 0, 0.7));
      brush.box(x, y, 12 + echo * 28, 12 + echo * 28, rgba(theme.accent, 1 - echo), 1.5);
    }
    if (sinceMerge > 0) {
      const [x, y, scale] = at(MERGE_X, 0, 0);
      brush.node(x, y, 15 * scale * (1 + 0.9 * Math.exp(-sinceMerge * 5)), theme.accent, true);
    }

    if (t > DEPARTS_AT && t < LEAVES_AT) {
      for (let i = 0; i < 9; i++) {
        const [x, y, scale] = at(...pointOnBranch(Math.max(START_X, head - i * 0.07)));
        const color = i ? theme.accent : theme.neutral50;
        brush.square(x, y, (8 - i * 0.75) * scale, rgba(color, (1 - i / 9) * intro));
      }
    }

    const raised = spring(sinceMerge - 0.1);
    if (raised > 0.01) {
      const [x, y] = at(MERGE_X, 0.15, 0);
      const top = y - 62 * raised;
      brush.wire([[x, y], [x, top]], rgba(theme.accent)); // prettier-ignore
      ctx.fillStyle = rgba(theme.accent);
      ctx.fillRect(x - 56, top - 25, 112, 25);
      brush.text(title, x, top - 12, 11.5, rgba(theme.background));
    }
    ctx.globalAlpha = 1;
  });
