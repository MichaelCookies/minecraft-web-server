<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import type { MotionPreset, MotionPresetName } from "../../shared/builtins";
import { useTheme } from "../theme/plugin";
import { MotionController } from "./controller";

const props = defineProps<{
  preset?: MotionPreset | MotionPresetName;
  target?: HTMLElement | [number, number];
}>();

const theme = useTheme();
const controllers = new Map<Element, MotionController>();

/** 将预设名或自定义预设对象解析为当前激活主题包的 MotionPreset。 */
function resolvePreset(
  preset: MotionPreset | MotionPresetName | undefined,
): MotionPreset {
  const presets = theme.activeTheme.value.motion.presets;
  if (!preset) return presets.menu;
  if (typeof preset === "string") return presets[preset] ?? presets.menu;
  return preset;
}

function run(element: Element, done: () => void, target: "open" | "closed") {
  let motion = controllers.get(element);
  if (!motion) {
    motion = new MotionController();
    controllers.set(element, motion);
  }
  const reduced =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  motion
    .transition(
      element as HTMLElement,
      target,
      resolvePreset(props.preset),
      reduced,
    )
    .then((result) => {
      if (result.status === "finished") {
        done();
        if (target === "closed") controllers.delete(element);
      }
    });
}

function cancel(element: Element) {
  controllers.get(element)?.cancel();
}

onBeforeUnmount(() => {
  for (const controller of controllers.values()) controller.cancel();
  controllers.clear();
});
</script>

<template>
  <Transition
    :css="false"
    @enter="(el, done) => run(el, done, 'open')"
    @leave="(el, done) => run(el, done, 'closed')"
    @enter-cancelled="cancel"
    @leave-cancelled="cancel"
  >
    <slot />
  </Transition>
</template>
