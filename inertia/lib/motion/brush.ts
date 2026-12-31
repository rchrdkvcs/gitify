import { type MotionTheme, type Rgb, mix, rgba } from "./theme.js";

type Point = readonly [x: number, y: number, ...rest: number[]];

const HEART = "M0 7 L-6.4 0.6 A3.8 3.8 0 0 1 0 -4.6 A3.8 3.8 0 0 1 6.4 0.6 Z";

/** Drawing vocabulary shared by every scene: 1px wires, squares and mono labels. */
export class Brush {
  readonly #heart = new Path2D(HEART);

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly theme: MotionTheme,
  ) {}

  wire(points: readonly Point[], color: string, width = 1, closed = false) {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (closed) ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  square(x: number, y: number, size: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x - size / 2, y - size / 2, size, size);
  }

  box(x: number, y: number, width: number, height: number, color: string, lineWidth = 1) {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = lineWidth;
    this.ctx.strokeRect(x - width / 2, y - height / 2, width, height);
  }

  node(x: number, y: number, size: number, color: Rgb, filled: boolean) {
    this.square(x, y, size, rgba(filled ? color : this.theme.background));
    this.box(x, y, size, size, rgba(color), 1.5);
  }

  text(
    content: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = "center",
  ) {
    const { ctx } = this;
    ctx.font = `600 ${size}px ${this.theme.fontFamily}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(content, x, y);
  }

  /** Boxed label sliding from graphite to accent as `lit` goes from 0 to 1. */
  tag(content: string, x: number, y: number, scale: number, lit: number, width?: number) {
    const { ctx, theme } = this;
    const w = (width ?? content.length * 7 + 14) * scale;
    const h = 20 * scale;
    ctx.fillStyle = rgba(mix(theme.neutral900, theme.accent, lit));
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    this.box(x, y, w, h, rgba(mix(theme.neutral500, theme.accentLight, lit)));
    const ink = rgba(mix(theme.neutral300, theme.background, lit));
    this.text(content, x, y + 0.5, 11 * scale, ink);
  }

  /** The visitor: an outlined "toi" box with a halo breathing around it. */
  you(x: number, y: number, alpha: number, pulse: number) {
    const { theme } = this;
    this.box(x, y, 44 + pulse * 2, 30 + pulse * 2, rgba(theme.accent, 0.35 * alpha));
    this.ctx.fillStyle = rgba(theme.background, alpha);
    this.ctx.fillRect(x - 18, y - 11, 36, 22);
    this.box(x, y, 36, 22, rgba(theme.accent, alpha), 1.5);
    this.text("toi", x, y + 0.5, 11, rgba(theme.neutral50, alpha));
  }

  heart(x: number, y: number, scale: number, color: string, outlined = false) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (outlined) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.stroke(this.#heart);
    } else {
      ctx.fillStyle = color;
      ctx.fill(this.#heart);
    }
    ctx.restore();
  }
}
