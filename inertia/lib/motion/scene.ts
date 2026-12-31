import type { MotionTheme } from "./theme.js";
import { Brush } from "./brush.js";

export type Frame = {
  time: number;
  /** Seconds since the previous frame. */
  elapsed: number;
  width: number;
  height: number;
  pixelRatio: number;
};

export type Scene<Input> = {
  /** Time drawn when the visitor prefers reduced motion. */
  still: number;
  draw(frame: Frame, input: Input): void;
  accelerate?(): void;
};

export type SceneFactory<Input = undefined> = (
  ctx: CanvasRenderingContext2D,
  theme: MotionTheme,
) => Scene<Input>;

/** Elapsed time that brings every eased value to its target in a single frame. */
export const SETTLED_SECONDS = 1000;

export const STAGE_WIDTH = 360;
export const STAGE_HEIGHT = 270;

/** Scene composed in a fixed 360 by 270 space, scaled and centred in its canvas. */
export function stagedScene<Input = undefined>(
  still: number,
  create: (brush: Brush) => (frame: Frame, input: Input) => void,
): SceneFactory<Input> {
  return (ctx, theme) => {
    const paint = create(new Brush(ctx, theme));
    return {
      still,
      draw(frame, input) {
        const scale = Math.min(frame.width / STAGE_WIDTH, frame.height / STAGE_HEIGHT);
        const k = frame.pixelRatio * scale;
        const left = ((frame.width - STAGE_WIDTH * scale) / 2) * frame.pixelRatio;
        const top = ((frame.height - STAGE_HEIGHT * scale) / 2) * frame.pixelRatio;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.setTransform(k, 0, 0, k, left, top);
        ctx.globalAlpha = 1;
        paint(frame, input);
      },
    };
  };
}
