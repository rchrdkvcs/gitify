<script setup lang="ts">
import type { UserPreferences } from "@shared/types/index";
import { summarizePreferences } from "@shared/preference_summary";
import { ARRIVAL_BURST_SECONDS, arrivalBurstScene } from "~/lib/motion/scenes/arrival-burst";
import { mergeArchScene } from "~/lib/motion/scenes/merge-arch";

const props = defineProps<{ preferences: UserPreferences }>();

const heading = useTemplateRef<HTMLElement>("heading");
const readyScene = mergeArchScene("PR #1 · prête");
const arriving = ref(false);

const summary = computed(() => {
  const { level, contributionTypes, languages, topics } = summarizePreferences(props.preferences);
  return [
    { label: "Niveau", value: level?.title },
    { label: "Contributions", value: contributionTypes.text },
    { label: "Langages", value: languages.text },
    { label: "Sujets", value: topics.text },
  ];
});

let landed: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  heading.value?.focus();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  arriving.value = true;
  landed = setTimeout(() => (arriving.value = false), ARRIVAL_BURST_SECONDS * 1000);
});

onBeforeUnmount(() => clearTimeout(landed));
</script>

<template>
  <div>
    <MotionCanvas
      v-if="arriving"
      :scene="arrivalBurstScene"
      class="pointer-events-none fixed inset-0 z-50 size-full"
    />

    <div class="mx-auto flex max-w-xl flex-col items-center gap-8 text-center">
      <MotionCanvas :scene="readyScene" class="aspect-4/3 w-full max-w-sm mask-x-from-88%" />

      <div class="flex flex-col items-center gap-3">
        <span
          class="flex size-11 items-center justify-center border border-primary/60 bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <UIcon name="lucide:check" class="size-5" />
        </span>
        <h1
          ref="heading"
          tabindex="-1"
          class="text-3xl font-semibold tracking-tight text-highlighted outline-none sm:text-4xl"
        >
          Ton compte est prêt
        </h1>
        <p class="max-w-md text-base leading-relaxed text-muted">
          Ton fil est réglé sur tes réponses. Tu pourras tout ajuster depuis tes préférences.
        </p>
      </div>

      <dl class="grid w-full gap-px bg-(--ui-border) p-px text-left sm:grid-cols-2">
        <div v-for="item in summary" :key="item.label" class="flex flex-col gap-1 bg-default p-4">
          <dt class="eyebrow">{{ item.label }}</dt>
          <dd class="text-sm text-highlighted">{{ item.value }}</dd>
        </div>
      </dl>

      <div class="flex w-full flex-col gap-3">
        <UButton
          to="/explore"
          size="xl"
          block
          label="Voir mon fil personnalisé"
          trailing-icon="lucide:arrow-right"
          :ui="{
            trailingIcon: 'transition-transform duration-150 group-hover:translate-x-0.5',
          }"
          class="group justify-center"
        />
        <UButton
          to="/preferences"
          color="neutral"
          variant="ghost"
          block
          label="Ajuster mes préférences"
        />
      </div>
    </div>
  </div>
</template>
