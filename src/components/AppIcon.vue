<script setup lang="ts">
withDefaults(
  defineProps<{
    path: string;
    size?: number | string;
    label?: string;
  }>(),
  {
    size: 20,
    label: undefined,
  },
);
</script>

<template>
  <svg
    class="md3e-icon"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <path :d="path" fill="currentColor" />
  </svg>
</template>
