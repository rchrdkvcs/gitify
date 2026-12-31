import { STAGE_WIDTH, stagedScene } from "../scene.js";
import { mix, rgba } from "../theme.js";
import { easeIn, easeInOut, easeOut, hash, progress, smooth, spring } from "../timing.js";

const PROJECTS = [
  { name: "vite-lab", language: "TS", stars: "2.4k", saved: true },
  { name: "rust-cli", language: "RS", stars: "1.1k", saved: false },
  { name: "docs-kit", language: "TS", stars: "980", saved: true },
  { name: "go-queue", language: "GO", stars: "870", saved: true },
  { name: "py-notes", language: "PY", stars: "640", saved: false },
];
const CARD_SECONDS = 2.3;
const CARD_WIDTH = 226;
const CARD_HEIGHT = 126;
const VISIBLE_DEPTH = 7;
const SAVED_AT = 0.72;
const COUNTED_AT = 1.95;

const projectAt = (index: number) => PROJECTS[index % PROJECTS.length]!;

const placeAtDepth = (z: number) => {
  const scale = 1 / (1 + 0.36 * z);
  return { scale, x: STAGE_WIDTH / 2, y: -8 + 160 * scale };
};

const savedBefore = (step: number) =>
  Math.floor(step / PROJECTS.length) * PROJECTS.filter((project) => project.saved).length +
  PROJECTS.slice(0, step % PROJECTS.length).filter((project) => project.saved).length;

/** Projects come forward one by one; the kept ones fly to the favourites, the others leave. */
export const projectFeedScene = stagedScene(1.4, (brush) => ({ time }) => {
  const { ctx, theme } = brush;
  const step = Math.floor(time / CARD_SECONDS);
  const t = time % CARD_SECONDS;
  const advance = step + easeInOut(progress(t, 1.6, CARD_SECONDS));

  const nearEnd = placeAtDepth(-0.8);
  const farEnd = placeAtDepth(9);
  for (const side of [-1, 1]) {
    for (const edge of [-1, 1]) {
      const corners = [nearEnd, farEnd].map(
        ({ x, y, scale }) => [x + side * 118 * scale, y + edge * 66 * scale] as const,
      );
      brush.wire(corners, rgba(theme.neutral700, 0.8));
    }
  }

  const drawCard = (index: number) => {
    const project = projectAt(index);
    const z = index - advance;
    const order = index - step;
    const entered = easeOut(progress(time, order * 0.09, 0.7 + order * 0.09));
    const leaving = Math.max(0, -z);
    const exit = easeIn(leaving);
    const { scale, x, y } = placeAtDepth(z < 0 ? z * 0.45 : z + (1 - entered) * 2);
    const inFront = index === step;
    const saved = inFront && project.saved ? smooth(progress(t, SAVED_AT, SAVED_AT + 0.18)) : 0;
    const closeness = Math.max(0, 1 - Math.abs(z));

    ctx.save();
    ctx.globalAlpha =
      Math.max(0, 1 - z / VISIBLE_DEPTH) * entered * (1 - smooth(progress(leaving, 0.7, 1)));
    ctx.translate(x + exit * (project.saved ? 300 : -330), y - exit * (project.saved ? 190 : 0));
    ctx.rotate(exit * (project.saved ? 0.2 : -0.16));
    ctx.scale(scale, scale);

    ctx.fillStyle = rgba(mix(theme.background, theme.neutral900, 0.5 + closeness * 0.5));
    ctx.fillRect(-CARD_WIDTH / 2, -CARD_HEIGHT / 2, CARD_WIDTH, CARD_HEIGHT);
    const border = mix(mix(theme.neutral700, theme.neutral400, closeness), theme.accent, saved);
    brush.box(0, 0, CARD_WIDTH, CARD_HEIGHT, rgba(border), (1 + saved * 0.75) / scale);

    brush.square(-84, -34, 26, rgba(mix(theme.neutral800, theme.neutral700, closeness)));
    brush.text(project.language, -84, -33.5, 11, rgba(theme.neutral300));
    brush.text(project.name, -60, -40, 12.5, rgba(theme.neutral50), "left");
    brush.text(`★ ${project.stars}`, -60, -25, 10, rgba(theme.neutral400), "left");
    const written = inFront ? easeOut(progress(t, 0.05, 0.6)) : closeness * 0.6 + 0.4;
    ctx.fillStyle = rgba(theme.neutral700, 0.9);
    ctx.fillRect(-97, -3, 194 * written, 5);
    ctx.fillRect(-97, 9, 150 * written, 5);
    brush.box(-41, 38, 112, 18, rgba(theme.neutral600));
    brush.text("good first issue", -41, 38.5, 9.5, rgba(theme.neutral300));

    brush.heart(86, -33, 1, rgba(theme.neutral500), true);
    if (saved) {
      brush.heart(86, -33, spring(t - SAVED_AT) * 1.12, rgba(theme.accent));
      const burst = easeOut(progress(t, SAVED_AT, SAVED_AT + 0.65));
      for (let i = 0; i < 12 && burst < 1; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const reach = 9 + burst * (18 + hash(i, index) * 24);
        const spark = [86 + Math.cos(angle) * reach, -33 + Math.sin(angle) * reach] as const;
        brush.square(...spark, 3.6 * (1 - burst * 0.6), rgba(theme.accent, 1 - burst));
      }
    }
    ctx.restore();
  };
  const front = Math.floor(advance);
  for (let index = front + VISIBLE_DEPTH; index >= front; index--) drawCard(index);

  const justCounted = projectAt(step).saved && t > COUNTED_AT;
  const bump = justCounted ? 1 + 0.5 * Math.exp(-(t - COUNTED_AT) * 9) : 1;
  const kept = savedBefore(step) + (justCounted ? 1 : 0);
  brush.text("ton fil", 26, 28.5, 10.5, rgba(theme.neutral400), "left");
  brush.heart(318, 28, bump, rgba(theme.accent));
  brush.text(String(kept % 100), 332, 28.5, 12, rgba(theme.neutral50), "left");
});
