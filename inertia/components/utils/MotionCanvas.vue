<script setup lang="ts" generic="Input = undefined">
import { createFrameLoop } from "~/lib/motion/frame-loop";
import { SETTLED_SECONDS, type SceneFactory } from "~/lib/motion/scene";
import { readMotionTheme } from "~/lib/motion/theme";

const props = defineProps<{ scene: SceneFactory<Input>; input?: Input }>();

const MAX_PIXEL_RATIO = 2;
const VISIBLE_SHARE_TO_PLAY = 0.15;

const canvasRef = useTemplateRef<HTMLCanvasElement>("canvas");
let accelerate: (() => void) | undefined;
let cleanup: (() => void) | undefined;

defineExpose({ accelerate: () => accelerate?.() });

onMounted(async () => {
  let disposed = false;
  cleanup = () => (disposed = true);
  const canvas = canvasRef.value;
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;

  const theme = readMotionTheme(canvas);
  // The scene stays readable with the fallback font when the web font fails to load.
  await document.fonts.load(`600 12px ${theme.fontFamily}`).catch(() => undefined);
  if (disposed) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = props.scene(ctx, theme);
  const size = { width: 0, height: 0, pixelRatio: 1 };
  let time = 0;
  const draw = (elapsed: number) => {
    if (!size.width || !size.height) return;
    time += elapsed;
    const frame = reduced
      ? { ...size, time: scene.still, elapsed: SETTLED_SECONDS }
      : { ...size, time, elapsed };
    scene.draw(frame, props.input as Input);
  };

  const loop = createFrameLoop(draw, window, reduced);
  loop.setDocumentHidden(document.hidden);
  const onVisibilityChange = () => loop.setDocumentHidden(document.hidden);
  document.addEventListener("visibilitychange", onVisibilityChange);

  const visibility = new IntersectionObserver(
    ([entry]) => loop.setVisible(entry?.isIntersecting ?? false),
    { threshold: VISIBLE_SHARE_TO_PLAY },
  );
  visibility.observe(canvas);

  const resize = new ResizeObserver(() => {
    size.width = canvas.clientWidth;
    size.height = canvas.clientHeight;
    size.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.round(size.width * size.pixelRatio);
    canvas.height = Math.round(size.height * size.pixelRatio);
    draw(0);
  });
  resize.observe(canvas);

  const stopWatching = reduced
    ? watch(
        () => props.input,
        () => draw(0),
        { deep: true },
      )
    : undefined;
  accelerate = () => scene.accelerate?.();

  cleanup = () => {
    loop.dispose();
    visibility.disconnect();
    resize.disconnect();
    stopWatching?.();
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
});

onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" class="block font-mono" />
</template>
