<script setup lang="ts">
import { computed } from "vue";
import { resolveIconGlyph, type IconName } from "../icons";
import { useTheme } from "../theme/plugin";

const props = withDefaults(
  defineProps<{
    name: IconName;
    size?: number | string;
    label?: string;
  }>(),
  {
    size: 20,
    label: undefined,
  },
);

const theme = useTheme();
const glyph = computed(() =>
  resolveIconGlyph(props.name, theme.activeTheme.value.craft.iconPack),
);
const isPixel = computed(
  () => theme.activeTheme.value.craft.iconPack === "pixel",
);
</script>

<template>
  <svg
    class="md3e-icon"
    :viewBox="glyph.viewBox"
    :width="size"
    :height="size"
    :shape-rendering="isPixel ? 'crispEdges' : undefined"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <path :d="glyph.path" fill="currentColor" fill-rule="evenodd" />
  </svg>
</template>
