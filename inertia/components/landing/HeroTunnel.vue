<script setup lang="ts">
import { branchTunnelScene } from "~/lib/motion/scenes/branch-tunnel";

const tunnel = useTemplateRef<{ accelerate(): void }>("tunnel");

function accelerate(event: MouseEvent) {
  const onControl = event.target instanceof Element && event.target.closest("a, button");
  const selectingText = window.getSelection()?.isCollapsed === false;
  if (!onControl && !selectingText) tunnel.value?.accelerate();
}
</script>

<template>
  <div class="relative isolate overflow-hidden" @click="accelerate">
    <MotionCanvas
      ref="tunnel"
      :scene="branchTunnelScene"
      class="quiet-behind-copy pointer-events-none absolute inset-0 size-full"
    />
    <div class="relative flex min-h-[inherit] items-center justify-center px-4 py-24 sm:px-8">
      <div class="flex max-w-3xl flex-col items-center text-center">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.quiet-behind-copy {
  mask-image: radial-gradient(ellipse 48% 50% at 50% 50%, rgb(0 0 0 / 0.08) 62%, black 100%);
}
</style>
